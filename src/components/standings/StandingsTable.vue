<script setup lang="ts">
import type { StandingRow as StandingRowData } from '../../types/models'
import { ZONE_COLORS, ZONE_CONFIG, zoneColorFor, type LeagueSlug } from '../../utils/constants'
import { useAppStore } from '../../stores/app'
import { t } from '../../utils/i18n'
import StandingRow from './StandingRow.vue'

defineProps<{ rows: StandingRowData[]; league: LeagueSlug; showXg: boolean }>()
const app = useAppStore()

const STAT_COLS = ['col.played', 'col.won', 'col.drawn', 'col.lost', 'col.gf', 'col.ga', 'col.gd', 'col.pts'] as const
const th = 'px-1 py-2 text-center font-cond text-[10px] font-medium uppercase tracking-[0.14em]'
</script>

<template>
  <!-- 语义表格 + 窄视口整体横滑（规格 §四交互 / §七无障碍）；移动端隐藏次要列 + 行展开（移动兼容 §1） -->
  <div class="overflow-x-auto rounded-lg border border-white/10 bg-[#131a2b]">
    <table class="w-full md:min-w-[760px] border-collapse">
      <thead class="bg-[#0e1424] text-slate-500">
        <tr>
          <th scope="col" class="sticky left-0 z-[2] bg-[#0e1424] px-2 py-2 text-left font-cond text-[10px] font-medium uppercase tracking-[0.14em]">
            # / {{ t('col.team', app.lang) }}
          </th>
          <th v-for="c in STAT_COLS" :key="c" scope="col" :class="`${th} ${c === 'col.pts' ? '' : 'hidden md:table-cell'}`">{{ t(c, app.lang) }}</th>
          <th scope="col" :class="th">{{ t('col.form', app.lang) }}</th>
          <template v-if="showXg">
            <th v-for="c in ['xG', 'xGA', 'xPts']" :key="c" scope="col" :class="`${th} normal-case text-emerald-300/70 hidden md:table-cell`">{{ c }}</th>
          </template>
        </tr>
      </thead>
      <tbody>
        <!-- 数据按 rank 直出，不做客户端排序（规格 v1.6） -->
        <StandingRow v-for="row in rows" :key="row.teamId" :row="row" :league="league" :show-xg="showXg" />
      </tbody>
    </table>
  </div>

  <!-- 表尾小图例（规格 §四） -->
  <div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[10px] text-slate-500">
    <template v-if="league === 'uefa.champions'">
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: ZONE_COLORS.ucl }"></i>{{ t('legend.uclTop8', app.lang) }}
      </span>
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm bg-slate-600"></i>{{ t('legend.uclPlayoff', app.lang) }}
      </span>
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm bg-slate-600"></i>{{ t('legend.uclOut', app.lang) }}
      </span>
    </template>
    <template v-else>
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: zoneColorFor(league, 'ucl') }"></i>{{ league === 'chn.1' ? (app.lang === 'zh' ? '亚冠区' : 'ACL') : t('legend.ucl', app.lang) }}
      </span>
      <span v-if="ZONE_CONFIG[league].uel > 0" class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: ZONE_COLORS.uel }"></i>{{ t('legend.uel', app.lang) }}
      </span>
      <span v-if="league === 'ger.1'" class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: ZONE_COLORS.playoff }"></i>{{ t('legend.playoff', app.lang) }}
      </span>
      <span v-if="ZONE_CONFIG[league].rel > 0" class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: ZONE_COLORS.rel }"></i>{{ t('legend.rel', app.lang) }}
      </span>
    </template>
  </div>
</template>
