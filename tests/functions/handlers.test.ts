import { describe, it, expect, beforeEach } from 'vitest'
import { onRequestGet as health } from '../../functions/api/health'
import { onRequestPost as register } from '../../functions/api/auth/register'
import { onRequestPost as login } from '../../functions/api/auth/login'
import { onRequestPost as logout } from '../../functions/api/auth/logout'
import { onRequestGet as me } from '../../functions/api/auth/me'
import { onRequestGet as getData, onRequestPut as putData } from '../../functions/api/user/data'
import { createSession, getCookie, SESSION_COOKIE } from '../../functions/_lib'
import { MockD1, makeEnv, post, get, put } from './mock-d1'

let db: MockD1
let env: ReturnType<typeof makeEnv>

const CODE = 'ML-AB2D-EF3H'
const BODY = { username: 'david_1024', password: 'password123', inviteCode: CODE }

function seedCode(code = CODE) {
  db.codes.set(code, { code, used_by: null, used_at: null, created_at: '2026-12-14T00:00:00Z' })
}

async function registerOk(over: Partial<typeof BODY> = {}) {
  const res = await register({ request: post('/api/auth/register', { ...BODY, ...over }), env })
  expect(res.status).toBe(200)
  return res
}

beforeEach(() => {
  db = new MockD1()
  env = makeEnv(db)
  seedCode()
})

describe('GET /api/health', () => {
  it('返回 ok:true（前端后端探测锚点）', async () => {
    const res = await health({ request: get('/api/health'), env })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })
})

describe('POST /api/auth/register', () => {
  it('邀请码注册成功：建号 + 销码 + 会话 Cookie', async () => {
    const res = await registerOk()
    const body = await res.json() as { username: string }
    expect(body.username).toBe('david_1024')
    expect(res.headers.get('set-cookie')).toContain('HttpOnly')
    expect(db.users).toHaveLength(1)
    expect(db.codes.get(CODE)!.used_by).toBe(db.users[0].id)
    expect(db.sessions).toHaveLength(1)
    // 密码绝不明文入库
    expect(db.users[0].pwd_hash).not.toContain('password123')
  })

  it('无效码 / 已用码拒绝', async () => {
    const bad = await register({ request: post('/api/auth/register', { ...BODY, inviteCode: 'ML-ZZZZ-ZZZZ' }), env })
    expect(bad.status).toBe(403)
    db.codes.get(CODE)!.used_by = 999
    const used = await register({ request: post('/api/auth/register', BODY), env })
    expect(used.status).toBe(403)
    expect(db.users).toHaveLength(0)
  })

  it('并发抢码：销码失败回滚刚建的用户', async () => {
    db.forceCodeConsumed = true
    const res = await register({ request: post('/api/auth/register', BODY), env })
    expect(res.status).toBe(403)
    expect(db.users).toHaveLength(0) // 回滚干净
  })

  it('用户名重复 409；非法输入 400', async () => {
    await registerOk()
    seedCode('ML-CC3D-EF4H')
    const dup = await register({ request: post('/api/auth/register', { ...BODY, inviteCode: 'ML-CC3D-EF4H' }), env })
    expect(dup.status).toBe(409)
    const short = await register({ request: post('/api/auth/register', { ...BODY, password: 'short' }), env })
    expect(short.status).toBe(400)
    const badName = await register({ request: post('/api/auth/register', { ...BODY, username: 'a' }), env })
    expect(badName.status).toBe(400)
  })

  it('限频：同 IP 一小时 5 次，第 6 次 429', async () => {
    for (let i = 0; i < 5; i += 1) {
      const code = `ML-GEN${i}-AAAA`
      seedCode(code)
      await registerOk({ username: `user_${i}`, inviteCode: code })
    }
    seedCode('ML-LAST-AAAA')
    const sixth = await register({ request: post('/api/auth/register', { ...BODY, username: 'user_last', inviteCode: 'ML-LAST-AAAA' }), env })
    expect(sixth.status).toBe(429)
  })
})

