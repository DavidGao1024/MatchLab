// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useStandingsStore } from '../../src/stores/standings'
import { clearScoreCache } from '../../src/composables/useEspanFetch'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

const ok = (json: unknown) => Promise.resolve({ ok: true, json: async () => json })

/** ESPN 实时 scoreboard 事件：Arsenal 3-0 Everton（已完赛） */
function espnEvent(id: string) {
  return {
    id,
    date: '2026-08-22T14:00Z',
    status: { type: { state: 'post', completed: true }, displayClock: 'FT' },
    competitions: [{
      competitors: [
        { homeAway: 'home', team: { id: '359', displayName: 'Arsenal', abbreviation: 'ARS', logo: '' }, score: '3', winner: true },
        { homeAway: 'away', team: { id: '100', displayName: 'Everton', abbreviation: 'EVE', logo: '' }, score: '0', winner: false },
      ],
      venue: { fullName: 'Emirates Stadium' },
    }],
  }
}

/** 静态月份赛程：主队 2-0 客队（已完赛） */
function staticMatch(homeId: number, awayId: number) {
  return {
    eventId: 'static', date: '2026-08-10T14:00Z', status: 'post', completed: true, venue: 'X',
    home: { id: homeId, name: 'Home', abbreviation: 'H', logo: '', score: 2, winner: true },
    away: { id: awayId, name: 'Away', abbreviation: 'A', logo: '', score: 0, winner: null },
  }
}

beforeEach(() => {
  localStorage.clear()
  clearScoreCache()
  mockFetch.mockReset()
  setActivePinia(createPinia())
})
afterEach(() => { vi.useRealTimers() })

describe('standings.load 实时算榜', () => {
  it('当月实时 + 历史月静态拼出积分榜', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z')) // currentMonth = 2026-08
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [espnEvent('live')] })
      if (url.includes('matches/2026-09.json')) return ok({ matches: [staticMatch(200, 201)] }) // 历史月（9 月）
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european', forceFresh: true })
    const rows = store.rows['eng.1']!
    expect(rows).toHaveLength(4) // Arsenal/Everton + Home/Away
    const ars = rows.find((r) => r.teamId === 359)!
    expect(ars).toMatchObject({ played: 1, won: 1, points: 3, goalsFor: 3, goalsAgainst: 0 })
    const historical = rows.find((r) => r.teamId === 200)!
    expect(historical).toMatchObject({ points: 3, goalsFor: 2 })
  })

  it('当月实时失败回落静态快照', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return Promise.reject(new Error('espn down'))
      if (url.includes('matches/2026-08.json')) return ok({ matches: [staticMatch(359, 100)] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(store.rows['eng.1']!.find((r) => r.teamId === 359)!.points).toBe(3)
  })

  it('历史月文件缺失不报错，照样出榜', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [espnEvent('live')] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(store.rows['eng.1']).toHaveLength(2)
  })

  it('中超启用相互战绩同分排序，英超不受影响', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    const h2hMatch = (eventId: string, hid: number, hn: string, hs: number, aid: number, an: string, as: number) => ({
      eventId, date: '2026-03-10T11:35Z', status: 'post', completed: true, venue: 'X',
      home: { id: hid, name: hn, abbreviation: hn, logo: '', score: hs, winner: hs > as ? true : hs < as ? false : null },
      away: { id: aid, name: an, abbreviation: an, logo: '', score: as, winner: as > hs ? true : as < hs ? false : null },
    })
    // A、B 同 6 分：总净胜球 A(+7)>B(+4)，相互净胜球 B(+2)>A(-2)
    const cslMatches = [
      h2hMatch('c1', 2, 'B', 3, 1, 'A', 0),
      h2hMatch('c2', 1, 'A', 1, 2, 'B', 0),
      h2hMatch('c3', 1, 'A', 9, 3, 'Y', 0),
      h2hMatch('c4', 2, 'B', 2, 3, 'Y', 0),
    ]
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [] })
      if (url.includes('chn.1/matches/2026-03.json')) return ok({ matches: cslMatches })
      if (url.includes('eng.1/matches/2026-09.json')) return ok({ matches: cslMatches })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('chn.1', '2026', { seasonType: 'calendar', forceFresh: true })
    expect(store.rows['chn.1']!.map((r) => r.teamId)).toEqual([2, 1, 3]) // 相互战绩：B 压 A

    await store.load('eng.1', '2026', { seasonType: 'european', forceFresh: true })
    expect(store.rows['eng.1']!.map((r) => r.teamId)).toEqual([1, 2, 3]) // 欧洲链：总净胜球 A 压 B
  })

  it('withForm=false 时不算形势（form 为空）', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [espnEvent('live')] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european', withForm: false })
    const ars = store.rows['eng.1']!.find((r) => r.teamId === 359)!
    expect(ars.form).toEqual([])
  })

  it('欧冠积分榜只算联赛阶段，淘汰赛不污染', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-29T00:00:00Z'))
    const lp = { ...staticMatch(1, 2), eventId: 'lp', stage: 'league-phase' }
    const ko = { ...staticMatch(3, 4), eventId: 'ko', stage: 'round-of-16' }
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [] })
      if (url.includes('uefa.champions/matches/2026-09.json')) return ok({ matches: [lp, ko] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('uefa.champions', '2026', { seasonType: 'european', forceFresh: true })
    expect(store.rows['uefa.champions']!.map((r) => r.teamId).sort()).toEqual([1, 2])
  })
})

