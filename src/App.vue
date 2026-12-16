<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppFooter from './components/layout/AppFooter.vue'
import AppHeader from './components/layout/AppHeader.vue'
import BackgroundParticles from './components/layout/BackgroundParticles.vue'
import MatchModal from './components/matches/MatchModal.vue'
import Toast from './components/common/Toast.vue'
import ConfirmDialog from './components/common/ConfirmDialog.vue'
import { useAppStore } from './stores/app'
import { useMatchesStore } from './stores/matches'
import { useUserDataStore } from './stores/userData'
import { useAuthStore } from './stores/auth'
import { loadPlayerNames, loadPlayerValues, loadTeamValues } from './utils/i18n'
import { isLeagueSlug } from './utils/constants'

const app = useAppStore()
const route = useRoute()
const router = useRouter()
const matches = useMatchesStore()
const userStore = useUserDataStore()
const auth = useAuthStore()

// 登录页自带极简顶栏/底栏，全站页头页脚让位（样式稿 login-wall）
const isLoginRoute = computed(() => route.name === 'login')

// 启动确认期（首次导航未落定：后端探测 + 会话验真 + 云端拉取都在守卫里等齐）：
// 统一加载门面，不露首页壳——未登录访客不该「在首页等一会儿才到登录页」（2026-12-16 总司令反馈）
const booting = ref(true)
router.isReady().then(() => { booting.value = false }).catch(() => { booting.value = false })

// 路由加载条：守卫异步验真期间显示；延迟 120ms 出现，避免瞬时导航闪条（2026-12-15）
const showRouteBar = ref(false)
let barTimer: ReturnType<typeof setTimeout> | null = null
watch(() => app.routeLoading, (loading) => {
  if (barTimer) { clearTimeout(barTimer); barTimer = null }
  if (loading) {
    barTimer = setTimeout(() => { showRouteBar.value = true }, 120)
  } else {
    showRouteBar.value = false
  }
})
onBeforeUnmount(() => { if (barTimer) clearTimeout(barTimer) })

// 会话中途过期（API 401 清登录态）或退出登录 → 弹回登录页（登录墙；登录后一律进首页）
// 反向：无提示访客先进了登录页，后台补验发现有效会话 → 弹回首页（2026-12-16）
watch(() => auth.user, (u, old) => {
  if (old && !u && route.name !== 'login') {
    router.push('/login')
  } else if (!old && u && route.name === 'login') {
    router.push('/')
  }
})

// 启动即拉联赛列表（1.4KB，首页板块与页脚都靠它）
app.loadLeagues().catch(() => {
  /* 失败不阻塞壳渲染，首页会各自挂错误态 */
})

// 异步加载球员中文译名表（130KB，世界杯项目同款源；不阻塞首屏）
loadPlayerNames()
// 异步加载球员/球队身价映射（懂球帝一次性抓取存量；不阻塞首屏）
loadPlayerValues()
loadTeamValues()

// 个人化数据 hydrate（订阅 + 收藏，localStorage 读取 + 多 tab 同步监听）
// 子项目 3：账号初始化（后端探测 + 会话校验 + 云端拉取），异步不阻塞首屏；GH 线路探测失败即纯本地
onMounted(() => {
  userStore.init()
  void auth.init()
})

// 联赛光晕：路由 league 优先，否则用当前焦点联赛；颜色写根节点 CSS 变量
watchEffect(() => {
  const param = route.params.league
  const slug = typeof param === 'string' && isLeagueSlug(param) ? param : app.currentLeague
  const color = app.leagueInfo(slug)?.color ?? '#3D195B'
  document.documentElement.style.setProperty('--league-color', color)
})
</script>

<template>
  <div class="relative min-h-screen flex flex-col">
    <!-- 路由加载条：守卫异步验真/慢请求期间的顶部反馈（启动门面期不叠加，避免双转圈） -->
    <div v-if="showRouteBar && !booting" class="route-bar" role="progressbar" :aria-label="app.lang === 'zh' ? '加载中' : 'Loading'"></div>
    <div class="pitch-texture" aria-hidden="true"></div>
    <div class="bg-glow-field" aria-hidden="true">
      <span class="glow-blob glow-green"></span>
      <span class="glow-blob glow-gold"></span>
      <span class="flood flood-l"></span>
      <span class="flood flood-r"></span>
    </div>
    <BackgroundParticles />
    <!-- 启动确认期：品牌加载门面（探测后端 + 验会话），落定后才露出首页/登录页 -->
    <div v-if="booting" class="relative z-10 flex-1 flex flex-col items-center justify-center gap-4" role="status">
      <div class="font-score text-xl tracking-[0.14em] text-white flex items-center gap-2">
        <span
          class="w-2.5 h-2.5 rounded-full"
          :style="{ background: 'var(--league-color)', boxShadow: '0 0 12px var(--league-color)' }"
        ></span>
        MATCHLAB
      </div>
      <svg class="animate-spin text-emerald-400" width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.2"></circle>
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
      </svg>
      <span class="text-xs text-slate-500">{{ app.lang === 'zh' ? '正在确认登录状态…' : 'Checking session…' }}</span>
    </div>
    <template v-else>
      <AppHeader v-if="!isLoginRoute" />
      <main
        class="relative z-10 flex-1 flex flex-col"
        :class="isLoginRoute ? 'w-full' : 'w-full max-w-[1600px] mx-auto px-4'"
      >
        <router-view class="flex flex-col flex-1" />
      </main>
      <AppFooter v-if="!isLoginRoute" />
    </template>
    <!-- Phase 3：全局比赛详情弹窗 -->
    <MatchModal
      v-if="matches.activeMatch"
      :match="matches.activeMatch.match"
      :league="matches.activeMatch.league"
      @close="matches.closeMatch()"
    />
    <!-- 子项目 1：全局 Toast + ConfirmDialog -->
    <Toast />
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.route-bar {
  position: fixed;
  top: 0; left: 0; right: 0;
  height: 2px;
  z-index: 60;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.route-bar::after {
  content: '';
  position: absolute;
  top: 0; bottom: 0; left: 0;
  width: 40%;
  background: linear-gradient(90deg, transparent, var(--league-color, #34d399), transparent);
  animation: route-slide 1s ease-in-out infinite;
}
@keyframes route-slide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(350%); }
}
</style>
