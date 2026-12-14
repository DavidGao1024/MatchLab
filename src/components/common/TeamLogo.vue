<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Team } from '../../types/models'
import { teamName } from '../../utils/i18n'
import { luminance } from '../../utils/teamColor'
import { smallLogoPath } from '../../utils/logoSrc'
import { useAppStore } from '../../stores/app'

const props = withDefaults(defineProps<{ team?: Team; size?: number }>(), { size: 20 })
const app = useAppStore()

// 回退链 stage：小图暗色 → 原图暗色 → 小图亮色 → 原图亮色 → 兜底圆牌。
// 小图（128px，平均 5.4KB）优先，跨境慢线路下整页队徽从 ~1.2MB 降到 ~110KB；
// 变体缺失（将来新增队徽未跑 make-small-logos.py）或加载失败时逐级回退，最终落原图行为。
const stage = ref(0)
watch(() => props.team, () => { stage.value = 0 })

const BASE = import.meta.env.BASE_URL

function resolveLogo(url: string): string {
  if (!url) return ''
  return url.startsWith('http') ? url : BASE + url
}

const candidates = computed<string[]>(() => {
  const t = props.team
  if (!t) return []
  const dark = t.logoDark || ''
  const normal = t.logo || ''
  const variants = dark && normal && dark !== normal ? [dark, normal] : [dark || normal].filter(Boolean)
  const out: string[] = []
  for (const v of variants) {
    const sm = smallLogoPath(v)
    if (sm) out.push(resolveLogo(sm))
    out.push(resolveLogo(v))
  }
  return out
})

const src = computed(() => candidates.value[stage.value] ?? '')

// 白主色队（明度 > 0.85）兜底圆牌用深字，避免白底白字融进白旗面
const isLight = computed(() => {
  const c = props.team?.color
  return c ? luminance(c) > 0.85 : false
})

function onError() {
  // 逐级下探；越过末尾后 src 为空串 → 渲染兜底圆牌
  stage.value++
}
</script>

<template>
  <img
    v-if="team && src"
    :src="src"
    :alt="team.name"
    loading="lazy"
    :width="size"
    :height="size"
    class="object-contain shrink-0"
    @error="onError"
  />
  <!-- 全部版本加载失败 → 主色圆牌 + 首字母（规格 §七） -->
  <span
    v-else-if="team"
    class="inline-flex items-center justify-center rounded-full font-cond shrink-0"
    :class="isLight ? 'text-slate-900' : 'text-white'"
    :style="{ width: `${size}px`, height: `${size}px`, background: team.color, fontSize: `${Math.round(size * 0.55)}px` }"
    :aria-label="teamName(team.name, app.lang)"
  >{{ teamName(team.name, app.lang).charAt(0) }}</span>
</template>