describe('standings.load 赛季聚合（2026-12-14 首页减请求）', () => {
  /** 欧洲制 2026 赛季全部历史月（当月 2026-12 之外的 9 个月） */
  const PAST_MONTHS = ['2026-08', '2026-09', '2026-10', '2026-11', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']
  const emptyByMonth = () => Object.fromEntries(PAST_MONTHS.map((m) => [m, []]))

  it('聚合命中：历史月零静态请求，当月照旧直播', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T00:00:00Z'))
    const urls: string[] = []
    const byMonth = { ...emptyByMonth(), '2026-08': [staticMatch(200, 201)] }
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('site.api.espn.com')) return ok({ events: [espnEvent('live')] })
      if (url.includes('matches/season-2026.json')) return ok({ byMonth })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    // 只发了 聚合 + 直播 两个请求，没有任何逐月静态请求
    expect(urls.filter((u) => /matches\/\d{4}-\d{2}\.json/.test(u))).toHaveLength(0)
    expect(urls.filter((u) => u.includes('site.api.espn.com'))).toHaveLength(1)
    expect(urls.filter((u) => u.includes('season-2026.json'))).toHaveLength(1)
    const rows = store.rows['eng.1']!
    expect(rows.find((r) => r.teamId === 200)!.points).toBe(3) // 聚合里的历史月
    expect(rows.find((r) => r.teamId === 359)!.points).toBe(3) // 直播当月
  })

  it('覆盖缺口月逐个补拉（聚合生成后新月完赛）', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T00:00:00Z'))
    const urls: string[] = []
    // 聚合覆盖除 2026-11 外的全部历史月（如 11 月抓取失败）：只 11 月需补拉
    const byMonth = { ...emptyByMonth(), '2026-08': [staticMatch(200, 201)] }
    delete (byMonth as Record<string, unknown>)['2026-11']
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('site.api.espn.com')) return ok({ events: [] })
      if (url.includes('matches/season-2026.json')) return ok({ byMonth })
      if (url.includes('matches/2026-11.json')) return ok({ matches: [staticMatch(300, 301)] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    const monthly = urls.filter((u) => /matches\/\d{4}-\d{2}\.json/.test(u))
    expect(monthly).toHaveLength(1) // 只补拉缺口月 2026-11，其余历史月零请求
    expect(monthly[0]).toContain('2026-11.json')
    const rows = store.rows['eng.1']!
    expect(rows.find((r) => r.teamId === 200)!.points).toBe(3)
    expect(rows.find((r) => r.teamId === 300)!.points).toBe(3)
  })

  it('聚合 404 → 整体回退逐月路径（行为与旧版一致）', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    const urls: string[] = []
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('site.api.espn.com')) return ok({ events: [espnEvent('live')] })
      if (url.includes('matches/2026-09.json')) return ok({ matches: [staticMatch(200, 201)] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(urls.some((u) => u.includes('season-2026.json'))).toBe(true) // 先试聚合
    expect(urls.filter((u) => /matches\/\d{4}-\d{2}\.json/.test(u)).length).toBeGreaterThan(1) // 回退逐月
    const rows = store.rows['eng.1']!
    expect(rows.find((r) => r.teamId === 200)!.points).toBe(3)
    expect(rows.find((r) => r.teamId === 359)!.points).toBe(3)
  })

  it('聚合形状损坏（无 byMonth）→ 回退逐月', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T00:00:00Z'))
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [] })
      if (url.includes('matches/season-2026.json')) return ok({ matches: [] }) // 错形状
      if (url.includes('matches/2026-09.json')) return ok({ matches: [staticMatch(200, 201)] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(store.rows['eng.1']!.find((r) => r.teamId === 200)!.points).toBe(3)
  })

  it('休赛期（当月不在窗口）：不发直播，聚合历史月照常出榜', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-07-15T00:00:00Z')) // cur=2027-07 不在 2026 赛季窗口
    const urls: string[] = []
    const byMonth = { ...emptyByMonth(), '2026-08': [staticMatch(200, 201)], '2027-05': [staticMatch(300, 301)] }
    // 窗口末月 2027-05 也在 past 里（cur 不在窗口 → 全部月份都是历史月）
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('matches/season-2026.json')) return ok({ byMonth })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(urls.filter((u) => u.includes('site.api.espn.com'))).toHaveLength(0)
    const rows = store.rows['eng.1']!
    expect(rows.find((r) => r.teamId === 200)!.points).toBe(3)
    expect(rows.find((r) => r.teamId === 300)!.points).toBe(3)
  })

  it('聚合命中时当月直播失败仍回落当月静态快照', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T00:00:00Z'))
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return Promise.reject(new Error('espn down'))
      if (url.includes('matches/season-2026.json')) return ok({ byMonth: emptyByMonth() })
      if (url.includes('matches/2026-12.json')) return ok({ matches: [staticMatch(359, 100)] })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('eng.1', '2026', { seasonType: 'european' })
    expect(store.rows['eng.1']!.find((r) => r.teamId === 359)!.points).toBe(3)
  })

  it('欧冠经聚合同样只计联赛阶段，淘汰赛不污染', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T00:00:00Z'))
    const lp = { ...staticMatch(1, 2), eventId: 'lp', stage: 'league-phase' }
    const ko = { ...staticMatch(3, 4), eventId: 'ko', stage: 'round-of-16' }
    const byMonth = { '2026-09': [lp, ko] }
    mockFetch.mockImplementation((input) => {
      const url = String(input)
      if (url.includes('site.api.espn.com')) return ok({ events: [] })
      if (url.includes('uefa.champions/matches/season-2026.json')) return ok({ byMonth })
      return Promise.resolve({ ok: false, status: 404 })
    })
    const store = useStandingsStore()
    await store.load('uefa.champions', '2026', { seasonType: 'european' })
    expect(store.rows['uefa.champions']!.map((r) => r.teamId).sort()).toEqual([1, 2])
  })
})