describe('POST /api/auth/login + me + logout', () => {
  it('登录成功发会话；me 认会话；logout 吊销', async () => {
    await registerOk()
    const res = await login({ request: post('/api/auth/login', { username: BODY.username, password: BODY.password }), env })
    expect(res.status).toBe(200)
    const token = getCookie(new Request('https://x.dev/', { headers: { cookie: res.headers.get('set-cookie')! } }), SESSION_COOKIE)!
    expect(token).toBeTruthy()

    const meRes = await me({ request: get('/api/auth/me', token), env })
    expect(meRes.status).toBe(200)
    expect(await meRes.json()).toMatchObject({ username: 'david_1024' })

    const out = await logout({
      request: new Request('https://matchlab-c2o.pages.dev/api/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: `ml_session=${token}` },
        body: '{}',
      }),
      env,
    })
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0')
    // 只吊销本次请求携带的会话（注册时发的另一会话不受影响）
    expect(db.sessions.find((s) => s.token === token)).toBeUndefined()
    expect(db.sessions).toHaveLength(1)
    const meAfter = await me({ request: get('/api/auth/me', token), env })
    expect(meAfter.status).toBe(401)
  })

  it('错密码与不存在用户同文案 401（不泄露用户名存在性）', async () => {
    await registerOk()
    const wrong = await login({ request: post('/api/auth/login', { username: BODY.username, password: 'wrongpass1' }), env })
    const ghost = await login({ request: post('/api/auth/login', { username: 'ghost_user', password: 'wrongpass1' }), env })
    expect(wrong.status).toBe(401)
    expect(ghost.status).toBe(401)
    expect(await wrong.json()).toEqual(await ghost.json())
  })

  it('限频：同 IP 15 分钟 10 次，第 11 次 429', async () => {
    await registerOk()
    for (let i = 0; i < 10; i += 1) {
      await login({ request: post('/api/auth/login', { username: BODY.username, password: 'wrongpass1' }), env })
    }
    const eleventh = await login({ request: post('/api/auth/login', { username: BODY.username, password: BODY.password }), env })
    expect(eleventh.status).toBe(429)
  })

  it('过期会话：me 401 且会话被清', async () => {
    await registerOk()
    const token = await createSession(env, db.users[0].id)
    db.sessions.find((s) => s.token === token)!.expires_at = '2020-01-01T00:00:00Z'
    const res = await me({ request: get('/api/auth/me', token), env })
    expect(res.status).toBe(401)
    expect(db.sessions.find((s) => s.token === token)).toBeUndefined()
  })
})

describe('GET/PUT /api/user/data', () => {
  const SUBS = { version: 1, items: [{ league: 'eng.1', teamId: 359, teamName: 'Arsenal', addedAt: '2026-12-14T00:00:00Z' }] }
  const FAVS = { version: 1, teams: [{ league: 'eng.1', name: 'Arsenal', addedAt: 'x', teamId: 359 }], players: [] }

  async function loginToken(): Promise<string> {
    await registerOk()
    const res = await login({ request: post('/api/auth/login', { username: BODY.username, password: BODY.password }), env })
    return getCookie(new Request('https://x.dev/', { headers: { cookie: res.headers.get('set-cookie')! } }), SESSION_COOKIE)!
  }

  it('未登录 401', async () => {
    expect((await getData({ request: get('/api/user/data'), env })).status).toBe(401)
    expect((await putData({ request: put('/api/user/data', { subscriptions: SUBS, favorites: FAVS }), env })).status).toBe(401)
  })

  it('无数据返回 version=1 空载荷；PUT 后 GET 往返一致', async () => {
    const token = await loginToken()
    const empty = await getData({ request: get('/api/user/data', token), env })
    expect(await empty.json()).toEqual({
      subscriptions: { version: 1, items: [] },
      favorites: { version: 1, teams: [], players: [] },
      updatedAt: null,
    })
    const putRes = await putData({ request: put('/api/user/data', { subscriptions: SUBS, favorites: FAVS }, token), env })
    expect(putRes.status).toBe(200)
    const got = await getData({ request: get('/api/user/data', token), env })
    const body = await got.json() as { subscriptions: unknown; favorites: unknown; updatedAt: string }
    expect(body.subscriptions).toEqual(SUBS)
    expect(body.favorites).toEqual(FAVS)
    expect(body.updatedAt).toBeTruthy()
  })

  it('超上限 / 坏形状 400', async () => {
    const token = await loginToken()
    const over = { version: 1, items: Array.from({ length: 4 }, (_, i) => ({ league: 'eng.1', teamId: i, teamName: 'T', addedAt: 'x' })) }
    expect((await putData({ request: put('/api/user/data', { subscriptions: over, favorites: FAVS }, token), env })).status).toBe(400)
    expect((await putData({ request: put('/api/user/data', { subscriptions: SUBS, favorites: { version: 1, teams: 'x', players: [] } }, token), env })).status).toBe(400)
  })

  it('PUT 限频：5 分钟 60 次，第 61 次 429', async () => {
    const token = await loginToken()
    for (let i = 0; i < 60; i += 1) {
      const r = await putData({ request: put('/api/user/data', { subscriptions: SUBS, favorites: FAVS }, token), env })
      expect(r.status).toBe(200)
    }
    const last = await putData({ request: put('/api/user/data', { subscriptions: SUBS, favorites: FAVS }, token), env })
    expect(last.status).toBe(429)
  })
})
