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
  // 默认：后端可用、已探测、未登录（各用例自行改）
  const auth = useAuthStore()
  auth.probed = true
  auth.backendAvailable = true
  auth.user = null
  mockFetch.mockImplementation(() => ok({ ok: true }))
  await router.push('/login')
})

describe('登录墙路由守卫（CF 线路）', () => {
  it('未登录访问内容页 → 弹回登录页并带 redirect', async () => {
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/eng.1/standings')
  })

  it('未登录访问首页同样被拦', async () => {
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/')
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

  it('GH 线路（后端不可用）→ 无墙，公开体验不变', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = false
    await router.push('/eng.1/standings')
    expect(router.currentRoute.value.path).toBe('/eng.1/standings')
  })

  it('非法联赛参数仍打回首页（登录态下）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    await router.push('/nba/standings')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('守卫等待 init：未探测时先验会话再放行（老访客不闪登录页）', async () => {
    const auth = useAuthStore()
    auth.probed = false
    mockFetch.mockImplementation((input: unknown) => {
      const url = String(input)
      if (url.includes('api/health')) return ok({ ok: true })
      if (url.includes('api/auth/me')) return ok({ username: 'david_1024', isAdmin: false })
      if (url.includes('api/user/data')) return ok({ subscriptions: { version: 1, items: [] }, favorites: { version: 1, teams: [], players: [] }, updatedAt: null })
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
    })
    await router.push('/favorites')
    expect(router.currentRoute.value.path).toBe('/favorites')
    expect(auth.user).toBe('david_1024')
  })
})
