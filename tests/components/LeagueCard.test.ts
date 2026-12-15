// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import LeagueCard from '../../src/components/home/LeagueCard.vue'
import { useAppStore } from '../../src/stores/app'
import { useStandingsStore } from '../../src/stores/standings'
import type { StandingRow } from '../../src/types/models'
import type { LeagueSlug } from '../../src/utils/constants'

function row(rank: number, over: Partial<StandingRow> = {}): StandingRow {
  return {
    rank, teamId: rank, team: `Team${rank}`, played: 15, won: 10, drawn: 3, lost: 2,
    goalsFor: 30, goalsAgainst: 12, goalDiff: 18, points: 33,
    zone: rank <= 4 ? 'ucl' : null, form: [],
    ...over,
  } as StandingRow
}

function seed(league: LeagueSlug, rows: StandingRow[], meta: { season?: string; seasonType?: 'european' | 'calendar'; teams?: number; players?: number } = {}) {
  const app = useAppStore()
  app.leagues = [{
    slug: league, name: league, nameZh: '测试联赛', color: '#3D195B',
    season: meta.season ?? '2026', seasonType: meta.seasonType ?? 'european',
    teams: meta.teams ?? 20, players: meta.players ?? 600,
  }] as never
  const standings = useStandingsStore()
  standings.rows[league] = rows
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div/>' } },
      { path: '/:league/standings', component: { template: '<div/>' } },
    ],
  })
}

async function mountCard(league: LeagueSlug, feature = false) {
  const router = makeRouter()
  router.push('/')
  await router.isReady()
  return mount(LeagueCard, { props: { league, feature }, global: { plugins: [router] } })
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('matchlab:lang', 'zh')
  setActivePinia(createPinia())
})

describe('LeagueCard v2（首页重设计）', () => {
  it('普通卡：前 6 简表 + 联赛色脊柱 + 徽标水印 + 赛季徽章', async () => {
    seed('eng.1', Array.from({ length: 8 }, (_, i) => row(i + 1)))
    const w = await mountCard('eng.1')
    expect(w.findAll('div.border-l-2')).toHaveLength(6)
    expect(w.find('.h-0\\.5').attributes('style')).toContain('rgb(157, 78, 221)') // 英超提亮色 #9D4EDD
    expect(w.find('.opacity-\\[0\\.05\\]').exists()).toBe(true) // 水印
    expect(w.text()).toContain('2026-27')
    expect(w.text()).toContain('20')
    expect(w.text()).not.toContain('焦点联赛')
  })

  it('焦点宽卡：前 8 完整表 + 侧栏（焦点联赛/区带图例/已计场次）', async () => {
    seed('eng.1', Array.from({ length: 8 }, (_, i) => row(i + 1)))
    const w = await mountCard('eng.1', true)
    expect(w.findAll('div.border-l-2')).toHaveLength(8)
    expect(w.text()).toContain('焦点联赛')
    expect(w.text()).toContain('欧冠区（前 4）')
    expect(w.text()).toContain('降级区（后 3）')
    expect(w.text()).toContain('已计 60 场') // 8 队 × 15 场 / 2
    expect(w.text()).toContain('完整积分榜')
  })

  it('中超双循环打满 → 赛季收官徽章 + 自然年赛季号 + 扣分上标', async () => {
    const rows = Array.from({ length: 16 }, (_, i) => row(i + 1, { played: 30, deduction: i === 2 ? 5 : undefined }))
    seed('chn.1', rows, { seasonType: 'calendar', teams: 16 })
    const w = await mountCard('chn.1')
    expect(w.text()).toContain('赛季收官')
    expect(w.text()).toContain('2026')
    expect(w.text()).not.toContain('2026-27')
    expect(w.text()).toContain('-5')
  })

  it('季中未打满 → 无收官徽章', async () => {
    seed('eng.1', Array.from({ length: 20 }, (_, i) => row(i + 1)))
    const w = await mountCard('eng.1')
    expect(w.text()).not.toContain('赛季收官')
  })

  it('欧冠卡：联赛阶段徽章', async () => {
    seed('uefa.champions', Array.from({ length: 8 }, (_, i) => row(i + 1, { played: 6 })), { teams: 36 })
    const w = await mountCard('uefa.champions')
    expect(w.text()).toContain('联赛阶段')
  })
})
