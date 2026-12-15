// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { nextTick } from 'vue'
import AppHeader from '../../src/components/layout/AppHeader.vue'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div/>' } },
      { path: '/login', name: 'login', component: { template: '<div/>' } },
      { path: '/:league/standings', name: 'standings', component: { template: '<div/>' } },
    ],
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
})

describe('AppHeader', () => {
  it('PC 端搜索框可见（hidden md:block 类）', () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    const search = w.find('.hidden.md\\:block')
    expect(search.exists()).toBe(true)
  })

  it('移动端搜索图标按钮存在（md:hidden 类）', () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    const btns = w.findAll('button.md\\:hidden')
    expect(btns.length).toBeGreaterThan(0)
  })

  it('点击搜索图标触发全屏搜索层', async () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    const searchBtn = w.find('button.md\\:hidden')
    await searchBtn.trigger('click')
    await nextTick()
    const overlay = document.querySelector('.mobile-search-overlay')
    expect(overlay).not.toBeNull()
  })

  it('全屏层取消按钮关闭层', async () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    const searchBtn = w.find('button.md\\:hidden')
    await searchBtn.trigger('click')
    await nextTick()
    const cancelBtn = document.querySelector('.mobile-search-overlay .cancel-btn') as HTMLElement
    expect(cancelBtn).not.toBeNull()
    cancelBtn.click()
    await nextTick()
    await new Promise((r) => setTimeout(r, 10))
    expect(document.querySelector('.mobile-search-overlay')).toBeNull()
  })

  it('路由变化 → 全屏层自动关（回车跳详情后不困在搜索层）', async () => {
    const router = makeRouter()
    router.push('/')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    await w.find('button.md\\:hidden').trigger('click')
    await nextTick()
    expect(document.querySelector('.mobile-search-overlay')).not.toBeNull()
    router.push('/eng.1/standings')
    await new Promise((r) => setTimeout(r, 10))
    expect(document.querySelector('.mobile-search-overlay')).toBeNull()
  })

  it('顶行容器带 flex-wrap 与 md:flex-nowrap', () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    const container = w.find('header > div')
    expect(container.classes()).toContain('flex-wrap')
    expect(container.classes()).toContain('md:flex-nowrap')
  })

  it('首页路由：LeagueTabs wrapper 带 order-last w-full（移动端整行）', async () => {
    const router = makeRouter()
    router.push('/')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    const nav = w.find('nav.overflow-x-auto') // LeagueTabs 根
    const wrapper = nav.element.parentElement as HTMLElement
    expect(wrapper.className).toContain('order-last')
    expect(wrapper.className).toContain('w-full')
    expect(wrapper.className).toContain('md:min-w-0')
  })

  it('联赛路由：LeagueTabs wrapper 带 hidden（移动端交给 LeaguePicker）', async () => {
    const router = makeRouter()
    router.push('/eng.1/standings')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    const nav = w.find('nav.overflow-x-auto')
    const wrapper = nav.element.parentElement as HTMLElement
    expect(wrapper.className).toContain('hidden')
    expect(wrapper.className).toContain('md:min-w-0')
  })
})

describe('AppHeader 账号入口（子项目 3）', () => {
  it('后端不可用（GH 线路默认）：登录入口零出现', () => {
    const w = mount(AppHeader, { global: { plugins: [makeRouter()] } })
    expect(w.text()).not.toContain('登录')
    expect(w.find('a[href="/login"]').exists()).toBe(false)
  })

  it('后端可用 + 未登录：出现登录链接', async () => {
    const { useAuthStore } = await import('../../src/stores/auth')
    const auth = useAuthStore()
    auth.backendAvailable = true
    const router = makeRouter()
    router.push('/')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    const link = w.find('a[href="/login"]')
    expect(link.exists()).toBe(true)
    expect(link.text()).toContain('登录')
  })

  it('后端可用 + 已登录：头像菜单，点开后见用户名 + 退出登录', async () => {
    const { useAuthStore } = await import('../../src/stores/auth')
    const { vi } = await import('vitest')
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    const spy = vi.spyOn(auth, 'logout').mockResolvedValue(undefined)
    const router = makeRouter()
    router.push('/')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    expect(w.text()).toContain('david_1024')
    expect(w.find('a[href="/login"]').exists()).toBe(false)
    // 菜单默认收起
    expect(w.find('[role="menu"]').exists()).toBe(false)
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    expect(w.find('[role="menu"]').exists()).toBe(true)
    const outBtn = w.findAll('[role="menuitem"]').find((b) => b.text().includes('退出登录'))!
    await outBtn.trigger('click')
    expect(spy).toHaveBeenCalled()
  })

  it('管理员：菜单内含管理后台入口；非管理员零出现', async () => {
    const { useAuthStore } = await import('../../src/stores/auth')
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'admin'
    auth.isAdmin = true
    const router = makeRouter()
    router.push('/')
    await router.isReady()
    const w = mount(AppHeader, { global: { plugins: [router] } })
    await w.find('button[aria-haspopup="menu"]').trigger('click')
    const adminLink = w.find('[role="menu"] a[href="/admin"]')
    expect(adminLink.exists()).toBe(true)
    expect(adminLink.text()).toContain('管理后台')
    expect(w.text()).toContain('管理员')

    auth.isAdmin = false
    await nextTick()
    expect(w.find('[role="menu"] a[href="/admin"]').exists()).toBe(false)
  })
})
