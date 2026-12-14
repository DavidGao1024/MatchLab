import { describe, it, expect, beforeEach } from 'vitest'
import { onRequestGet as adminUsers } from '../../functions/api/admin/users'
import { onRequestGet as adminCodes, onRequestPost as adminGenCodes } from '../../functions/api/admin/codes'
import { onRequestGet as adminStats } from '../../functions/api/admin/stats'
import { onRequestPost as login } from '../../functions/api/auth/login'
import { onRequestGet as me } from '../../functions/api/auth/me'
import { onRequestPost as register } from '../../functions/api/auth/register'
import { createSession, hashPassword, randomSalt } from '../../functions/_lib'
import { MockD1, makeEnv, post, get } from './mock-d1'

let db: MockD1
let env: ReturnType<typeof makeEnv>

function seedUser(username: string, isAdmin = false): number {
  const id = db.users.length + 1
  db.users.push({ id, username, pwd_hash: 'x', salt: 'x', pwd_iters: 1000, is_admin: isAdmin ? 1 : 0, created_at: '2026-12-14T00:00:00Z' })
  return id
}

async function tokenFor(userId: number): Promise<string> {
  return createSession(env, userId)
}

beforeEach(() => {
  db = new MockD1()
  env = makeEnv(db)
})

describe('管理端点门禁', () => {
  it('未登录 401；普通用户 403（三端点一致）', async () => {
    const uid = seedUser('plain_user')
    const token = await tokenFor(uid)
    for (const handler of [adminUsers, adminCodes, adminStats]) {
      expect((await handler({ request: get('/api/admin/x'), env })).status).toBe(401)
      expect((await handler({ request: get('/api/admin/x', token), env })).status).toBe(403)
    }
    expect((await adminGenCodes({ request: post('/api/admin/codes', { count: 1 }), env })).status).toBe(401)
  })
})

describe('GET /api/admin/users', () => {
  it('列出用户与数据计数，绝不泄露哈希/盐', async () => {
    const adminId = seedUser('admin', true)
    const uid = seedUser('david_1024')
    db.data.set(uid, {
      user_id: uid,
      subscriptions: JSON.stringify({ version: 1, items: [{ league: 'eng.1', teamId: 359, teamName: 'Arsenal', addedAt: 'x' }] }),
      favorites: JSON.stringify({ version: 1, teams: [{ league: 'eng.1', name: 'A', addedAt: 'x', teamId: 359 }], players: [{ league: 'eng.1', name: 'P', addedAt: 'x', athleteId: 9 }] }),
      updated_at: '2026-12-14T12:00:00Z',
    })
    const token = await tokenFor(adminId)
    const res = await adminUsers({ request: get('/api/admin/users', token), env })
    expect(res.status).toBe(200)
    const body = await res.json() as { users: Array<Record<string, unknown>> }
    expect(body.users).toHaveLength(2)
    const david = body.users.find((u) => u.username === 'david_1024')!
    expect(david).toMatchObject({ subscriptions: 1, favorites: 2, isAdmin: false, updatedAt: '2026-12-14T12:00:00Z' })
    expect(body.users.find((u) => u.username === 'admin')!.isAdmin).toBe(true)
    const text = JSON.stringify(body)
    expect(text).not.toContain('pwd_hash')
    expect(text).not.toContain('salt')
  })
})

