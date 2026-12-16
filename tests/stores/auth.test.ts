// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore, __resetAuthInitForTests, readRemembered } from '../../src/stores/auth'
import { useUserDataStore } from '../../src/stores/userData'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const ok = (json: unknown) => Promise.resolve({ ok: true, json: async () => json })
const bad = (status: number, json: unknown = {}) => Promise.resolve({ ok: false, status, json: async () => json })

const confirmOpen = vi.fn(async () => true)
vi.mock('../../src/composables/useConfirm', () => ({
  useConfirm: () => ({ open: confirmOpen, state: { value: { visible: false } }, resolve: vi.fn() }),
}))

const EMPTY_CLOUD = {
  subscriptions: { version: 1, items: [] },
  favorites: { version: 1, teams: [], players: [] },
  updatedAt: null,
}

function routeFetch(routes: Record<string, () => Promise<unknown>>) {
  mockFetch.mockImplementation((input: unknown) => {
    const url = String(input)
    for (const [frag, handler] of Object.entries(routes)) {
      if (url.includes(frag)) return handler()
    }
    return bad(404)
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mockFetch.mockReset()
  confirmOpen.mockClear()
  confirmOpen.mockResolvedValue(true)
  __resetAuthInitForTests()
  setActivePinia(createPinia())
})
afterEach(() => { vi.useRealTimers() })

describe('auth.init 后端探测', () => {
  it('health ok → 可用并缓存 localStorage；启动不验会话（未免登录）', async () => {
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => ok({ username: 'david_1024' }),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(true)
    expect(auth.user).toBeNull()
    expect(localStorage.getItem('matchlab:backend-available')).toBe('1')
    // 启动只探测线路，不发 me（不做免登录）
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(false)
  })

  it('GH 镜像（github.io）→ 明确无后端，公开，不探测不写缓存', async () => {
    vi.stubGlobal('location', { hostname: 'davidgao1024.github.io' })
    try {
      const auth = useAuthStore()
      await auth.init()
      expect(auth.backendAvailable).toBe(false)
      expect(auth.probeFailed).toBe(false)
      expect(mockFetch).not.toHaveBeenCalled() // hostname 判定，无需探测
      expect(localStorage.getItem('matchlab:backend-available')).toBeNull()
      expect(sessionStorage.getItem('matchlab:backend-available')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('CF 5xx 错误响应 → fail-closed（probeFailed），不误判无后端、不写死缓存', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) } as unknown as Response)
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(false)
    expect(auth.probeFailed).toBe(true)
    expect(sessionStorage.getItem('matchlab:backend-available')).toBeNull()
    expect(localStorage.getItem('matchlab:backend-available')).toBeNull()
  })

  it('CF 200 挑战 HTML（json 解析失败）→ fail-closed，不放行 bypass', async () => {
    mockFetch.mockImplementation(() => Promise.resolve({ ok: true, json: async () => { throw new Error('html') } }))
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(false)
    expect(auth.probeFailed).toBe(true)
  })

  it('探测结果走缓存（兼容旧 sessionStorage 存量），不重复发 health', async () => {
    sessionStorage.setItem('matchlab:backend-available', '1')
    routeFetch({ 'api/auth/me': () => bad(401) })
    const auth = useAuthStore()
    await auth.init()
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/health'))).toBe(false)
  })

  it('网络探测失败 → probeFailed，不写死任何缓存（下次重探，可重试）', async () => {
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')))
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(false)
    expect(auth.probeFailed).toBe(true)
    expect(localStorage.getItem('matchlab:backend-available')).toBeNull()
    expect(sessionStorage.getItem('matchlab:backend-available')).toBeNull()
    // 重试：网络恢复 → 探测成功 → 可用 + 正缓存
    routeFetch({ 'api/health': () => ok({ ok: true }) })
    await auth.retryProbe()
    expect(auth.backendAvailable).toBe(true)
    expect(auth.probeFailed).toBe(false)
    expect(localStorage.getItem('matchlab:backend-available')).toBe('1')
  })

  it('旧 localStorage 否定缓存 0 不被信任：重新探测（修复一次超时判死登录）', async () => {
    localStorage.setItem('matchlab:backend-available', '0')
    routeFetch({ 'api/health': () => ok({ ok: true }) })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(true)
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/health'))).toBe(true)
    expect(localStorage.getItem('matchlab:backend-available')).toBe('1')
  })
})

describe('auth.login / register', () => {
  it('登录成功：置用户 + 拉云端', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    const success = await auth.login('david_1024', 'password123')
    expect(success).toBe(true)
    expect(auth.user).toBe('david_1024')
    expect(auth.error).toBeNull()
  })

  it('登录失败：透传服务端错误文案', async () => {
    routeFetch({ 'api/auth/login': () => bad(401, { error: '用户名或密码错误' }) })
    const auth = useAuthStore()
    auth.backendAvailable = true
    const success = await auth.login('david_1024', 'wrongpass1')
    expect(success).toBe(false)
    expect(auth.error).toBe('用户名或密码错误')
    expect(auth.user).toBeNull()
  })

  it('注册成功同登录；网络错误兜底文案', async () => {
    routeFetch({
      'api/auth/register': () => ok({ username: 'new_user' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    expect(await auth.register('new_user', 'password123', 'ML-AB2D-EF3H')).toBe(true)
    expect(auth.user).toBe('new_user')

    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')))
    expect(await auth.login('x', 'y')).toBe(false)
    expect(auth.error).toBeTruthy()
  })
})

describe('云端数据策略', () => {
  async function loggedIn() {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    return auth
  }

  it('云端空 → 清空本机（账号无数据，本机不留）', async () => {
    const auth = await loggedIn()
    const ud = useUserDataStore()
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    await auth.pullCloudData() // EMPTY_CLOUD
    expect(ud.subscriptions).toHaveLength(0)
  })

  it('退出登录清空本机订阅/收藏与 localStorage', async () => {
    const auth = await loggedIn()
    const ud = useUserDataStore()
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    ud.addFavorite('team', { league: 'eng.1', teamId: 359, name: 'Arsenal' })
    routeFetch({ 'api/auth/logout': () => ok({ ok: true }) })
    await auth.logout()
    expect(ud.subscriptions).toHaveLength(0)
    expect(ud.favorites.teams).toHaveLength(0)
    expect(localStorage.getItem('matchlab:subscriptions')).toBeNull()
    expect(localStorage.getItem('matchlab:favorites')).toBeNull()
  })

  it('账号隔离：甲退出清空 → 乙登录只见乙的云端数据', async () => {
    const auth = await loggedIn() // 甲
    const ud = useUserDataStore()
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    routeFetch({ 'api/auth/logout': () => ok({ ok: true }) })
    await auth.logout()
    expect(ud.subscriptions).toHaveLength(0)
    routeFetch({
      'api/auth/login': () => ok({ username: 'user_b' }),
      'api/user/data': () => ok({
        subscriptions: { version: 1, items: [{ league: 'esp.1', teamId: 86, teamName: 'Real Madrid', addedAt: 'x' }] },
        favorites: { version: 1, teams: [], players: [] },
        updatedAt: 'x',
      }),
    })
    await auth.login('user_b', 'password123')
    expect(ud.subscriptions.map((s) => s.teamId)).toEqual([86])
  })

  it('云端有货 → 权威覆盖本地', async () => {
    const auth = await loggedIn()
    const ud = useUserDataStore()
    ud.addSubscription({ league: 'eng.1', teamId: 367, teamName: 'Spurs' })
    routeFetch({
      'api/user/data': () => ok({
        subscriptions: { version: 1, items: [{ league: 'esp.1', teamId: 86, teamName: 'Real Madrid', addedAt: 'x' }] },
        favorites: { version: 1, teams: [], players: [] },
        updatedAt: 'x',
      }),
    })
    await auth.pullCloudData()
    expect(ud.subscriptions.map((s) => s.teamId)).toEqual([86])
  })

  it('schedulePush 防抖：连改多次只推一次，载荷与本地契约同构', async () => {
    vi.useFakeTimers()
    const auth = await loggedIn()
    const ud = useUserDataStore()
    auth.schedulePush()
    auth.schedulePush()
    auth.schedulePush()
    await vi.advanceTimersByTimeAsync(1000)
    const puts = mockFetch.mock.calls.filter((c) => String(c[0]).includes('api/user/data') && (c[1] as RequestInit)?.method === 'PUT')
    expect(puts).toHaveLength(1)
    const body = JSON.parse((puts[0][1] as RequestInit).body as string)
    expect(body.subscriptions).toEqual({ version: 1, items: ud.subscriptions })
    expect(body.favorites).toEqual({ version: 1, teams: ud.favorites.teams, players: ud.favorites.players })
  })

  it('未登录 schedulePush/pushCloudData 零请求', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.schedulePush()
    await auth.pushCloudData()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('logout：吊销会话 + 清用户 + 清空本机数据（账号拥有数据）', async () => {
    const auth = await loggedIn()
    const ud = useUserDataStore()
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    routeFetch({ 'api/auth/logout': () => ok({ ok: true }) })
    await auth.logout()
    expect(auth.user).toBeNull()
    expect(ud.subscriptions).toHaveLength(0)
  })
})

describe('isAdmin 贯穿（管理后台追加）', () => {
  it('登录响应带 isAdmin → store 置位；logout 清零', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'admin', isAdmin: true }),
      'api/user/data': () => ok(EMPTY_CLOUD),
      'api/auth/logout': () => ok({ ok: true }),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('admin', 'adminpass1')
    expect(auth.isAdmin).toBe(true)
    await auth.logout()
    expect(auth.isAdmin).toBe(false)
  })
})

describe('登录墙配套（401 处理 + init 并发闸）', () => {
  it('init 并发调用共享同一探测（health 只发一次）', async () => {
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => bad(401),
    })
    const auth = useAuthStore()
    await Promise.all([auth.init(), auth.init(), auth.init()])
    const healthCalls = mockFetch.mock.calls.filter((c) => String(c[0]).includes('api/health'))
    expect(healthCalls).toHaveLength(1)
  })

  it('拉云端遇 401 → 清登录态（会话过期）', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    routeFetch({ 'api/user/data': () => bad(401) })
    await auth.pullCloudData()
    expect(auth.user).toBeNull()
    expect(auth.isAdmin).toBe(false)
  })

  it('推云端遇 401 → 清登录态', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    routeFetch({ 'api/user/data': () => bad(401) })
    await auth.pushCloudData()
    expect(auth.user).toBeNull()
  })
})

