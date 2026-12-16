import { defineStore } from 'pinia'
import { useAppStore } from './app'
import { useUserDataStore } from './userData'
import { USER_DATA_VERSION } from '../types/user-data'

/**
 * 子项目 3「用户账号 + 云端个人数据」前端中枢。
 * 后端 = CF Pages Functions（/api/*）；GH Pages 线路探测失败 → 登录 UI 全隐藏，体验与纯本地版一致。
 * 数据策略（2026-12-15 总司令拍板）：账号拥有数据——登录拉云端权威覆盖本地；
 * 登录态改动防抖推云端；退出登录/会话失效清空本机个人数据，账号之间互不串。
 */

const BASE = import.meta.env.BASE_URL
const BACKEND_KEY = 'matchlab:backend-available'
// 会话提示（仅路由用，非个人数据）：记住「上次是登录态」，让老访客启动先验真不闪登录页；
// 无提示的访客直接进登录页，后台补验（2026-12-16 总司令：一上来就进登录页）。退出/失效即清。
const HINT_KEY = 'matchlab:session-hint'
const PUSH_DEBOUNCE_MS = 1000
const SESSION_COOKIE = 'ml_session'

function readHint(): boolean {
  try { return localStorage.getItem(HINT_KEY) === '1' } catch { return false }
}
function writeHint() {
  try { localStorage.setItem(HINT_KEY, '1') } catch { /* 隐私模式 */ }
}
function clearHint() {
  try { localStorage.removeItem(HINT_KEY) } catch { /* 隐私模式 */ }
}

interface AuthState {
  backendAvailable: boolean
  probed: boolean
  user: string | null
  isAdmin: boolean
  busy: boolean
  error: string | null
  pushing: boolean
  /** 上次服务端验会话成功的时间戳（路由复验节流用） */
  lastVerifiedAt: number
  /** 本机会话提示：上次确认过登录态（路由启动决定是否先验真，非账号数据） */
  sessionHint: boolean
}

let pushTimer: ReturnType<typeof setTimeout> | null = null
// init 并发闸：路由守卫与 App 启动可能同时调 init，共享同一 Promise；测试用重置器清闸
let initPromise: Promise<void> | null = null
export function __resetAuthInitForTests() { initPromise = null }

