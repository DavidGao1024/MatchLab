// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { nextTick } from 'vue'
import LoginView from '../../src/views/LoginView.vue'
import { useAuthStore } from '../../src/stores/auth'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div/>' } },
      { path: '/login', name: 'login', component: LoginView },
    ],
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setActivePinia(createPinia())
})

async function mountView() {
  const router = makeRouter()
  router.push('/login')
  await router.isReady()
  const w = mount(LoginView, { global: { plugins: [router] } })
  return { w, router }
}

describe('LoginView', () => {
  it('后端不可用（GH 线路）：提示文案，无表单', async () => {
    const { w } = await mountView()
    expect(w.text()).toContain('当前线路暂不支持登录')
    expect(w.find('form').exists()).toBe(false)
  })

  it('登录模式：用户名/密码输入齐全，无邀请码输入框', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    const { w } = await mountView()
    expect(w.find('input[autocomplete="username"]').exists()).toBe(true)
    expect(w.find('input[type="password"]').exists()).toBe(true)
    expect(w.find('input[placeholder="ML-XXXX-XXXX"]').exists()).toBe(false)
  })

  it('切注册页签 → 邀请码框出现', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    const { w } = await mountView()
    const tabs = w.findAll('button')
    await tabs[1].trigger('click') // 注册页签
    await nextTick()
    expect(w.text()).toContain('邀请码')
    expect(w.find('input[placeholder="ML-XXXX-XXXX"]').exists()).toBe(true)
  })

  it('客户端校验：坏用户名/短密码不发请求', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    const spy = vi.spyOn(auth, 'login')
    const { w } = await mountView()
    await w.find('input[autocomplete="username"]').setValue('a')
    await w.find('input[type="password"]').setValue('password123')
    await w.find('form').trigger('submit')
    expect(spy).not.toHaveBeenCalled()
    expect(w.text()).toContain('用户名须为')
  })

  it('合法提交 → 调 login 成功后回首页', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    const spy = vi.spyOn(auth, 'login').mockResolvedValue(true)
    const { w, router } = await mountView()
    await w.find('input[autocomplete="username"]').setValue('david_1024')
    await w.find('input[type="password"]').setValue('password123')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith('david_1024', 'password123')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('服务端错误文案展示', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    vi.spyOn(auth, 'login').mockImplementation(async () => {
      auth.error = '用户名或密码错误'
      return false
    })
    const { w } = await mountView()
    await w.find('input[autocomplete="username"]').setValue('david_1024')
    await w.find('input[type="password"]').setValue('wrongpass1')
    await w.find('form').trigger('submit')
    await nextTick()
    expect(w.find('[role="alert"]').text()).toBe('用户名或密码错误')
  })

  it('已登录直达：身份面板 + 退出按钮', async () => {
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    const spy = vi.spyOn(auth, 'logout').mockResolvedValue(undefined)
    const { w } = await mountView()
    expect(w.text()).toContain('david_1024')
    expect(w.find('form').exists()).toBe(false)
    const outBtn = w.findAll('button').find((b) => b.text().includes('退出登录'))!
    await outBtn.trigger('click')
    expect(spy).toHaveBeenCalled()
  })
})
