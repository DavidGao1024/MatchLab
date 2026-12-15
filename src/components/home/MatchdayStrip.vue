<script setup lang="ts">
import { computed } from 'vue'
import type { LeagueSlug } from '../../utils/constants'
import type { StripPick } from '../../utils/matches'
import { useAppStore } from '../../stores/app'
import { useTimezone } from '../../composables/useTimezone'
import MatchCard from '../matches/MatchCard.vue'

// 战报带 v3（首页重设计 2026-12-15）：日期立牌（完赛日/日期/星期）+ 横排比分卡
const props = defineProps<{ day: string; picks: StripPick[] }>()
const app = useAppStore()
const tz = useTimezone()

const leagueLabel = (slug: LeagueSlug) => {
  const info = app.leagueInfo(slug)
  return (app.lang === 'zh' ? info?.nameZh : info?.name) ?? slug
}

// dayLabel 形如「9月7日 · 周六」/「Sep 7 · Sat」，拆日期与星期两段
const parts = computed(() => tz.dayLabel(props.day).split(' · '))
</script>

<template>
  <section class="flex flex-col gap-3 sm:flex-row sm:items-stretch">
    <!-- 日期立牌：完赛日语义（昨日优先回看 7 天，日期不一定是昨天） -->
    <div class="flex shrink-0 flex-row items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#11162a]/80 px-4 py-2 sm:flex-col sm:gap-1 sm:px-5 sm:py-3">
      <span class="font-mono-d text-[9px] tracking-[0.2em] text-slate-600">{{ app.lang === 'zh' ? '完赛日' : 'MATCH DAY' }}</span>
      <span class="whitespace-nowrap font-cond text-[17px] font-medium text-white">{{ parts[0] }}</span>
      <span class="text-[10px] text-slate-400">{{ parts[1] }}</span>
    </div>
    <!-- 横排比分卡：移动横滑，sm 两列，xl 四列 -->
    <div class="flex flex-1 gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-4">
      <MatchCard
        v-for="p in picks"
        :key="p.match.eventId"
        :match="p.match"
        :league="p.league"
        :featured="p.featured"
        :league-tag="leagueLabel(p.league)"
        scoreboard
        class="rise-in min-w-[230px] sm:min-w-0"
      />
    </div>
  </section>
</template>
