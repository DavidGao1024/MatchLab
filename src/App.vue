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
watch(() => auth.user, (u, old) => {
  if (old && !u && route.name !== 'login') {
    router.push('/login')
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
    <!-- 路由加载条：守卫异步验真/慢请求期间的顶部反馈 -->
    <div v-if="showRouteBar" class="route-bar" role="progressbar" :aria-label="app.lang === 'zh' ? '加载中' : 'Loading'"></div>
    <div class="pitch-texture" aria-hidden="true"></div>
    <div class="bg-glow-field" aria-hidden="true">
      <span class="glow-blob glow-green"></span>
      <span class="glow-blob glow-gold"></span>
      <span class="flood flood-l"></span>
      <span class="flood flood-r"></span>
    </div>
    <BackgroundParticles />
    <AppHeader v-if="!isLoginRoute" />
    <main
      class="relative z-10 flex-1 flex flex-col"
      :class="isLoginRoute ? 'w-full' : 'w-full max-w-[1600px] mx-auto px-4'"
    >
      <router-view class="flex flex-col flex-1" />
    </main>
    <AppFooter v-if="!isLoginRoute" />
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