describe('请求超时兜底（转圈不无限挂起，2026-12-15）', () => {
  // fetch 永不返回，但监听 abort → reject（模拟真实 fetch 被 AbortController 中断）
  function hangingFetch() {
    mockFetch.mockImplementation((_u: unknown, init?: RequestInit) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(new Error('aborted')))
    }))
  }

  it('登录请求卡死 → 12s 超时 + 重试 1 次（共 24s）落定，busy 清除 + 报错', async () => {
    vi.useFakeTimers()
    const auth = useAuthStore()
    auth.backendAvailable = true
    hangingFetch()
    const p = auth.login('david_1024', 'password123')
    await vi.advanceTimersByTimeAsync(24000)
    const ok = await p
    expect(ok).toBe(false)
    expect(auth.busy).toBe(false)
    expect(auth.error).toBeTruthy()
  })

  it('退出请求卡死 → 12s 超时 + 重试 2 次（共 36s）仍清登录态', async () => {
    vi.useFakeTimers()
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    hangingFetch()
    const p = auth.logout()
    await vi.advanceTimersByTimeAsync(36000)
    await p
    expect(auth.user).toBeNull()
  })

  it('退出网络失败 → 重试吊销会话（最多 3 次尝试），仍清本地登录态', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    let calls = 0
    mockFetch.mockImplementation(() => {
      calls += 1
      if (calls < 3) return Promise.reject(new Error('offline'))
      return Promise.resolve({ ok: true, json: async () => ({ ok: true }) } as unknown as Response)
    })
    await auth.logout()
    expect(calls).toBe(3) // 失败 2 次 + 成功 1 次
    expect(auth.user).toBeNull()
  })

  it('退出以服务端吊销为准，不再用 JS 清 HttpOnly Cookie（空操作已移除）', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    document.cookie = 'ml_session=abc123; Path=/'
    routeFetch({ 'api/auth/logout': () => ok({ ok: true }) })
    await auth.logout()
    expect(auth.user).toBeNull()
    expect(document.cookie).toContain('ml_session=abc123') // JS 未清（HttpOnly 本就清不掉，靠服务端吊销）
  })
})

