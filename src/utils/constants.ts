export const LEAGUE_SLUGS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'chn.1', 'uefa.champions'] as const
export type LeagueSlug = (typeof LEAGUE_SLUGS)[number]

export function isLeagueSlug(v: string): v is LeagueSlug {
  return (LEAGUE_SLUGS as readonly string[]).includes(v)
}

/** 首页默认焦点联赛（规格 §四首页） */
export const FOCUS_LEAGUE: LeagueSlug = 'eng.1'

/** xG 功能开关（合规：Understat 无授权已舍弃，链路保留）。置 true 恢复展示，需配合 workflow 恢复 Understat 抓取 */
export const XG_ENABLED = false

/** localStorage 缓存键前缀，版本升级改这里使全站缓存失效 */
export const CACHE_PREFIX = 'matchlab:v1'

export interface ZoneConfig {
  ucl: number
  uel: number
  /** 降级附加赛名次（仅德甲 18 队制有） */
  playoff?: number
  rel: number
}

/** 每联赛各写一份，规则不通用（规格 §四积分榜页） */
export const ZONE_CONFIG: Record<LeagueSlug, ZoneConfig> = {
  'eng.1': { ucl: 4, uel: 1, rel: 3 },
  'esp.1': { ucl: 4, uel: 1, rel: 3 },
  'ita.1': { ucl: 4, uel: 1, rel: 3 },
  'ger.1': { ucl: 4, uel: 1, playoff: 16, rel: 2 },
  'fra.1': { ucl: 4, uel: 1, rel: 2 },
  'chn.1': { ucl: 2, uel: 0, rel: 2 },
  // 欧冠联赛阶段前 8 直接晋级 16 强（瑞士制），无欧联/降级区带
  'uefa.champions': { ucl: 8, uel: 0, rel: 0 },
}

/** 分阶段联赛的积分榜过滤阶段（欧冠只计联赛阶段，淘汰赛只进赛程） */
export const STANDINGS_STAGE: Partial<Record<LeagueSlug, string>> = { 'uefa.champions': 'league-phase' }

/** 联赛强调色（首页卡脊柱/区带用）：深色联赛色提亮保辨识，其余用官方色（2026-12-15 首页重设计） */
export const LEAGUE_ACCENT: Record<LeagueSlug, string> = {
  'eng.1': '#9D4EDD',
  'esp.1': '#EE8707',
  'ita.1': '#008FD7',
  'ger.1': '#D20100',
  'fra.1': '#3B5BDB',
  'chn.1': '#C8102E',
  'uefa.champions': '#2E5BFF',
}

/** 积分榜区带色（2026-12-15 unslop 重设计）：用赛事官方主题色，固定不随联赛变，避免与联赛色撞色。
 *  欧冠蓝 / 欧联橙 / 附加赛（欧协联）青 / 降级红 / 亚冠绿——天然分离。 */
export const ZONE_COLORS = {
  ucl: '#2563EB',     // 欧冠主题蓝
  uel: '#F58220',     // 欧联主题橙
  playoff: '#14B8A6', // 欧协联附加赛青
  rel: '#EF4444',     // 降级红
  acl: '#16A34A',     // 亚冠专属绿（亚足联）
} as const

/** 联赛感知区带色：中超顶部区是亚冠（非欧冠），用专属绿；其余按赛事主题色 */
export function zoneColorFor(league: LeagueSlug, zone: Zone | null): string {
  if (!zone) return ''
  if (league === 'chn.1' && zone === 'ucl') return ZONE_COLORS.acl
  return ZONE_COLORS[zone]
}

export type Zone = 'ucl' | 'uel' | 'playoff' | 'rel'

/** 名次对应的区带，无区带返回 null */
export function zoneOf(rank: number, total: number, league: LeagueSlug): Zone | null {
  const z = ZONE_CONFIG[league]
  if (rank <= z.ucl) return 'ucl'
  if (rank === z.ucl + z.uel) return 'uel'
  if (z.playoff !== undefined && rank === z.playoff) return 'playoff'
  if (rank > total - z.rel) return 'rel'
  return null
}

/** 赛季号 → 月份清单。欧洲制 '2025' → ['2025-08', …, '2026-05']；自然年制 → ['2026-01', …, '2026-12']
 *  欧冠决赛可能落在 6 月（脚本月窗口覆盖至 6 月），传入 league 时补足决赛月（11 个月），其余联赛保持 10 个月 */
export function seasonMonths(season: string, seasonType: 'european' | 'calendar' = 'european', league?: LeagueSlug): string[] {
  const start = Number(season)
  if (seasonType === 'calendar') {
    return Array.from({ length: 12 }, (_, i) => `${start}-${String(i + 1).padStart(2, '0')}`)
  }
  const months: string[] = []
  for (let i = 0; i < 10; i++) {
    const y = i < 5 ? start : start + 1
    const m = i < 5 ? 8 + i : i - 4
    months.push(`${y}-${String(m).padStart(2, '0')}`)
  }
  if (league === 'uefa.champions') months.push(`${start + 1}-06`)
  return months
}

/** 当前 UTC 月份 YYYY-MM（直播/死数据分界用 UTC 口径） */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
}

/** 默认月份：赛季内当月，休赛期落末月（规格规则 3） */
export function defaultMonth(season: string, seasonType: 'european' | 'calendar' = 'european', now: Date = new Date(), league?: LeagueSlug): string {
  const cur = currentMonth(now)
  const months = seasonMonths(season, seasonType, league)
  return months.includes(cur) ? cur : months[months.length - 1]
}