describe('GET /api/admin/codes + POST 生成', () => {
  it('列表标已用/未用，带使用人与时间', async () => {
    const adminId = seedUser('admin', true)
    const uid = seedUser('david_1024')
    db.codes.set('ML-USED-CODE', { code: 'ML-USED-CODE', used_by: uid, used_at: '2026-12-14T10:00:00Z', created_at: '2026-12-14T00:00:00Z' })
    db.codes.set('ML-FREE-CODE', { code: 'ML-FREE-CODE', used_by: null, used_at: null, created_at: '2026-12-14T00:00:00Z' })
    const token = await tokenFor(adminId)
    const res = await adminCodes({ request: get('/api/admin/codes', token), env })
    const body = await res.json() as { codes: Array<{ code: string; used: boolean; usedBy: string | null }>; total: number; used: number }
    expect(body.total).toBe(2)
    expect(body.used).toBe(1)
    const used = body.codes.find((c) => c.code === 'ML-USED-CODE')!
    expect(used.used).toBe(true)
    expect(used.usedBy).toBe('david_1024')
    expect(body.codes.find((c) => c.code === 'ML-FREE-CODE')!.used).toBe(false)
  })

  it('数量校验：0 / 101 / 小数 / 非数 → 400', async () => {
    const adminId = seedUser('admin', true)
    const token = await tokenFor(adminId)
    for (const count of [0, 101, 1.5, 'abc']) {
      const res = await adminGenCodes({ request: post('/api/admin/codes', { count }, '1.2.3.4', token), env })
      expect(res.status).toBe(400)
    }
  })

  it('生成 N 个：格式合法、互不重复、全部入库', async () => {
    const adminId = seedUser('admin', true)
    const token = await tokenFor(adminId)
    const res = await adminGenCodes({ request: post('/api/admin/codes', { count: 5 }, '1.2.3.4', token), env })
    expect(res.status).toBe(200)
    const body = await res.json() as { codes: string[] }
    expect(body.codes).toHaveLength(5)
    expect(new Set(body.codes).size).toBe(5)
    for (const c of body.codes) {
      expect(c).toMatch(/^ML-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
      expect(db.codes.has(c)).toBe(true)
    }
  })

  it('撞码自动换码重试（含与已用码撞车）；连续撞满 → 500', async () => {
    const adminId = seedUser('admin', true)
    const token = await tokenFor(adminId)
    db.failNextCodeInserts = 2
    const ok = await adminGenCodes({ request: post('/api/admin/codes', { count: 1 }, '1.2.3.4', token), env })
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { codes: string[] }).codes).toHaveLength(1)

    db.failNextCodeInserts = 99
    const fail = await adminGenCodes({ request: post('/api/admin/codes', { count: 1 }, '1.2.3.4', token), env })
    expect(fail.status).toBe(500)
  })

  it('限频：10 次/分，第 11 次 429', async () => {
    const adminId = seedUser('admin', true)
    const token = await tokenFor(adminId)
    for (let i = 0; i < 10; i += 1) {
      const r = await adminGenCodes({ request: post('/api/admin/codes', { count: 1 }, '1.2.3.4', token), env })
      expect(r.status).toBe(200)
    }
    expect((await adminGenCodes({ request: post('/api/admin/codes', { count: 1 }, '1.2.3.4', token), env })).status).toBe(429)
  })
})

describe('GET /api/admin/stats', () => {
  it('五计数正确', async () => {
    const adminId = seedUser('admin', true)
    seedUser('u2')
    db.codes.set('ML-A', { code: 'ML-A', used_by: 2, used_at: 'x', created_at: 'x' })
    db.codes.set('ML-B', { code: 'ML-B', used_by: null, used_at: null, created_at: 'x' })
    db.data.set(2, { user_id: 2, subscriptions: '{}', favorites: '{}', updated_at: 'x' })
    const token = await tokenFor(adminId)
    const res = await adminStats({ request: get('/api/admin/stats', token), env })
    expect(await res.json()).toEqual({ users: 2, sessions: 1, codesTotal: 2, codesUsed: 1, dataRows: 1 })
  })
})

describe('isAdmin 贯穿 me / login / register', () => {
  it('管理员登录与 me 带 isAdmin:true；新注册恒 false', async () => {
    const adminId = seedUser('admin', true)
    // 给管理员设真实可验证密码
    const salt = randomSalt()
    db.users.find((u) => u.id === adminId)!.pwd_hash = await hashPassword('adminpass1', salt, 1000)
    db.users.find((u) => u.id === adminId)!.salt = salt

    const loginRes = await login({ request: post('/api/auth/login', { username: 'admin', password: 'adminpass1' }), env })
    expect(await loginRes.json()).toMatchObject({ username: 'admin', isAdmin: true })

    const token = await tokenFor(adminId)
    const meRes = await me({ request: get('/api/auth/me', token), env })
    expect(await meRes.json()).toMatchObject({ username: 'admin', isAdmin: true })

    db.codes.set('ML-NEWB-IE01', { code: 'ML-NEWB-IE01', used_by: null, used_at: null, created_at: 'x' })
    const regRes = await register({ request: post('/api/auth/register', { username: 'new_user', password: 'password123', inviteCode: 'ML-NEWB-IE01' }), env })
    expect(await regRes.json()).toMatchObject({ username: 'new_user', isAdmin: false })
  })
})
