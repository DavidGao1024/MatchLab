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

  it('已登录访问登录页 → 服务端验真后回首页（不让输入）', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    mockFetch.mockImplementation((input: unknown) => {
      const url = String(input)
      if (url.includes('api/auth/me')) return ok({ username: 'david_1024', isAdmin: false })
      return ok({ ok: true })
    })
    await router.push('/') // 先离开 /login，避免重复导航被 vue-router 去重
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('会话已失效（me 401）访问登录页 → 不放行，出登录页', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024' // pinia 旧态，但服务端 me 默认 401
    await router.push('/')
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(auth.user).toBeNull() // 复检 401 清态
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

  it('无会话提示访客：访问首页立即弹登录页，登录页不等验真（me 挂起不阻塞）', async () => {
    // me/health 全挂起：守卫若等验真，本用例将超时
    mockFetch.mockImplementation(() => new Promise(() => {}))
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('有会话提示访客进登录页：仍先验真（有效 → 回首页，不闪表单）', async () => {
    const auth = useAuthStore()
    // 先借 GH 态落到首页（避免「重定向到当前页」被 vue-router 去重），再切回 CF + 提示
    auth.backendAvailable = false
    await router.push('/')
    auth.backendAvailable = true
    auth.sessionHint = true
    mockFetch.mockImplementation((input: unknown) => {
      const url = String(input)
      if (url.includes('api/auth/me')) return ok({ username: 'david_1024', isAdmin: false })
      return ok({ ok: true })
    })
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/')
  })
})
