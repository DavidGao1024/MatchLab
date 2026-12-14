// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useUserDataStore } from '../../src/stores/userData'
import { useAuthStore } from '../../src/stores/auth'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mockFetch.mockReset()
  setActivePinia(createPinia())
})
afterEach(() => { vi.useRealTimers() })

describe('userData 云同步钩子（子项目 3）', () => {
  it('登录态：本地落盘后触发 schedulePush', async () => {
    vi.useFakeTimers()
    const ud = useUserDataStore()
    await ud.init()
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    const spy = vi.spyOn(auth, 'schedulePush')
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    await vi.advanceTimersByTimeAsync(200)
    expect(spy).toHaveBeenCalled()
  })

  it('未登录：persist 照常写本地，schedulePush 内部无请求', async () => {
    vi.useFakeTimers()
    const ud = useUserDataStore()
    await ud.init()
    ud.addSubscription({ league: 'eng.1', teamId: 359, teamName: 'Arsenal' })
    await vi.advanceTimersByTimeAsync(200)
    expect(JSON.parse(localStorage.getItem('matchlab:subscriptions')!).items).toHaveLength(1)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('applyCloud：覆盖本地 + 写 localStorage，不回推云端（防回声）', async () => {
    const ud = useUserDataStore()
    await ud.init()
    const auth = useAuthStore()
    auth.backendAvailable = true
    auth.user = 'david_1024'
    ud.addSubscription({ league: 'eng.1', teamId: 367, teamName: 'Spurs' })
    ud.applyCloud(
      { version: 1, items: [{ league: 'esp.1', teamId: 86, teamName: 'Real Madrid', addedAt: 'x' }] },
      { version: 1, teams: [{ league: 'esp.1', name: 'Real Madrid', addedAt: 'x', teamId: 86 }], players: [] },
    )
    expect(ud.subscriptions.map((s) => s.teamId)).toEqual([86])
    expect(ud.favorites.teams).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem('matchlab:subscriptions')!).items[0].teamId).toBe(86)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('applyCloud 走 migrate 容错：坏载荷降级为空而不崩', async () => {
    const ud = useUserDataStore()
    await ud.init()
    ud.applyCloud(null, { garbage: true })
    expect(ud.subscriptions).toEqual([])
    expect(ud.favorites).toEqual({ teams: [], players: [] })
  })
})
