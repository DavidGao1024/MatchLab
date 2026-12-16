import { defineStore } from 'pinia'
import { fetchJsonCached } from '../composables/useJsonFetch'
import type { LeagueInfo } from '../types/models'
import type { LeaguesFile } from '../types/static'
import { FOCUS_LEAGUE, type LeagueSlug } from '../utils/constants'
import type { Lang } from '../utils/i18n'

const LANG_KEY = 'matchlab:lang'

// loadLeagues 在途去重：App.vue setup 与 HomeView.load 冷启动可能并发各调一次，
// 共享同一 Promise 避免 leagues.json 重复拉（落定后清空，失败可下次重试）。
let leaguesInFlight: Promise<void> | null = null
/** 仅供测试：重置在途 Promise 闸 */
export function __resetLeaguesInFlightForTests() { leaguesInFlight = null }

function savedLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

export const useAppStore = defineStore('app', {
  state: () => ({
    currentLeague: FOCUS_LEAGUE as LeagueSlug,
    lang: savedLang(),
    leagues: [] as LeagueInfo[],
    /** 路由守卫异步验真期间为 true，App 顶部加载条据此显示（2026-12-15 请求等待反馈） */
    routeLoading: false,
  }),
  getters: {
    leagueInfo: (s) => (slug: LeagueSlug): LeagueInfo | undefined => s.leagues.find((l) => l.slug === slug),
  },
  actions: {
    async loadLeagues() {
      if (this.leagues.length) return
      if (!leaguesInFlight) {
        leaguesInFlight = (async () => {
          try {
            const f = await fetchJsonCached<LeaguesFile>('data/leagues.json', 60 * 60 * 1000, 'boot')
            this.leagues = f.leagues
          } finally {
            leaguesInFlight = null // 落定（成功/失败）即清，失败下次可重试
          }
        })()
      }
      return leaguesInFlight
    },
    setLeague(l: LeagueSlug) {
      this.currentLeague = l
    },
    toggleLang() {
      this.lang = this.lang === 'zh' ? 'en' : 'zh'
      try {
        localStorage.setItem(LANG_KEY, this.lang)
      } catch {
        // 隐私模式：语言仅存会话内
      }
    },
  },
})