/** 带超时的 fetch（探测/验会话用：网络挂起不能把路由守卫吊死） */
async function fetchTimeout(url: string, ms = 8000, init?: RequestInit): Promise<Response> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: ctl.signal })
  } finally {
    clearTimeout(timer)
  }
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    backendAvailable: false,
    probed: false,
    user: null,
    isAdmin: false,
    busy: false,
    error: null,
    pushing: false,
    lastVerifiedAt: 0,
    sessionHint: readHint(),
  }),
  actions: {
    /** 启动初始化（幂等 + 并发闸）：探测后端 → 已登录则认会话 + 拉云端数据。路由守卫 await 它 */
    async init() {
      if (this.probed) return
      if (!initPromise) {
        initPromise = this.doInit().catch(() => { /* 探测失败按不可用，已在内部兜底 */ })
      }
      return initPromise
    },

    async doInit() {
      this.sessionHint = readHint()
      let cached: string | null = null
      try {
        // 线路缓存改 localStorage（跨标签页/重开浏览器都认得，新标签页也不再干等探测）；
        // 兼容读旧 sessionStorage 存量
        cached = localStorage.getItem(BACKEND_KEY) ?? sessionStorage.getItem(BACKEND_KEY)
      } catch { /* 隐私模式 */ }
      if (cached === '1' || cached === '0') {
        this.backendAvailable = cached === '1'
        this.probed = true
        if (!this.backendAvailable) return
        if (this.sessionHint) {
          // 老访客（上次登录态）：先验真再放行，有效直达首页、失效落登录页，不闪登录表单
          await this.verifySessionOnBoot()
        } else {
          // 无会话提示：不等网络，立即放行进登录页；后台补验，真有会话再弹回首页
          void this.backgroundVerify()
        }
        return
      }
      // 首次启动：探测后端 + 验会话「并行」发出，省一个跨境往返（2026-12-16 首屏提速）。
      // 之前串行 health→me，未登录访客要在首页壳干等两段网络；并行后只等较慢的一段。
      const healthP = fetchTimeout(`${BASE}api/health`, 8000, { cache: 'no-store' })
        .then(async (res) => res.ok && ((await res.json()) as { ok?: boolean }).ok === true)
        .catch(() => false) // GH Pages 无 Functions：落 SPA 回退返回 HTML → json() 抛错 → 判不可用
      const meP = this.fetchMe()
      const [ok, me] = await Promise.all([healthP, meP])
      this.backendAvailable = ok
      try { localStorage.setItem(BACKEND_KEY, ok ? '1' : '0') } catch { /* 隐私模式 */ }
      this.probed = true
      if (!ok) return // 后端不可用：me 结果作废（GH 线路维持公开体验）
      if (me) await this.applyMe(me)
    },

    /** 后台补验（无会话提示的访客已先进登录页）：真有有效会话 → 认会话，App 监听弹回首页 */
    async backgroundVerify() {
      const me = await this.fetchMe()
      if (!me) return // 401/网络失败：保持未登录，留在登录页
      if (this.user) return // 补验期间用户已手动登录，勿覆盖
      await this.applyMe(me)
    },

    /** 拉一次会话（me）：成功返回载荷，401/网络失败返回 null（按未登录处理） */
    async fetchMe(): Promise<{ username: string; isAdmin?: boolean } | null> {
      try {
        const res = await fetchTimeout(`${BASE}api/auth/me`)
        if (!res.ok) return null
        return (await res.json()) as { username: string; isAdmin?: boolean }
      } catch {
        return null
      }
    },

    /** 认会话 + 拉云端数据（启动已登录路径） */
    async applyMe(d: { username: string; isAdmin?: boolean }) {
      this.user = d.username
      this.isAdmin = d.isAdmin === true
      this.lastVerifiedAt = Date.now()
      this.sessionHint = true
      writeHint()
      const ud = useUserDataStore()
      await ud.init() // 先 hydrate 本地，再拉云端，避免启动时序互相覆盖
      await this.pullCloudData()
    },

    /** 缓存命中后端可用 + 有会话提示时的启动验真：401 → 清提示清本机（会话失效），网络失败保留提示下次再验 */
    async verifySessionOnBoot() {
      try {
        const res = await fetchTimeout(`${BASE}api/auth/me`)
        if (res.ok) {
          await this.applyMe((await res.json()) as { username: string; isAdmin?: boolean })
          return
        }
        if (res.status === 401) this.handleUnauthorized()
      } catch { /* 网络失败保留提示，下次再验 */ }
    },

    /** 会话过期统一处理：任何 /api 调用收到 401 → 清登录态 + 清空本机个人数据（防账号间串数据） */
    handleUnauthorized() {
      this.user = null
      this.isAdmin = false
      this.sessionHint = false
      clearHint()
      useUserDataStore().clearAll()
    },

    /** 放行前必验服务端（总司令拍板 2026-12-15）：账号可能已失效，只信 Cookie 复检结果，不信 pinia 旧态 */
    async checkSession(): Promise<boolean> {
      if (!this.backendAvailable) return false
      try {
        const res = await fetchTimeout(`${BASE}api/auth/me`)
        if (res.ok) {
          const d = (await res.json()) as { username: string; isAdmin?: boolean }
          this.user = d.username
          this.isAdmin = d.isAdmin === true
          this.lastVerifiedAt = Date.now()
          this.sessionHint = true
          writeHint()
          return true
        }
        if (res.status === 401) this.handleUnauthorized()
        return false
      } catch {
        return false
      }
    },

    async login(username: string, password: string): Promise<boolean> {
      return this.authRequest('login', { username, password })
    },

    async register(username: string, password: string, inviteCode: string): Promise<boolean> {
      return this.authRequest('register', { username, password, inviteCode })
    },

    async authRequest(kind: 'login' | 'register', body: Record<string, string>): Promise<boolean> {
      this.busy = true
      this.error = null
      try {
        // 12s 超时：跨境连接卡死时 fetch 永不返回会让转圈无限挂起（2026-12-15 总司令反馈）
        const res = await fetchTimeout(`${BASE}api/auth/${kind}`, 12000, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = (await res.json().catch(() => ({}))) as { username?: string; isAdmin?: boolean; error?: string }
        if (!res.ok) {
          this.error = data.error || (useAppStore().lang === 'zh' ? '请求失败，请稍后再试' : 'Request failed, please retry')
          return false
        }
        this.user = data.username ?? null
        this.isAdmin = data.isAdmin === true
        this.lastVerifiedAt = Date.now()
        this.sessionHint = true
        writeHint()
        const ud = useUserDataStore()
        await ud.init()
        await this.pullCloudData()
        return true
      } catch {
        this.error = useAppStore().lang === 'zh' ? '网络错误，请稍后再试' : 'Network error, please retry'
        return false
      } finally {
        this.busy = false
      }
    },

    /** 拉云端数据：账号拥有数据，云端权威覆盖本地（退出已清空本机，账号间互不串） */
    async pullCloudData() {
      if (!this.user) return
      try {
        const res = await fetchTimeout(`${BASE}api/user/data`, 10000)
        if (res.status === 401) { this.handleUnauthorized(); return }
        if (!res.ok) return
        const cloud = (await res.json()) as {
          subscriptions?: { version: number; items: unknown[] }
          favorites?: { version: number; teams: unknown[]; players: unknown[] }
        }
        const ud = useUserDataStore()
        if (cloud.subscriptions && cloud.favorites) {
          ud.applyCloud(cloud.subscriptions, cloud.favorites) // 云端有货覆盖；空载荷则清成本机空
        } else {
          ud.clearAll()
        }
      } catch { /* 拉取失败保留本地，下次再试 */ }
    },

    /** 本地落盘后的防抖推送（userData.persist 钩子调用） */
    schedulePush() {
      if (!this.user || !this.backendAvailable) return
      if (pushTimer) clearTimeout(pushTimer)
      pushTimer = setTimeout(() => { void this.pushCloudData() }, PUSH_DEBOUNCE_MS)
    },

    async pushCloudData() {
      if (!this.user || !this.backendAvailable) return
      const ud = useUserDataStore()
      this.pushing = true
      try {
        const res = await fetchTimeout(`${BASE}api/user/data`, 10000, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            subscriptions: { version: USER_DATA_VERSION, items: ud.subscriptions },
            favorites: { version: USER_DATA_VERSION, teams: ud.favorites.teams, players: ud.favorites.players },
          }),
        })
        if (res.status === 401) this.handleUnauthorized()
      } catch { /* 推送失败静默：下次改动再推（全量载荷，天然自愈） */ } finally {
        this.pushing = false
      }
    },

    async logout() {
      // 12s 超时：连接卡死也要落定清态，不让退出转圈无限挂起
      try { await fetchTimeout(`${BASE}api/auth/logout`, 12000, { method: 'POST' }) } catch { /* 离线/超时也清本地登录态 */ }
      // 客户端也清会话 Cookie：即便服务端登出失败/超时，守卫复检也不会拿旧 Cookie 把人认回去（2026-12-15）
      try { document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0` } catch { /* 非浏览器环境忽略 */ }
      this.user = null
      this.isAdmin = false
      this.sessionHint = false
      clearHint()
      // 账号拥有数据：退出清空本机订阅/收藏，账号之间互不串（2026-12-15 总司令拍板）
      useUserDataStore().clearAll()
    },
  },
})