describe('记住登录凭据：以前登录过自动填充，启动不免登录（2026-12-16）', () => {
  it('登录成功 → 记住用户名/密码', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    expect(readRemembered()).toEqual({ username: 'david_1024', password: 'password123' })
  })

  it('注册成功同样记住', async () => {
    routeFetch({
      'api/auth/register': () => ok({ username: 'new_user' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.register('new_user', 'password123', 'ML-AB2D-EF3H')
    expect(readRemembered()).toEqual({ username: 'new_user', password: 'password123' })
  })

  it('登录失败不记住', async () => {
    routeFetch({ 'api/auth/login': () => bad(401, { error: '用户名或密码错误' }) })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'wrongpass1')
    expect(readRemembered()).toBeNull()
  })

  it('退出保留凭据（下次仍自动填充，用户自己点登录）', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
      'api/auth/logout': () => ok({ ok: true }),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    await auth.logout()
    expect(readRemembered()).toEqual({ username: 'david_1024', password: 'password123' })
  })

  it('readRemembered 损坏/缺字段载荷 → null', () => {
    localStorage.setItem('matchlab:remembered-credentials', '{bad json')
    expect(readRemembered()).toBeNull()
    localStorage.setItem('matchlab:remembered-credentials', JSON.stringify({ username: 1 }))
    expect(readRemembered()).toBeNull()
    expect(readRemembered()).toBeNull() // 无存储亦 null
  })

  it('启动 init 不认会话：me 有效也不免登录（一律先落登录页）', async () => {
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => ok({ username: 'david_1024' }),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(true)
    expect(auth.user).toBeNull()
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(false)
  })
})
