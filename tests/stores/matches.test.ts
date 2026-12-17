// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMatchesStore } from '../../src/stores/matches'
import { clearScoreCache } from '../../src/composables/useEspanFetch'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const ok = (json: unknown) => Promise.resolve({ ok: true, json: async () => json })

function makeMatch(over: Record<string, unknown> = {}) {
  return {
    eventId: 'e1', date: '2025-08-16T14:00Z', status: 'pre', completed: false,
    venue: 'Stadium',
    home: { id: 359, name: 'Arsenal', abbreviation: 'ARS', logo: '', score: null, winner: null },
    away: { id: 100, name: 'Everton', abbreviation: 'EVE', logo: '', score: null, winner: null },
    ...over,
  }
}

/** 让 eng.1 某月静态 JSON 返回指定 matches，其余（含欧冠）返回空（联赛感知，避免跨联赛串月） */
function mockMonth(month: string, matches: unknown[]) {
  mockFetch.mockImplementation((input) => {
    const url = String(input)
    if (url.includes(`eng.1/matches/${month}.json`)) return ok({ matches })
    return ok({ matches: [] })
  })
}

beforeEach(() => {
  localStorage.clear()
  clearScoreCache()
  mockFetch.mockReset()
  setActivePinia(createPinia())
})

describe('loadTeamSchedule', () => {
  afterEach(() => { vi.useRealTimers() })

  it('只保留该队主/客场比赛', async () => {
    const store = useMatchesStore()
    mockMonth('2025-08', [
      makeMatch({ eventId: 'ars-home', home: { id: 359, name: 'Arsenal' } }),
      makeMatch({ eventId: 'ars-away', date: '2025-08-20T14:00Z', home: { id: 100, name: 'Everton' }, away: { id: 359, name: 'Arsenal' } }),
      makeMatch({ eventId: 'other', home: { id: 100, name: 'Everton' }, away: { id: 200, name: 'Chelsea' } }),
    ])
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['ars-home', 'ars-away'])
  })

  it('按开球时间正序排列', async () => {
    const store = useMatchesStore()
    mockMonth('2025-08', [
      makeMatch({ eventId: 'late', date: '2025-08-30T14:00Z', home: { id: 359, name: 'Arsenal' } }),
      makeMatch({ eventId: 'early', date: '2025-08-10T14:00Z', home: { id: 359, name: 'Arsenal' } }),
    ])
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['early', 'late'])
  })

  it('单月加载失败不连坐其余月', async () => {
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('eng.1/matches/2025-08.json')) return Promise.reject(new Error('boom'))
      if (url.includes('eng.1/matches/2025-09.json')) return ok({ matches: [makeMatch({ eventId: 'sep', home: { id: 359, name: 'Arsenal' } })] })
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['sep'])
  })

  it('并发调用时旧请求不覆盖新请求（代际防护）', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2024-06-15T00:00:00Z')) // 让 currentMonth 落在任何赛季之外，全走静态
    const store = useMatchesStore()
    let releaseOld: (() => void) | null = null
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('eng.1/matches/2025-08.json')) {
        return new Promise((resolve) => { releaseOld = () => resolve(ok({ matches: [makeMatch({ eventId: 'old', home: { id: 359, name: 'Arsenal' } })] })) })
      }
      if (url.includes('eng.1/matches/2026-08.json')) {
        return ok({ matches: [makeMatch({ eventId: 'new', home: { id: 359, name: 'Arsenal' } })] })
      }
      return ok({ matches: [] })
    })

    const pOld = store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const pNew = store.loadTeamSchedule('eng.1', 359, '2026', 'european')
    await pNew // 新请求（2026 赛季）先完成
    releaseOld!() // 旧请求（2025 赛季）的慢月份之后才完成
    await pOld

    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['new']) // 不被旧请求覆盖为 'old'
  })
})

describe('loadTeamSchedule 并入欧冠（2026-12-17）', () => {
  afterEach(() => { vi.useRealTimers() })

  it('欧洲国内联赛队：欧冠赛程并入，标注来源赛事、按时间排序', async () => {
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('eng.1/matches/2025-08.json')) return ok({ matches: [makeMatch({ eventId: 'epl', date: '2025-08-16T14:00Z' })] })
      if (url.includes('uefa.champions/matches/2025-09.json')) return ok({ matches: [makeMatch({ eventId: 'ucl', date: '2025-09-17T14:00Z', home: { id: 500, name: 'Bayern' }, away: { id: 359, name: 'Arsenal' } })] })
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const sch = store.teamSchedules['eng.1/359']
    expect(sch.map((m) => m.eventId)).toEqual(['epl', 'ucl'])
    expect(sch.find((m) => m.eventId === 'epl')?.league).toBe('eng.1')
    expect(sch.find((m) => m.eventId === 'ucl')?.league).toBe('uefa.champions')
  })

  it('中超队不请求欧冠（无欧冠数据）', async () => {
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('chn.1/matches/2025-08.json')) return ok({ matches: [makeMatch({ eventId: 'csl', home: { id: 359, name: 'Shanghai Port' } })] })
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('chn.1', 359, '2025', 'calendar')
    expect(store.teamSchedules['chn.1/359'].map((m) => m.eventId)).toEqual(['csl'])
    expect(mockFetch.mock.calls.some((c) => String(c[0]).includes('uefa.champions'))).toBe(false)
  })

  it('同 eventId 跨联赛去重（保留先出现者）', async () => {
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('eng.1/matches/2025-08.json')) return ok({ matches: [makeMatch({ eventId: 'dup', date: '2025-08-16T14:00Z' })] })
      if (url.includes('uefa.champions/matches/2025-08.json')) return ok({ matches: [makeMatch({ eventId: 'dup', date: '2025-08-16T14:00Z' })] })
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const sch = store.teamSchedules['eng.1/359']
    expect(sch.map((m) => m.eventId)).toEqual(['dup'])
    expect(sch[0].league).toBe('eng.1')
  })
})

describe('loadTeamSchedule 直播分支', () => {
  afterEach(() => { vi.useRealTimers() })

  const espnEvent = (id: string) => ({
    id,
    date: '2025-09-10T14:00Z',
    status: { type: { state: 'pre', completed: false }, displayClock: '0:00' },
    competitions: [{
      competitors: [
        { homeAway: 'home', team: { id: '359', displayName: 'Arsenal', abbreviation: 'ARS', logo: '' }, score: '0', winner: false },
        { homeAway: 'away', team: { id: '100', displayName: 'Everton', abbreviation: 'EVE', logo: '' }, score: '0', winner: false },
      ],
      venue: { fullName: 'Emirates Stadium' },
    }],
  })

  it('当前月走直播通道', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-09-15T00:00:00Z'))
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('espn') && url.includes('eng.1')) return ok({ events: [espnEvent('live1')] })
      if (url.includes('espn')) return ok({ events: [] }) // 欧冠当月无该队比赛
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['live1'])
  })

  it('直播失败回落静态快照', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-09-15T00:00:00Z'))
    const store = useMatchesStore()
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('espn')) return Promise.reject(new Error('espn down'))
      if (url.includes('eng.1/matches/2025-09.json')) return ok({ matches: [makeMatch({ eventId: 'snap', home: { id: 359, name: 'Arsenal' } })] })
      return ok({ matches: [] })
    })
    await store.loadTeamSchedule('eng.1', 359, '2025', 'european')
    const ids = store.teamSchedules['eng.1/359'].map((m) => m.eventId)
    expect(ids).toEqual(['snap'])
  })
})
