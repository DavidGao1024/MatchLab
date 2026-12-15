<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { fetchLiveScores } from '../../composables/useEspanFetch'
import { useStandingsStore } from '../../stores/standings'
import { useTeamsStore } from '../../stores/teams'
import { useAppStore } from '../../stores/app'
import { teamName, t, venueName } from '../../utils/i18n'
import { flagTheme } from '../../utils/teamColor'
import TeamLogo from '../common/TeamLogo.vue'
import LeagueLogo from '../common/LeagueLogo.vue'
import type { Subscription } from '../../types/user-data'
import type { Match, StandingRow, Team } from '../../types/models'

const props = defineProps<{ subscription: Subscription }>()
const router = useRouter()
const standings = useStandingsStore()
const teams = useTeamsStore()
const app = useAppStore()

const todayMatch = ref<Match | null>(null)
const nextMatch = ref<Match | null>(null)
const loading = ref(true)
const error = ref('')

const zh = computed(() => app.lang === 'zh')
const team = computed<Team | undefined>(() => teams.teamById(props.subscription.league, props.subscription.teamId))
// 球队数据未加载时的兜底身（队徽圆牌与旗色用联赛色顶着）
const flagTeam = computed<Team>(() => team.value ?? {
  id: props.subscription.teamId,
  name: props.subscription.teamName,
  shortDisplayName: props.subscription.teamName,
  abbreviation: '',
  color: app.leagueInfo(props.subscription.league)?.color || '#3D195B',
  alternateColor: '',
  logo: '',
  logoDark: '',
})
// 真彩旗面主题（v5 整卡全铺 2026-12-15：平光材料 + 淡针纹 + 发丝边框，与首页内容区同语言）
const theme = computed(() => flagTheme(flagTeam.value.color, flagTeam.value.alternateColor))
const themeVars = computed(() => ({
  '--flag-main': flagTeam.value.color,
  '--flag-stripe': theme.value.stripe,
  '--flag-border': theme.value.border,
  '--flag-text': theme.value.darkText ? '#0f172a' : '#ffffff',
}))
const standing = computed<StandingRow | undefined>(() => {
  const rows = standings.rows[props.subscription.league] ?? []
  return rows.find((r) => r.teamId === props.subscription.teamId)
})
const leagueLabel = computed(() => {
  const info = app.leagueInfo(props.subscription.league)
  const zhName = info?.nameZh
  const en = info?.name ?? props.subscription.league.toUpperCase()
  return app.lang === 'zh' && zhName ? `${zhName} · ${en}` : en
})

const live = computed<Match | null>(() =>
  todayMatch.value && todayMatch.value.status === 'in' ? todayMatch.value : null)
const heroMatch = computed<Match | null>(() => live.value ?? todayMatch.value ?? nextMatch.value)
const finalRankText = computed(() => standing.value
  ? t('card.finalRank', app.lang).replace('{n}', String(standing.value.rank))
  : '')

// 对手侧（队徽 + 名 + 主客场标）：档案优先，缺档用比赛自带 logo 兜底
const opponent = computed(() => {
  const m = heroMatch.value
  if (!m) return null
  const isHome = m.home.id === props.subscription.teamId
  const side = isHome ? m.away : m.home
  const t2 = teams.teamById(props.subscription.league, side.id) ?? {
    id: side.id, name: side.name, shortDisplayName: side.name, abbreviation: side.abbreviation,
    color: '#1f2937', alternateColor: '', logo: side.logo, logoDark: '',
  }
  return { side, isHome, team: t2 }
})

function isToday(dateStr: string): boolean {
  const d = new Date(dateStr)
  const now = new Date()
  return d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
}

