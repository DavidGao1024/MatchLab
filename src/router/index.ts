import { createRouter, createWebHashHistory } from 'vue-router'
import { isLeagueSlug } from '../utils/constants'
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
router.beforeEach((to) => {
  const league = to.params.league
  if (typeof league === 'string' && !isLeagueSlug(league)) return '/'
  return true
})

export default router
