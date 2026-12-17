import { defineStore } from 'pinia'
import { fetchJsonCached } from '../composables/useJsonFetch'
import { fetchLiveScores } from '../composables/useEspanFetch'
import type { Match } from '../types/models'
import type { MatchesFile, SeasonMatchesFile } from '../types/static'
import { currentMonth, seasonMonths, type LeagueSlug } from '../utils/constants'

const STATIC_TTL = 60 * 60 * 1000
const POLL_MS = 60 * 1000 // 有进行中比赛时每 60s 刷新（规格规则 1）
// 欧洲国内联赛：其球队可能兼踢欧冠，球队赛程并入欧冠（中超 chn.1 无欧冠数据，不并）
const EURO_DOMESTIC: LeagueSlug[] = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1']
// 代际计数：连续切月时丢弃过期请求的后续状态写入（规格 v1.5 过期响应防护的 store 层）
let loadGen = 0
// 团队赛程代际计数：深链二次调用（fallback 赛季→正确赛季）时丢弃过期写入
let teamLoadGen = 0

/** 某月静态快照（不存在/失败 → 空，休赛期当月等） */
async function fetchMonthStatic(league: LeagueSlug, month: string, season: string): Promise<Match[]> {
  try {
    const f = await fetchJsonCached<MatchesFile>(`data/${league}/matches/${month}.json`, STATIC_TTL, season)
    return f.matches
  } catch {
    return []
  }
}
/** 当月直播直连，失败回落同月静态快照 */
async function fetchMonthLive(league: LeagueSlug, month: string, season: string): Promise<Match[]> {
  try {
    return await fetchLiveScores(league, month)
  } catch {
    return fetchMonthStatic(league, month, season)
  }
}
/** 某赛事整赛季比赛：聚合优先（1 请求）+ 缺口月补拉 + 当月直播；聚合缺失整体回退逐月（与积分榜同口径） */
async function fetchCompSeason(league: LeagueSlug, season: string, seasonType: 'european' | 'calendar'): Promise<Match[]> {
  const cur = currentMonth()
  const months = seasonMonths(season, seasonType, league)
  const past = months.filter((m) => m !== cur)
  const hasCur = months.includes(cur)
  let agg: SeasonMatchesFile | null = null
  try {
    const f = await fetchJsonCached<SeasonMatchesFile>(`data/${league}/matches/season-${season}.json`, STATIC_TTL, season)
    agg = f && f.byMonth && typeof f.byMonth === 'object' ? f : null
  } catch {
    agg = null
  }
  const files: Match[][] = []
  if (agg) {
    const byMonth = agg.byMonth
    const missing = past.filter((m) => !(m in byMonth))
    for (const m of past) if (m in byMonth) files.push(byMonth[m])
    files.push(...(await Promise.all(missing.map((m) => fetchMonthStatic(league, m, season)))))
  } else {
    files.push(...(await Promise.all(past.map((m) => fetchMonthStatic(league, m, season)))))
  }
  if (hasCur) files.push(await fetchMonthLive(league, cur, season))
  return files.flat()
}

