// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import AdminView from '../../src/views/AdminView.vue'
import { useAuthStore } from '../../src/stores/auth'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const ok = (json: unknown) => Promise.resolve({ ok: true, json: async () => json })

const STATS = { users: 2, sessions: 1, codesTotal: 20, codesUsed: 1, dataRows: 1 }
const USERS = {
  users: [
    { id: 1, username: 'admin', isAdmin: true, createdAt: '2026-12-14T00:00:00Z', updatedAt: null, subscriptions: 0, favorites: 0 },
    { id: 2, username: 'david_1024', isAdmin: false, createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T12:00:00Z', subscriptions: 2, favorites: 5 },
  ],
  count: 2,
}
const CODES = {
  codes: [
    { code: 'ML-USED-CODE', used: true, usedBy: 'david_1024', usedAt: '2026-12-14T10:00:00Z', createdAt: '2026-12-14T00:00:00Z' },
    { code: 'ML-FREE-CODE', used: false, usedBy: null, usedAt: null, createdAt: '2026-12-14T00:00:00Z' },
  ],
  total: 2,
  used: 1,
}

function routeFetch() {
  mockFetch.mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input)
    if (url.includes('admin/stats')) return ok(STATS)
    if (url.includes('admin/users')) return ok(USERS)
    if (url.includes('admin/codes') && init?.method === 'POST') return ok({ codes: ['ML-NEW1-CODE', 'ML-NEW2-CODE'], count: 2 })
    if (url.includes('admin/codes')) return ok(CODES)
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
  })
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div/>' } },
      { path: '/login', name: 'login', component: { template: '<div/>' } },
      { path: '/admin', name: 'admin', component: AdminView },
    ],
  })
}

async function mountView() {
  const router = makeRouter()
  router.push('/admin')
  await router.isReady()
  const w = mount(AdminView, { global: { plugins: [router] } })
  await flushPromises()
  return w
}

function adminState() {
  const auth = useAuthStore()
  auth.backendAvailable = true
  auth.user = 'admin'
  auth.isAdmin = true
  return auth
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mockFetch.mockReset()
  setActivePinia(createPinia())
})

describe('AdminView 门禁', () => {
  it('后端不可用 / 未登录 / 非管理员：三种提示，无管理内容', async () => {
    let w = await mountView()
    expect(w.text()).toContain('当前线路不支持账号功能')

    const auth = useAuthStore()
    auth.backendAvailable = true
    w = await mountView()
    expect(w.text()).toContain('请先登录管理员账号')

    auth.user = 'plain_user'
    auth.isAdmin = false
    w = await mountView()
    expect(w.text()).toContain('此账号无管理员权限')
    expect(w.text()).not.toContain('概览')
  })
})

describe('AdminView 三页签', () => {
  it('概览：五计数卡片', async () => {
    adminState()
    routeFetch()
    const w = await mountView()
    expect(w.text()).toContain('管理后台')
    expect(w.text()).toContain('20') // codesTotal
    expect(w.text()).toContain('1/20') // used/total
  })

  it('用户页签：行数据 + 管理员徽章 + 订阅收藏计数', async () => {
    adminState()
    routeFetch()
    const w = await mountView()
    const usersTab = w.findAll('button').find((b) => b.text() === '用户')!
    await usersTab.trigger('click')
    await flushPromises()
    expect(w.text()).toContain('david_1024')
    expect(w.text()).toContain('管理员')
    const rows = w.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[1].text()).toContain('2') // subscriptions
    expect(rows[1].text()).toContain('5') // favorites
  })

  it('邀请码页签：已用/未用标识 + 使用人', async () => {
    adminState()
    routeFetch()
    const w = await mountView()
    const codesTab = w.findAll('button').find((b) => b.text() === '邀请码')!
    await codesTab.trigger('click')
    await flushPromises()
    expect(w.text()).toContain('ML-USED-CODE')
    expect(w.text()).toContain('已使用')
    expect(w.text()).toContain('未使用')
    expect(w.text()).toContain('david_1024')
  })

  it('生成新码：POST 后高亮展示并刷新列表', async () => {
    adminState()
    routeFetch()
    const w = await mountView()
    const codesTab = w.findAll('button').find((b) => b.text() === '邀请码')!
    await codesTab.trigger('click')
    await flushPromises()
    const genBtn = w.findAll('button').find((b) => b.text().includes('生成新邀请码'))!
    await genBtn.trigger('click')
    await flushPromises()
    const postCall = mockFetch.mock.calls.find((c) => String(c[0]).includes('admin/codes') && (c[1] as RequestInit)?.method === 'POST')
    expect(postCall).toBeTruthy()
    expect(JSON.parse((postCall![1] as RequestInit).body as string)).toEqual({ count: 5 })
    expect(w.text()).toContain('ML-NEW1-CODE')
    expect(w.text()).toContain('本次新生成')
  })

  it('接口错误文案展示', async () => {
    adminState()
    mockFetch.mockImplementation(() => Promise.resolve({ ok: false, status: 403, json: async () => ({ error: '需要管理员权限' }) }))
    const w = await mountView()
    expect(w.find('[role="alert"]').text()).toBe('需要管理员权限')
  })
})