// 只需今日赛 + 下场：从当月起逐月向后扫、找到下场即停（设计稿 §五）
async function load() {
  loading.value = true
  error.value = ''
  // 自载本队所属联赛的球队包：首页只预载焦点联赛，订阅队可能来自任何联赛。
  // 只为旗色与队徽，失败静默退回联赛色兜底；包到达后旗面自动换色。
  // forceFresh：队色是"低频但会被纠偏"的数据，进卡即绕过 24h 缓存取最新
  // （2026-08-13 天津颜色纠偏滞留事故；5 分钟节流由 fetchJsonCached 兜住）
  teams.ensure(props.subscription.league, { forceFresh: true }).catch(() => {})
  try {
    const now = new Date()
    let today: Match | null = null
    let next: Match | null = null
    for (let i = 0; i <= 10 && !next; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const matches = await fetchLiveScores(props.subscription.league, month)
      const mine = matches.filter((m) =>
        m.home.id === props.subscription.teamId || m.away.id === props.subscription.teamId)
      if (i === 0) {
        today = mine.find((m) => isToday(m.date) && !m.completed) ?? null
      }
      const future = mine
        .filter((m) => new Date(m.date).getTime() > now.getTime())
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      if (future.length) next = future[0]
    }
    todayMatch.value = today
    nextMatch.value = next
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.subscription.teamId, load)

function goTeam() {
  router.push(`/${props.subscription.league}/team/${props.subscription.teamId}`)
}

function displayName(name: string): string {
  return teamName(name, app.lang)
}

function formatDateLong(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const wdZh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const wdEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const wd = app.lang === 'zh' ? wdZh[d.getDay()] : wdEn[d.getDay()]
  return `${d.getMonth() + 1}/${d.getDate()} · ${wd} ${hh}:${mm}`
}
</script>

<template>
  <article class="banner-card" :style="themeVars">
    <div v-if="loading" class="state-pad state-loading">
      <svg class="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.25"></circle><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>
      <span>{{ t('card.loading', app.lang) }}</span>
    </div>
    <div v-else-if="error" class="state-pad state-err">{{ error }}</div>
    <div v-else class="card-inner">
      <!-- 左：队色旗面（身份段，点击进球队详情） -->
      <div
        class="flag"
        role="button"
        tabindex="0"
        :aria-label="displayName(subscription.teamName)"
        @click="goTeam"
        @keydown.enter="goTeam"
        @keydown.space.prevent="goTeam"
      >
        <div class="stripes" aria-hidden="true"></div>
        <TeamLogo :team="flagTeam" :size="48" />
        <div class="flag-id">
          <h3 class="flag-name">{{ displayName(subscription.teamName) }}</h3>
          <div class="flag-sub">
            <LeagueLogo :league="subscription.league" :size="12" />
            <span>{{ leagueLabel }}</span>
          </div>
        </div>
      </div>

      <!-- 右：深底数据区（与联赛卡同风格 #131a2b） -->
      <div class="data">
        <!-- 战绩六格：排名 / 积分 / 胜 / 平 / 负 / 场次 -->
        <div class="record">
          <div class="stat-cell"><div class="stat-label">{{ zh ? '排名' : 'Rank' }}</div><div class="stat-val">{{ standing ? standing.rank : '–' }}</div></div>
          <div class="stat-cell"><div class="stat-label">{{ t('col.pts', app.lang) }}</div><div class="stat-val val-pts">{{ standing ? standing.points : '–' }}</div></div>
          <div class="stat-cell"><div class="stat-label">{{ t('col.won', app.lang) }}</div><div class="stat-val val-w">{{ standing ? standing.won : '–' }}</div></div>
          <div class="stat-cell"><div class="stat-label">{{ t('col.drawn', app.lang) }}</div><div class="stat-val val-d">{{ standing ? standing.drawn : '–' }}</div></div>
          <div class="stat-cell"><div class="stat-label">{{ t('col.lost', app.lang) }}</div><div class="stat-val val-l">{{ standing ? standing.lost : '–' }}</div></div>
          <div class="stat-cell"><div class="stat-label">{{ zh ? '场次' : 'P' }}</div><div class="stat-val">{{ standing ? standing.played : '–' }}</div></div>
        </div>

        <div class="data-bottom">
          <!-- 进失球 + 净胜 -->
          <div class="gd">
            <div class="stat-label">{{ zh ? '进 / 失' : 'GF / GA' }}</div>
            <div class="gd-val">{{ standing ? `${standing.goalsFor} / ${standing.goalsAgainst}` : '–' }}</div>
            <div v-if="standing" class="gd-diff">{{ zh ? '净胜' : 'GD' }} {{ standing.goalDiff >= 0 ? '+' : '' }}{{ standing.goalDiff }}</div>
          </div>

          <!-- 比赛段：直播 / 今日 / 下一场 / 赛季收官 -->
          <div class="matchseg">
            <template v-if="live">
              <div class="m-label"><span class="live-dot"></span>{{ t('card.live', app.lang) }} · {{ live.clock ?? '—' }}</div>
              <div class="score-line">
                <span class="score-side">{{ displayName(live.home.name) }}</span>
                <span class="score-num">{{ live.home.score ?? 0 }} - {{ live.away.score ?? 0 }}</span>
                <span class="score-side">{{ displayName(live.away.name) }}</span>
              </div>
              <div class="m-venue">{{ venueName(live.venue || '', app.lang) || '—' }}</div>
            </template>
            <template v-else-if="heroMatch && opponent">
              <div class="m-label">{{ todayMatch ? t('card.today', app.lang) : t('card.next', app.lang) }} · {{ formatDateLong(heroMatch.date) }}</div>
              <div class="m-opp">
                <TeamLogo :team="opponent.team" :size="20" />
                <span class="m-opp-name">{{ displayName(opponent.side.name) }}</span>
                <span class="m-ha">{{ opponent.isHome ? (zh ? '主场' : 'Home') : (zh ? '客场' : 'Away') }}</span>
              </div>
              <div class="m-venue">{{ venueName(heroMatch.venue || '', app.lang) || '—' }}</div>
            </template>
            <template v-else>
              <div class="se-line">{{ t('card.seOver', app.lang) }}<template v-if="finalRankText"> · {{ finalRankText }}</template></div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* v6（2026-12-15 总司令拍板）：左旗右数——左队色旗面立身份，右深底数据区与联赛卡同风格。
   平光材料：无玻璃拟态/无重阴影，发丝边框 + 淡针纹 */
.banner-card {
  container-type: inline-size;
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131a2b;
}
.state-pad { padding: 16px; font-size: 14px; color: #64748b; }
.state-loading { display: flex; align-items: center; gap: 8px; }
.state-err { color: #f87171; }

.card-inner { display: flex; flex-direction: column; }

/* ===== 左：旗面 ===== */
.flag {
  position: relative;
  display: flex; align-items: center; gap: 10px;
  padding: 14px 16px;
  background: var(--flag-main);
  color: var(--flag-text);
  cursor: pointer;
  overflow: hidden;
}
.stripes {
  position: absolute; inset: 0;
  background: repeating-linear-gradient(90deg, transparent 0 19px, var(--flag-stripe) 19px 22px);
  opacity: 0.28;
  pointer-events: none;
}
.flag > * { position: relative; }
.flag-id { min-width: 0; }
.flag-name {
  font-family: var(--font-cond, sans-serif);
  font-size: 17px; font-weight: 600; letter-spacing: 0.03em;
  margin: 0; overflow-wrap: anywhere;
}
.flag-sub { display: flex; align-items: center; gap: 4px; font-size: 10px; opacity: 0.8; margin-top: 2px; }

/* ===== 右：深底数据区 ===== */
.data { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; background: #131a2b; }
.record { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
.stat-cell { text-align: center; background: rgba(255, 255, 255, 0.04); border-radius: 8px; padding: 6px 4px; }
.stat-label { font-family: var(--font-mono-d, monospace); font-size: 9px; letter-spacing: 0.08em; color: #64748b; }
.stat-val { font-family: var(--font-score, sans-serif); font-size: 17px; line-height: 1.15; color: #fff; margin-top: 1px; }
.val-w { color: #34d399; }
.val-d { color: #cbd5e1; }
.val-l { color: #f87171; }
.val-pts { color: #fff; }

.data-bottom { display: flex; gap: 12px; align-items: center; border-top: 1px solid rgba(255, 255, 255, 0.1); padding-top: 10px; }
/* 进失球：独立格提亮加大（2026-12-15 总司令反馈：不够明显） */
.gd { text-align: center; background: rgba(255, 255, 255, 0.04); border-radius: 8px; padding: 8px 14px; }
.gd .stat-label { color: #94a3b8; }
.gd-val { font-family: var(--font-score, sans-serif); font-size: 24px; line-height: 1.15; color: #fff; }
.gd-diff { font-family: var(--font-mono-d, monospace); font-size: 10px; color: #94a3b8; margin-top: 2px; }

/* 比赛段：内容相对区块水平+垂直居中（赛季收官/下一场同等待遇，2026-12-15 反馈） */
.matchseg { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
.m-label {
  font-family: var(--font-mono-d, monospace);
  font-size: 9px; letter-spacing: 0.18em; text-transform: uppercase;
  color: #94a3b8; display: flex; align-items: center; justify-content: center; gap: 6px;
}
.live-dot {
  display: inline-block; width: 6px; height: 6px; border-radius: 50%;
  background: #ef4444; box-shadow: 0 0 8px #ef4444;
  animation: pulse 1.2s ease-in-out infinite;
}
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
.score-line { display: flex; align-items: baseline; justify-content: center; gap: 8px; margin-top: 4px; flex-wrap: wrap; }
.score-side { font-family: var(--font-cond, sans-serif); font-size: 13px; font-weight: 600; color: #fff; }
.score-num { font-family: var(--font-score, sans-serif); font-size: 24px; color: #fff; }
.m-opp { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 4px; font-size: 12px; font-weight: 500; color: #e2e8f0; }
.m-opp-name { overflow-wrap: anywhere; }
.m-ha { font-size: 9px; padding: 1px 6px; border-radius: 4px; background: rgba(255, 255, 255, 0.06); color: #94a3b8; }
.m-venue { font-family: var(--font-mono-d, monospace); font-size: 9px; color: #64748b; margin-top: 3px; }
.se-line { font-family: var(--font-cond, sans-serif); font-size: 14px; color: #cbd5e1; }

/* 宽形态（卡宽 ≥600px）：左旗右数，旗面纵向居中 */
@container (min-width: 600px) {
  .card-inner { flex-direction: row; align-items: stretch; }
  .flag {
    width: 34%; min-width: 180px; max-width: 280px;
    flex-direction: column; justify-content: center; text-align: center;
    padding: 18px 16px;
    border-right: 1px solid var(--flag-border);
  }
  .flag-id { width: 100%; }
  .flag-sub { justify-content: center; }
  .data { flex: 1; justify-content: center; padding: 14px 16px; }
}
/* 窄形态：数据底排纵堆 */
@container (max-width: 599px) {
  .data-bottom { flex-direction: column; align-items: stretch; gap: 8px; }
  .gd { display: flex; align-items: baseline; justify-content: center; gap: 8px; padding: 8px 14px; }
  .gd-diff { margin-top: 0; }
}
</style>