export const useMatchesStore = defineStore('matches', {
  state: () => ({
    months: {} as Record<string, Match[]>, // key: `${league}/${month}`
    live: false,       // 当前月份数据来自直播通道
    fallback: false,   // 直播断线已退回快照（挂提示用）
    empty: false,      // 当月/该月无联赛比赛（空场/休赛期状态用）
    timer: null as ReturnType<typeof setInterval> | null,
    teamSchedules: {} as Record<string, Match[]>, // key: `${league}/${teamId}`
    // Phase 3：全局比赛详情弹窗
    activeMatch: null as { match: Match; league: LeagueSlug } | null,
  }),
  actions: {
    key(league: LeagueSlug, month: string) {
      return `${league}/${month}`
    },
    hasInProgress(league: LeagueSlug, month: string): boolean {
      return (this.months[this.key(league, month)] ?? []).some((m) => m.status === 'in')
    },
    /**
     * 加载某月赛程。活/死分界 = 自然月（规格规则 1）：
     * 当月 → ESPN 直连（内存态，不落缓存）；断线 → 同月静态快照；快照也缺 → 空场态（规格规则 4）
     */
    async loadMonth(league: LeagueSlug, month: string, season: string) {
      const gen = ++loadGen
      this.stopPolling()
      this.live = false
      this.fallback = false
      this.empty = false
      const k = this.key(league, month)
      if (month === currentMonth()) {
        try {
          const liveMatches = await fetchLiveScores(league, month)
          if (gen !== loadGen) return // 过期请求：状态已被新调用接管，直接退场
          this.months[k] = liveMatches
          this.live = true
          this.empty = liveMatches.length === 0
          if (this.hasInProgress(league, month)) this.startPolling(league, month)
          return
        } catch {
          if (gen !== loadGen) return
          this.fallback = true // 直连失败 → 掉到下面的静态快照
        }
      }
      try {
        const f = await fetchJsonCached<MatchesFile>(`data/${league}/matches/${month}.json`, STATIC_TTL, season)
        if (gen !== loadGen) return
        this.months[k] = f.matches
        this.empty = f.matches.length === 0
      } catch {
        if (gen !== loadGen) return
        this.months[k] = []
        this.empty = true // 文件不存在（如休赛期当月）→ 空场提示 + 引导跳月
      }
    },
    /**
     * 加载某队整赛季赛程：跨赛季月窗口并行拉取，过滤出该队主/客场，按开球时间正序。
     * 欧洲国内联赛队并入欧冠赛程（同赛季年，2026-12-17 总司令：赛程应含欧冠）；每场标注来源赛事 league。
     * 每赛事聚合优先（1 请求）+ 缺口月补拉 + 当月直播（失败回落静态）；单月/单赛事失败不连坐其余。
     * 多赛事按 eventId 去重再排序。内置团队代际防护：并发调用时旧请求不覆盖新请求。
     */
    async loadTeamSchedule(league: LeagueSlug, teamId: number, season: string, seasonType: 'european' | 'calendar' = 'european') {
      const gen = ++teamLoadGen
      const k = `${league}/${teamId}`
      const comps: { league: LeagueSlug; season: string; seasonType: 'european' | 'calendar' }[] = [{ league, season, seasonType }]
      if (EURO_DOMESTIC.includes(league)) comps.push({ league: 'uefa.champions', season, seasonType: 'european' })
      const perComp = await Promise.all(comps.map(async (c) => {
        const ms = await fetchCompSeason(c.league, c.season, c.seasonType)
        return ms
          .filter((m) => m.home.id === teamId || m.away.id === teamId)
          .map((m) => ({ ...m, league: c.league }))
      }))
      if (gen !== teamLoadGen) return // 过期请求：期间有新调用接管，丢弃本次结果
      const seen = new Set<string>()
      this.teamSchedules[k] = perComp
        .flat()
        .filter((m) => {
          if (seen.has(m.eventId)) return false
          seen.add(m.eventId)
          return true
        })
        .sort((a, b) => a.date.localeCompare(b.date))
    },
    /** 手动刷新：直播态才生效（MonthStrip 的刷新按钮用） */
    async refresh(league: LeagueSlug, month: string) {
      if (!this.live) return
      try {
        this.months[this.key(league, month)] = await fetchLiveScores(league, month)
      } catch {
        // 本次失败保留上一份直播数据
      }
    },
    startPolling(league: LeagueSlug, month: string) {
      this.stopPolling()
      const tick = async () => {
        try {
          this.months[this.key(league, month)] = await fetchLiveScores(league, month)
        } catch {
          // 本 tick 静默失败，下个 tick 再试
        }
        // 数据刷新后重新评估续停（规格 v1.3）
        if (!this.hasInProgress(league, month)) this.stopPolling()
      }
      this.timer = setInterval(tick, POLL_MS)
    },
    stopPolling() {
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    },
    // Phase 3：弹窗开关
    openMatch(match: Match, league: LeagueSlug) {
      this.activeMatch = { match, league }
    },
    closeMatch() {
      this.activeMatch = null
    },
  },
})
