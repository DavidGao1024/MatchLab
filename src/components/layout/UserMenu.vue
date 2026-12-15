<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../../stores/auth'
import { useAppStore } from '../../stores/app'

/**
 * 账号头像菜单（首页重设计 2026-12-15）：名字/管理/退出三件收进一个下拉，
 * 页头顶层只留「搜索、收藏、语言、我」四单元。管理员头像描金环。
 * 交互：点按开合（触屏/鼠标通用）+ 点外关 + 路由变化关。
 */
const auth = useAuthStore()
const app = useAppStore()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const loggingOut = ref(false)
const root = ref<HTMLElement | null>(null)

function toggle() {
  open.value = !open.value
}

function onDocPointer(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer))
watch(() => route.fullPath, () => { open.value = false })

async function doLogout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    loggingOut.value = false
    open.value = false
  }
  // 退出后直接落登录页，不停留在原页面（总司令拍板 2026-12-15）
  router.push('/login')
}
</script>

<template>
  <div ref="root" class="relative shrink-0">
    <button
      type="button"
      class="flex items-center gap-2 rounded-full border border-transparent p-0.5 transition-colors hover:bg-white/[0.06] md:pr-2"
      :aria-expanded="open"
      aria-haspopup="menu"
      :aria-label="app.lang === 'zh' ? '账号菜单' : 'Account menu'"
      @click="toggle"
    >
      <span
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-[#1f2937] font-cond text-[13px] text-white"
        :class="auth.isAdmin ? 'border-amber-400/55' : 'border-white/15'"
      >{{ auth.user?.charAt(0).toUpperCase() }}</span>
      <span class="hidden max-w-[72px] truncate text-[11px] text-slate-300 md:inline">{{ auth.user }}</span>
      <svg
        class="hidden text-slate-500 transition-transform md:block"
        :class="open ? 'rotate-180' : ''"
        width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      ><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>

    <div
      v-if="open"
      role="menu"
      class="absolute right-0 top-[calc(100%+8px)] z-50 w-48 rounded-xl border border-white/10 bg-[#11162a] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)]"
    >
      <div class="flex items-center gap-2 px-2.5 pb-1.5 pt-2">
        <span class="truncate text-xs font-medium text-white">{{ auth.user }}</span>
        <span v-if="auth.isAdmin" class="shrink-0 rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-px text-[9px] text-amber-300">
          {{ app.lang === 'zh' ? '管理员' : 'admin' }}
        </span>
      </div>
      <div class="mx-1.5 my-1 h-px bg-white/10"></div>
      <router-link
        v-if="auth.isAdmin"
        to="/admin"
        role="menuitem"
        class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>
        {{ app.lang === 'zh' ? '管理后台' : 'Admin console' }}
      </router-link>
      <button
        type="button"
        role="menuitem"
        :disabled="loggingOut"
        class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-70"
        @click="doLogout"
      >
        <svg v-if="loggingOut" class="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.25"></circle><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>
        <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
        {{ loggingOut ? (app.lang === 'zh' ? '退出中…' : 'Signing out…') : (app.lang === 'zh' ? '退出登录' : 'Sign out') }}
      </button>
    </div>
  </div>
</template>
