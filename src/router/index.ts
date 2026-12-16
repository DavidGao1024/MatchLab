import { createRouter, createWebHashHistory } from 'vue-router'
import { isLeagueSlug } from '../utils/constants'
import { useAuthStore } from '../stores/auth'
import { useAppStore } from '../stores/app'
import HomeView from '../views/HomeView.vue'

// GitHub Pages 无服务端回退，统一 hash mode（图纸 §7 决策）
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    // 裸 /:league → 该联赛积分榜（规格 v1.2）
    { path: '/:league', redirect: (to) => `/${to.params.league}/standings` },
    { path: '/:league/standings', name: 'standings', component: () => import('../views/StandingsView.vue') },
    { path: '/:league/schedule', name: 'schedule', component: () => import('../views/ScheduleView.vue') },
    { path: '/:league/schedule/:month', name: 'schedule-month', component: () => import('../views/ScheduleView.vue') },
    { path: '/:league/players', name: 'players', component: () => import('../views/PlayersView.vue') },
    { path: '/:league/player/:id', name: 'player-detail', component: () => import('../views/PlayerDetailView.vue') },
    { path: '/:league/leaders', name: 'leaders', component: () => import('../views/LeadersView.vue') },
    { path: '/:league/team/:id', name: 'team-detail', component: () => import('../views/TeamDetailView.vue') },
    { path: '/:league/compare', name: 'compare', component: () => import('../views/CompareView.vue') },
    { path: '/favorites', name: 'favorites', component: () => import('../views/FavoritesView.vue') },
    // 子项目 3：登录/注册（静态路径优先级高于 /:league，vue-router 按秩匹配）
    { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
    // 子项目 3 追加：管理后台（概览/用户/邀请码，仅管理员）
    { path: '/admin', name: 'admin', component: () => import('../views/AdminView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  // 路由切换重置滚动：新导航回顶部，后退/前进恢复原位置（否则从滚动过的列表页
  // 进入详情页会保留上一页滚动位置，表现为"进来就在中部"）
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition || { top: 0 }
  },
})

// 联赛参数非法 → 打回首页（规格规则 6）。月份格式校验在 ScheduleView 内做（回落默认月份）
// 登录墙（子项目 3 追加，2026-12-15）：仅后端可用线路（CF）生效；GH 无后端维持公开体验。
// 启动策略（2026-12-16 总司令拍板）：不做启动免登录——init 只探测线路，未登录一律先落登录页，
// 以前登录过由登录页自动填充凭据，用户自己点登录。浏览中放行仍走 5 分钟节流复验（账号可能失效）。
// 探测失败 fail-closed（2026-12-16 总司令：点返回首页不登录也能进 → 堵死）：线路未确认时不放行，
// 只有「明确无后端」（GH 镜像，探测拿到回退响应）才公开。
const REVERIFY_MS = 5 * 60 * 1000
router.beforeEach(async (to) => {
  useAppStore().routeLoading = true
  const league = to.params.league
  if (typeof league === 'string' && !isLeagueSlug(league)) return '/'
  const auth = useAuthStore()
  await auth.init()
  if (to.name === 'login') {
    // SPA 内已登录又访问登录页 → 回首页；未登录直接出表单（自动填充凭据），不等网络
    if (auth.user) return '/'
    return true
  }
  if (auth.backendAvailable && auth.user) {
    if (Date.now() - auth.lastVerifiedAt > REVERIFY_MS && !(await auth.checkSession())) {
      return '/login'
    }
    return true
  }
  if (auth.user) return true
  // 未登录：后端可用 或 线路未确认（探测失败）→ 一律拦到登录页；仅明确无后端（GH）才公开
  if (auth.backendAvailable || auth.probeFailed) return '/login'
  return true
})

// 路由落定（含重定向后的最终导航）→ 收加载条
router.afterEach(() => {
  useAppStore().routeLoading = false
})
router.onError(() => {
  useAppStore().routeLoading = false
})

export default router
