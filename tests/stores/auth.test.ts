// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore, __resetAuthInitForTests } from '../../src/stores/auth'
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
  it('health ok → 可用并缓存 localStorage；me 401 → 未登录', async () => {
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => bad(401),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(true)
    expect(auth.user).toBeNull()
    expect(localStorage.getItem('matchlab:backend-available')).toBe('1')
  })

  it('GH 线路：health 返回 HTML（json 解析失败）→ 不可用，登录 UI 隐藏', async () => {
    mockFetch.mockImplementation(() => Promise.resolve({ ok: true, json: async () => { throw new Error('not json') } }))
    const auth = useAuthStore()
    await auth.init()
    expect(auth.backendAvailable).toBe(false)
    expect(localStorage.getItem('matchlab:backend-available')).toBe('0')
  })

  it('探测结果走缓存（兼容旧 sessionStorage 存量），不重复发 health', async () => {
    sessionStorage.setItem('matchlab:backend-available', '1')
    routeFetch({ 'api/auth/me': () => bad(401) })
    const auth = useAuthStore()
    await auth.init()
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/health'))).toBe(false)
  })

  it('已登录启动：me 认会话 + 云端有货覆盖本地', async () => {
    const cloud = {
      subscriptions: { version: 1, items: [{ league: 'eng.1', teamId: 359, teamName: 'Arsenal', addedAt: 'x' }] },
      favorites: { version: 1, teams: [], players: [] },
      updatedAt: '2026-12-14T00:00:00Z',
    }
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(cloud),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.user).toBe('david_1024')
    const ud = useUserDataStore()
    expect(ud.subscriptions.map((s) => s.teamId)).toEqual([359])
    expect(JSON.parse(localStorage.getItem('matchlab:subscriptions')!).items).toHaveLength(1)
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

  it('启动 me 带 isAdmin → store 置位', async () => {
    routeFetch({
      'api/health': () => ok({ ok: true }),
      'api/auth/me': () => ok({ username: 'admin', isAdmin: true }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.isAdmin).toBe(true)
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

  it('登录请求卡死 → 12s 超时落定，busy 清除 + 报错', async () => {
    vi.useFakeTimers()
    const auth = useAuthStore()
    auth.backendAvailable = true
    hangingFetch()
    const p = auth.login('david_1024', 'password123')
    await vi.advanceTimersByTimeAsync(12000)
    const ok = await p
    expect(ok).toBe(false)
    expect(auth.busy).toBe(false)
    expect(auth.error).toBeTruthy()
  })

  it('退出请求卡死 → 超时仍清登录态', async () => {
    vi.useFakeTimers()
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    hangingFetch()
    const p = auth.logout()
    await vi.advanceTimersByTimeAsync(12000)
    await p
    expect(auth.user).toBeNull()
  })

  it('退出清客户端会话 Cookie（即便服务端登出失败）', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    document.cookie = 'ml_session=abc123; Path=/'
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')))
    await auth.logout()
    expect(auth.user).toBeNull()
    expect(document.cookie).not.toContain('ml_session=abc123')
  })
})

describe('会话提示：无提示访客一上来就进登录页（2026-12-16）', () => {
  it('无提示 + 线路缓存：init 不等 me 立即落定（me 挂起不阻塞）', async () => {
    localStorage.setItem('matchlab:backend-available', '1')
    // me 永不返回：init 若等它，本用例将超时
    mockFetch.mockImplementation(() => new Promise(() => {}))
    const auth = useAuthStore()
    await auth.init()
    expect(auth.probed).toBe(true)
    expect(auth.backendAvailable).toBe(true)
    expect(auth.user).toBeNull()
    // 后台补验已发出（不阻塞放行）
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(true)
  })

  it('有提示：启动先验真，me 有效 → 认会话 + 写提示', async () => {
    localStorage.setItem('matchlab:backend-available', '1')
    localStorage.setItem('matchlab:session-hint', '1')
    routeFetch({
      'api/auth/me': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.user).toBe('david_1024')
    expect(localStorage.getItem('matchlab:session-hint')).toBe('1')
  })

  it('有提示但 me 401：清提示 + 清本机（会话失效不串数据）', async () => {
    localStorage.setItem('matchlab:backend-available', '1')
    localStorage.setItem('matchlab:session-hint', '1')
    localStorage.setItem('matchlab:subscriptions', JSON.stringify({ version: 1, items: [{ league: 'eng.1', teamId: 359, teamName: 'Arsenal', addedAt: 'x' }] }))
    routeFetch({ 'api/auth/me': () => bad(401) })
    const auth = useAuthStore()
    await auth.init()
    expect(auth.user).toBeNull()
    expect(auth.sessionHint).toBe(false)
    expect(localStorage.getItem('matchlab:session-hint')).toBeNull()
    expect(localStorage.getItem('matchlab:subscriptions')).toBeNull()
  })

  it('无提示后台补验发现有效会话 → 认会话（App 监听弹回首页）', async () => {
    localStorage.setItem('matchlab:backend-available', '1')
    routeFetch({
      'api/auth/me': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
    })
    const auth = useAuthStore()
    await auth.init()
    // 后台补验异步认会话（me 即时返回时可能已落定），最终态必为已登录
    await vi.waitFor(() => expect(auth.user).toBe('david_1024'))
    expect(localStorage.getItem('matchlab:session-hint')).toBe('1')
  })

  it('后台补验不覆盖期间的手动登录', async () => {
    localStorage.setItem('matchlab:backend-available', '1')
    let resolveMe!: (v: unknown) => void
    mockFetch.mockImplementation((input: unknown) => {
      const url = String(input)
      if (url.includes('api/auth/me')) return new Promise((r) => { resolveMe = r })
      if (url.includes('api/auth/login')) return ok({ username: 'new_user' })
      if (url.includes('api/user/data')) return ok(EMPTY_CLOUD)
      return bad(404)
    })
    const auth = useAuthStore()
    await auth.init() // 后台补验发出（me 挂起）
    await auth.login('new_user', 'password123')
    resolveMe({ ok: true, json: async () => ({ username: 'old_user' }) })
    await new Promise((r) => setTimeout(r, 20))
    expect(auth.user).toBe('new_user')
  })

  it('登录成功写提示；退出清提示', async () => {
    routeFetch({
      'api/auth/login': () => ok({ username: 'david_1024' }),
      'api/user/data': () => ok(EMPTY_CLOUD),
      'api/auth/logout': () => ok({ ok: true }),
    })
    const auth = useAuthStore()
    auth.backendAvailable = true
    await auth.login('david_1024', 'password123')
    expect(localStorage.getItem('matchlab:session-hint')).toBe('1')
    await auth.logout()
    expect(localStorage.getItem('matchlab:session-hint')).toBeNull()
    expect(auth.sessionHint).toBe(false)
  })
})
