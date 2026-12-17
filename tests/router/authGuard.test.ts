// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import router from '../../src/router'
import { useAuthStore } from '../../src/stores/auth'
import { __resetAuthInitForTests } from '../../src/stores/auth'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const ok = (json: unknown) => Promise.resolve({ ok: true, json: async () => json })

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  mockFetch.mockReset()
  __resetAuthInitForTests()
  setActivePinia(createPinia())
  // 默认：后端可用、已探测、未登录、刚验过（各用例自行改）
  const auth = useAuthStore()
  auth.probed = true
  auth.backendAvailable = true
  auth.user = null
  auth.lastVerifiedAt = Date.now()
  // 默认 me 401（未登录），其余端点 ok
  mockFetch.mockImplementation((input: unknown) => {
    const url = String(input)
    if (url.includes('api/auth/me')) return Promise.resolve({ ok: false, status: 401, json: async () => ({}) })
    return ok({ ok: true })
  })
  await router.push('/login')
})

describe('登录墙路由守卫（CF 线路）', () => {
  it('未登录访问内容页 → 弹回登录页（不带 redirect，登录后一律进首页）', async () => {
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBeUndefined()
  })

  it('未登录访问首页同样被拦', async () => {
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('已登录 → 直达内容页', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/eng.1/standings')
  })

  it('登录页自身豁免', async () => {
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('SPA 内已登录访问登录页 → 回首页（不再网络验真）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    await router.push('/') // 先离开 /login，避免重复导航被 vue-router 去重
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(false)
  })

  it('超 5 分钟未验 + 复验失效 → 内容页弹回登录页', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    auth.lastVerifiedAt = Date.now() - 6 * 60 * 1000
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('GH 线路（后端不可用）→ 无墙，公开体验不变', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = false
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/eng.1/standings')
  })

  it('探测失败（线路未确认）→ fail-closed，未登录访问内容页仍拦到登录页（堵 bypass）', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = false
    auth.probeFailed = true
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/login')
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('非法联赛参数仍打回首页（登录态下）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    await router.push('/nba/standings')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('未探测时 init 只探测线路：未登录仍落登录页，不免登录不验会话', async () => {
    const auth = useAuthStore()
    auth.probed = false
    mockFetch.mockImplementation((input: unknown) => {
      const url = String(input)
      if (url.includes('api/health')) return ok({ ok: true })
      if (url.includes('api/auth/me')) return ok({ username: 'david_1024', isAdmin: false })
      return ok({ ok: true })
    })
    await router.push('/favorites')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(auth.user).toBeNull()
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(false)
  })

  it('线路已缓存：未登录访问首页立即弹登录页，零网络等待', async () => {
    // probed=true（beforeEach，相当于线路已缓存）；fetch 全挂起也不挡
    mockFetch.mockImplementation(() => new Promise(() => {}))
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('未登录进登录页直接出表单：不触发 me 验真（无启动免登录）', async () => {
    await router.push('/') // 未登录 → 弹到 /login
    expect(router.currentRoute.value.path).toBe('/login')
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('api/auth/me'))).toBe(false)
  })

  it('浏览超5分钟 + 复验网络失败 → 仍放行内容页（不弹登录死循环，2026-12-17）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    auth.lastVerifiedAt = Date.now() - 6 * 60 * 1000
    mockFetch.mockImplementation(() => Promise.reject(new Error('network'))) // 复验网络失败，非 401
    await router.push('/eng.1/standings').catch(() => {})
    expect(router.currentRoute.value.path).toBe('/eng.1/standings')
    expect(auth.user).toBe('david_1024') // 网络失败不清登录态
  })

  it('浏览超5分钟 + 复验 5xx → 仍放行内容页（服务器错误≠会话失效）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    auth.lastVerifiedAt = Date.now() - 6 * 60 * 1000
    mockFetch.mockImplementation(() => Promise.resolve({ ok: false, status: 503, json: async () => ({}) }))
    await router.push('/eng.1/standings').catch(() => {})
    expect(router.currentRoute.value.path).toBe('/eng.1/standings')
  })
})
