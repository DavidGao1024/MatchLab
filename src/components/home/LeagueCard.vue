<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../../stores/app'
import { useStandingsStore } from '../../stores/standings'
import { t } from '../../utils/i18n'
import { LEAGUE_ACCENT, ZONE_CONFIG, type LeagueSlug } from '../../utils/constants'
import MiniStandings from './MiniStandings.vue'
import LeagueLogo from '../common/LeagueLogo.vue'

// 联赛卡 v2（首页重设计 2026-12-15）：联赛色脊柱 + 徽标水印 + 赛季徽章；
// feature 变体 = 焦点联赛宽卡（完整胜平负表 + 侧栏图例），普通卡前 6 简表
const props = withDefaults(defineProps<{ league: LeagueSlug; feature?: boolean }>(), { feature: false })
const app = useAppStore()
const store = useStandingsStore()
const router = useRouter()

const zh = computed(() => app.lang === 'zh')
const info = computed(() => app.leagueInfo(props.league))
const rows = computed(() => store.rows[props.league] ?? [])
const name = computed(() => (zh.value ? info.value?.nameZh : info.value?.name) ?? props.league)
const accent = LEAGUE_ACCENT[props.league]
const zone = ZONE_CONFIG[props.league]
const isUcl = props.league === 'uefa.champions'

const seasonLabel = computed(() => {
  const s = info.value?.season ?? ''
  if (info.value?.seasonType === 'calendar') return s
  return `${s}-${String((Number(s) + 1) % 100).padStart(2, '0')}`
})

// 赛季收官判定：全员场次打满双循环（中超 30 轮制适用；欧洲联赛季中不会触发）
const seasonDone = computed(() => {
  if (!rows.value.length) return false
  const max = Math.max(...rows.value.map((r) => r.played))
  return max >= (rows.value.length - 1) * 2 && rows.value.every((r) => r.played === max)
})

// 已计场次 = 总出场 / 2（双循环每场计两队）
const matchesCounted = computed(() => Math.round(rows.value.reduce((s, r) => s + r.played, 0) / 2))

function enter() {
  router.push(`/${props.league}/standings`)
}
</script>

<template>
  <article
    role="link"
    tabindex="0"
    class="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-white/10 bg-[#131a2b] transition-colors hover:border-white/25"
    @click="enter"
    @keydown.enter="enter"
  >
    <!-- 联赛色脊柱 -->
    <div class="h-0.5 w-full shrink-0" :style="{ background: accent }"></div>
    <!-- 徽标水印 -->
    <div class="pointer-events-none absolute -right-4 top-9 opacity-[0.05]" aria-hidden="true">
      <LeagueLogo :league="league" :size="110" />
    </div>

    <div class="relative flex flex-1 flex-col p-4">
      <div class="mb-2.5 flex items-center gap-2">
        <LeagueLogo :league="league" :size="22" />
        <h3 class="font-cond text-lg font-medium text-white">{{ name }}</h3>
        <span v-if="seasonDone" class="rounded border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-px text-[8px] text-emerald-300">
          {{ zh ? '赛季收官' : 'Season done' }}
        </span>
        <span class="ml-auto rounded border border-white/10 px-1.5 py-px font-mono-d text-[9px] text-slate-600">
          {{ isUcl ? (zh ? '联赛阶段' : 'League phase') : seasonLabel }}
        </span>
      </div>

      <!-- 焦点宽卡：完整表 + 侧栏 -->
      <div v-if="feature" class="flex flex-1 gap-4">
        <MiniStandings :rows="rows" :league="league" :limit="8" :header="true" :accent="accent" class="min-w-0 flex-1" />
        <div class="hidden w-[150px] shrink-0 flex-col items-center gap-2 border-l border-white/10 pl-4 md:flex">
          <span class="text-[9px] tracking-[0.24em] text-amber-300">{{ zh ? '焦点联赛' : 'FOCUS' }}</span>
          <LeagueLogo :league="league" :size="88" />
          <div class="text-center font-mono-d text-[9px] leading-relaxed text-slate-600">
            {{ info?.teams }} {{ t('home.teamsUnit', app.lang) }} · {{ info?.players }} {{ t('home.playersUnit', app.lang) }}<br />
            {{ zh ? `已计 ${matchesCounted} 场` : `${matchesCounted} matches counted` }}
          </div>
          <div class="mt-auto flex w-full flex-col gap-1">
            <span class="flex items-center gap-1.5 text-[9px] text-slate-500">
              <span class="h-[3px] w-2.5 rounded" :style="{ background: accent }"></span>
              {{ zh ? `欧冠区（前 ${zone.ucl}）` : `UCL (top ${zone.ucl})` }}
            </span>
            <span v-if="zone.rel" class="flex items-center gap-1.5 text-[9px] text-slate-500">
              <span class="h-[3px] w-2.5 rounded bg-red-400"></span>
              {{ zh ? `降级区（后 ${zone.rel}）` : `Relegation (bottom ${zone.rel})` }}
            </span>
          </div>
        </div>
      </div>
      <!-- 普通卡：前 6 简表 -->
      <MiniStandings v-else :rows="rows" :league="league" :limit="6" :accent="accent" class="flex-1" />

      <div class="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2 font-mono-d text-[9px] text-slate-600">
        <span class="truncate">
          <template v-if="feature">{{ zh ? '完整积分榜 · 赛程 · 球员' : 'Full table · Fixtures · Players' }}</template>
          <template v-else>{{ info?.teams }} {{ t('home.teamsUnit', app.lang) }} · {{ info?.players }} {{ t('home.playersUnit', app.lang) }}</template>
        </span>
        <span class="shrink-0 text-slate-500 transition-all group-hover:translate-x-1 group-hover:text-white">→</span>
      </div>
    </div>
  </article>
</template>
