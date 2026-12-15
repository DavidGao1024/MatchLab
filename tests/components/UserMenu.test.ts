// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { nextTick } from 'vue'
import UserMenu from '../../src/components/layout/UserMenu.vue'
import { useAuthStore } from '../../src/stores/auth'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div/>' } },
      { path: '/admin', name: 'admin', component: { template: '<div/>' } },
      { path: '/login', name: 'login', component: { template: '<div/>' } },
    ],
  })
}

async function mountMenu() {
  const router = makeRouter()
  router.push('/')
  await router.isReady()
  const w = mount(UserMenu, { global: { plugins: [router] }, attachTo: document.body })
  return { w, router }
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  setActivePinia(createPinia())
})

describe('UserMenu 头像菜单', () => {
  it('头像首字母 + 用户名；管理员金环 + 徽章', async () => {
    const auth = useAuthStore()
    auth.user = 'admin'
    auth.isAdmin = true
    const { w } = await mountMenu()
    expect(w.text()).toContain('A')
    expect(w.text()).toContain('admin')
    expect(w.find('.border-amber-400\\/55').exists()).toBe(true)
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    expect(w.text()).toContain('管理员')
    w.unmount()
  })

  it('点按开合；点外关闭', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    const { w } = await mountMenu()
    const btn = w.find('button[aria-haspopup="menu"]')
    await btn.trigger('click')
    expect(w.find('[role="menu"]').exists()).toBe(true)
    // 点外（document 派发 pointerdown；用 Event 保 jsdom 兼容）
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(w.find('[role="menu"]').exists()).toBe(false)
    w.unmount()
  })

  it('退出登录：调 auth.logout、收起菜单并直接落登录页', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    const spy = vi.spyOn(auth, 'logout').mockResolvedValue(undefined)
    const { w, router } = await mountMenu()
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    const out = w.findAll('[role="menuitem"]').find((b) => b.text().includes('退出登录'))!
    await out.trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenCalled()
    expect(w.find('[role="menu"]').exists()).toBe(false)
    expect(router.currentRoute.value.path).toBe('/login')
    w.unmount()
  })

  it('退出请求在飞 → 转圈 + 禁用 + 菜单保持开，落定后收起', async () => {
    const auth = useAuthStore()
    auth.user = 'david_1024'
    let resolveLogout!: () => void
    vi.spyOn(auth, 'logout').mockImplementation(() => new Promise<void>((r) => { resolveLogout = r }))
    const { w } = await mountMenu()
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    const out = w.findAll('[role="menuitem"]').find((b) => b.text().includes('退出登录'))!
    await out.trigger('click')
    await nextTick()
    expect(w.text()).toContain('退出中')
    expect(w.find('.animate-spin').exists()).toBe(true)
    const pending = w.findAll('[role="menuitem"]').find((b) => b.text().includes('退出中'))!
    expect(pending.attributes('disabled')).toBeDefined()
    expect(w.find('[role="menu"]').exists()).toBe(true) // 请求未回，菜单不提前关
    resolveLogout()
    await flushPromises()
    expect(w.find('[role="menu"]').exists()).toBe(false)
    w.unmount()
  })

  it('路由变化自动关菜单', async () => {
    const auth = useAuthStore()
    auth.user = 'admin'
    auth.isAdmin = true
    const { w, router } = await mountMenu()
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    expect(w.find('[role="menu"]').exists()).toBe(true)
    await router.push('/admin')
    await nextTick()
    expect(w.find('[role="menu"]').exists()).toBe(false)
    w.unmount()
  })
})
