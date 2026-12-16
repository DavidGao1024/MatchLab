// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAppStore, __resetLeaguesInFlightForTests } from '../../src/stores/app'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const LEAGUES = { leagues: [{ slug: 'eng.1', name: '英超', color: '#3D195B', season: '2026', seasonType: 'european' }] }

beforeEach(() => {
  localStorage.clear()
  __resetLeaguesInFlightForTests()
  mockFetch.mockReset()
  mockFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => LEAGUES }))
  setActivePinia(createPinia())
})

describe('loadLeagues 在途去重（冷启动并发不重复拉）', () => {
  it('并发两次只发一次 fetch，且都拿到数据', async () => {
    const app = useAppStore()
    await Promise.all([app.loadLeagues(), app.loadLeagues()])
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(app.leagues).toHaveLength(1)
  })

  it('落定后再调：已加载直接返回，不再 fetch', async () => {
    const app = useAppStore()
    await app.loadLeagues()
    await app.loadLeagues()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(app.leagues).toHaveLength(1)
  })
})
