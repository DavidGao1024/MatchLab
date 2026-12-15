import { defineStore } from 'pinia'
import { fetchJsonCached } from '../composables/useJsonFetch'
import type { LeagueInfo } from '../types/models'
import type { LeaguesFile } from '../types/static'
import { FOCUS_LEAGUE, type LeagueSlug } from '../utils/constants'
import type { Lang } from '../utils/i18n'

const LANG_KEY = 'matchlab:lang'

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
      const f = await fetchJsonCached<LeaguesFile>('data/leagues.json', 60 * 60 * 1000, 'boot')
      this.leagues = f.leagues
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
