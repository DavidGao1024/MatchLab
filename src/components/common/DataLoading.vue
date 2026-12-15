<script setup lang="ts">
import { useAppStore } from '../../stores/app'
import { t } from '../../utils/i18n'

defineProps<{ kind: 'table' | 'cards' | 'spinner' }>()
const app = useAppStore()
</script>

<template>
  <!-- 转圈态：整区等数据齐再亮出（2026-12-15 首页不逐个蹦） -->
  <div v-if="kind === 'spinner'" role="status" class="flex flex-col items-center justify-center gap-3 py-16">
    <svg class="animate-spin text-emerald-400" width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.2"></circle>
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
    </svg>
    <span class="text-xs text-slate-500">{{ t('state.loading', app.lang) }}</span>
  </div>
  <!-- 骨架屏：绝不白屏（规格 §七） -->
  <div v-else-if="kind === 'table'" role="status" class="animate-pulse space-y-2 py-4">
    <div v-for="i in 12" :key="i" class="h-9 rounded bg-white/5"></div>
    <span class="sr-only">{{ t('state.loading', app.lang) }}</span>
  </div>
  <div v-else role="status" class="animate-pulse space-y-3 py-4">
    <div v-for="i in 4" :key="i" class="h-20 rounded-lg bg-white/5"></div>
    <span class="sr-only">{{ t('state.loading', app.lang) }}</span>
  </div>
</template>
