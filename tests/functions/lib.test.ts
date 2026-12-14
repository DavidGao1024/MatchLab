import { describe, it, expect } from 'vitest'
import {
  hashPassword, verifyPassword, timingSafeEqual, randomSalt, randomToken,
  validUsername, validPassword, validInviteCode, validSubscriptions, validFavorites,
  getCookie, sessionCookie, clearSessionCookie, pbkdf2Iterations, emptyUserData,
  type Env,
} from '../../functions/_lib'
import { MockD1 } from './mock-d1'

const env = (): Env => ({ DB: new MockD1(), PBKDF2_ITERATIONS: '1000' })

describe('密码哈希', () => {
  it('加盐 PBKDF2 往返验证通过，错密码拒绝', async () => {
    const salt = randomSalt()
    const h = await hashPassword('correct horse battery', salt, 1000)
    expect(await verifyPassword('correct horse battery', salt, h, 1000)).toBe(true)
    expect(await verifyPassword('wrong password', salt, h, 1000)).toBe(false)
  })

  it('同密码不同盐 → 不同哈希（盐生效）', async () => {
    const h1 = await hashPassword('same-password', randomSalt(), 1000)
    const h2 = await hashPassword('same-password', randomSalt(), 1000)
    expect(h1).not.toBe(h2)
  })

  it('哈希不是明文（base64 定长 32 字节）', async () => {
    const h = await hashPassword('plaintext-check', randomSalt(), 1000)
    expect(h).not.toContain('plaintext-check')
    expect(atob(h).length).toBe(32)
  })

  it('timingSafeEqual：相等/不等/长度差', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true)
    expect(timingSafeEqual('abc', 'abd')).toBe(false)
    expect(timingSafeEqual('abc', 'abcd')).toBe(false)
  })

  it('迭代数可配：默认 100000，合法覆写生效，非法回默认', () => {
    expect(pbkdf2Iterations({ DB: new MockD1() })).toBe(100000)
    expect(pbkdf2Iterations({ DB: new MockD1(), PBKDF2_ITERATIONS: '50000' })).toBe(50000)
    expect(pbkdf2Iterations({ DB: new MockD1(), PBKDF2_ITERATIONS: 'abc' })).toBe(100000)
    expect(pbkdf2Iterations({ DB: new MockD1(), PBKDF2_ITERATIONS: '10' })).toBe(100000)
  })
})

describe('输入校验', () => {
  it('用户名：3–20 位字母数字_-，拒绝中文/过短/过长/特殊字符', () => {
    expect(validUsername('abc')).toBe(true)
    expect(validUsername('Gao_1024-x')).toBe(true)
    expect(validUsername('ab')).toBe(false)
    expect(validUsername('a'.repeat(21))).toBe(false)
    expect(validUsername('张三')).toBe(false)
    expect(validUsername('a b')).toBe(false)
    expect(validUsername(123)).toBe(false)
  })

  it('密码：8–128 位', () => {
    expect(validPassword('12345678')).toBe(true)
    expect(validPassword('1234567')).toBe(false)
    expect(validPassword('x'.repeat(129))).toBe(false)
    expect(validPassword(null)).toBe(false)
  })

  it('邀请码：ML-XXXX-XXXX 格式', () => {
    expect(validInviteCode('ML-AB2D-EF3H')).toBe(true)
    expect(validInviteCode('ML-ABCD-EFG')).toBe(false)
    expect(validInviteCode('XX-ABCD-EF3H')).toBe(false)
    expect(validInviteCode('')).toBe(false)
  })

  it('订阅载荷：合法/超上限/坏联赛/缺字段', () => {
    const ok = { version: 1, items: [{ league: 'eng.1', teamId: 359, teamName: 'Arsenal', addedAt: '2026-12-14T00:00:00Z' }] }
    expect(validSubscriptions(ok)).toBe(true)
    expect(validSubscriptions({ version: 1, items: [] })).toBe(true)
    const over = { version: 1, items: Array.from({ length: 4 }, (_, i) => ({ league: 'eng.1', teamId: i, teamName: 'T', addedAt: 'x' })) }
    expect(validSubscriptions(over)).toBe(false)
    expect(validSubscriptions({ version: 1, items: [{ league: 'nba', teamId: 1, teamName: 'T', addedAt: 'x' }] })).toBe(false)
    expect(validSubscriptions({ version: 1, items: [{ league: 'eng.1', teamId: '359', teamName: 'T', addedAt: 'x' }] })).toBe(false)
    expect(validSubscriptions(null)).toBe(false)
  })

  it('收藏载荷：合法/超上限/坏形状', () => {
    const fav = (id: number) => ({ league: 'eng.1', name: 'X', addedAt: 'x', teamId: id })
    expect(validFavorites({ version: 1, teams: [fav(1)], players: [] })).toBe(true)
    const over = { version: 1, teams: Array.from({ length: 51 }, (_, i) => fav(i)), players: [] }
    expect(validFavorites(over)).toBe(false)
    expect(validFavorites({ version: 1, teams: [], players: [{ league: 'eng.1', name: 'P', addedAt: 'x', athleteId: 9 }] })).toBe(true)
    expect(validFavorites({ version: 1, teams: 'x', players: [] })).toBe(false)
    expect(validFavorites(null)).toBe(false)
  })

  it('空载荷与前端 version=1 契约一致', () => {
    expect(emptyUserData()).toEqual({
      subscriptions: { version: 1, items: [] },
      favorites: { version: 1, teams: [], players: [] },
    })
  })
})

describe('会话与 Cookie', () => {
  it('randomToken 唯一且 base64url 安全', () => {
    const a = randomToken()
    const b = randomToken()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(a.length).toBeGreaterThanOrEqual(42)
  })

  it('getCookie 解析多 Cookie', () => {
    const req = new Request('https://x.dev/', { headers: { cookie: 'other=1; ml_session=abc123; third=z' } })
    expect(getCookie(req, 'ml_session')).toBe('abc123')
    expect(getCookie(req, 'missing')).toBeNull()
  })

  it('会话 Cookie 带 HttpOnly/Secure/SameSite=Lax；清除 Max-Age=0', () => {
    const c = sessionCookie('tok')
    expect(c).toContain('ml_session=tok')
    expect(c).toContain('HttpOnly')
    expect(c).toContain('Secure')
    expect(c).toContain('SameSite=Lax')
    expect(clearSessionCookie()).toContain('Max-Age=0')
  })
})
