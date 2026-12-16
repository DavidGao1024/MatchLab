import { defineStore } from 'pinia'
import { useAppStore } from './app'
import { useUserDataStore } from './userData'
import { USER_DATA_VERSION } from '../types/user-data'

/**
 * 子项目 3「用户账号 + 云端个人数据」前端中枢。
 * 后端 = CF Pages Functions（/api/*）；GH Pages 线路探测失败 → 登录 UI 全隐藏，体验与纯本地版一致。
 * 数据策略（2026-12-15 总司令拍板）：账号拥有数据——登录拉云端权威覆盖本地；
 * 登录态改动防抖推云端；退出登录/会话失效清空本机个人数据，账号之间互不串。
 * 启动策略（2026-12-16 总司令拍板）：不做启动免登录——一律先落登录页；
 * 以前登录过则自动填好用户名/密码，由用户自己点登录。init 只探测线路，不验会话。
 */

const BASE = import.meta.env.BASE_URL
const BACKEND_KEY = 'matchlab:backend-available'
// 记住上次成功登录的用户名/密码，供登录页自动填充（总司令 2026-12-16：以前登录过就自动填上）。
// 仅本机便利填充，非账号个人数据；明文存本机属总司令知情拍板的取舍（私密邀请站）。
const REMEMBER_KEY = 'matchlab:remembered-credentials'
const PUSH_DEBOUNCE_MS = 1000
const SESSION_COOKIE = 'ml_session'

export interface RememberedCredentials { username: string; password: string }

/** 读上次记住的登录凭据（登录页自动填充用）；无/损坏/隐私模式 → null */
export function readRemembered(): RememberedCredentials | null {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (!raw) return null
    const d = JSON.parse(raw) as Partial<RememberedCredentials>
    if (typeof d.username === 'string' && typeof d.password === 'string') {
      return { username: d.username, password: d.password }
    }
    return null
  } catch {
    return null
  }
}
function writeRemembered(username: string, password: string) {
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify({ username, password })) } catch { /* 隐私模式 */ }
}

interface AuthState {
  backendAvailable: boolean
  probed: boolean
  /** 探测因网络/超时失败（线路未确认，区别于 GH 明确无后端）：登录墙据此 fail-closed，不放行 bypass */
  probeFailed: boolean
  user: string | null
  isAdmin: boolean
  busy: boolean
  error: string | null
  pushing: boolean
  /** 上次服务端验会话成功的时间戳（路由复验节流用） */
  lastVerifiedAt: number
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
    probeFailed: false,
    user: null,
    isAdmin: false,
    busy: false,
    error: null,
    pushing: false,
    lastVerifiedAt: 0,
  }),
  actions: {
    /** 启动初始化（幂等 + 并发闸）：只探测线路是否带后端，不验会话、不免登录。路由守卫 await 它 */
    async init() {
      if (this.probed) return
      if (!initPromise) {
        initPromise = this.doInit().catch(() => { /* 探测失败按不可用，已在内部兜底 */ })
      }
      return initPromise
    },

    async doInit() {
      // 只信「有后端」的正缓存（localStorage '1'，兼容旧 sessionStorage '1'）；
      // 否定结果绝不写死 localStorage——一次跨境探测超时不能把登录永久判死（2026-12-16 总司令反馈）。
      let pos: string | null = null
      let neg: string | null = null
      try { pos = localStorage.getItem(BACKEND_KEY) } catch { /* 隐私模式 */ }
      try {
        const s = sessionStorage.getItem(BACKEND_KEY)
        if (pos !== '1' && s === '1') pos = '1' // 兼容旧 sessionStorage 正存量
        if (s === '0') neg = '0' // GH 明确无后端：仅会话级缓存，刷新/重开仍会重探
      } catch { /* 隐私模式 */ }
      if (pos === '1') {
        this.backendAvailable = true
        this.probeFailed = false
        this.probed = true
        return
      }
      if (neg === '0') {
        this.backendAvailable = false
        this.probeFailed = false
        this.probed = true
        return
      }
      // 探测后端：区分「拿到响应」（GH 回退 HTML/404 → 明确无后端）与「网络失败」（超时/断网 → 线路未确认）
      let ok = false
      let gotResponse = false
      try {
        const res = await fetchTimeout(`${BASE}api/health`, 8000, { cache: 'no-store' })
        gotResponse = true
        try { ok = res.ok && ((await res.json()) as { ok?: boolean }).ok === true } catch { ok = false }
      } catch {
        ok = false // 网络/超时：未拿到响应
      }
      this.backendAvailable = ok
      this.probeFailed = !gotResponse // 没拿到响应 = 线路未确认（fail-closed 依据）
      if (ok) {
        try { localStorage.setItem(BACKEND_KEY, '1') } catch { /* 隐私模式 */ }
      } else if (gotResponse) {
        try { sessionStorage.setItem(BACKEND_KEY, '0') } catch { /* 隐私模式 */ } // GH 明确无后端，会话级
      }
      this.probed = true
    },

    /** 重试线路探测（登录页「网络不佳」时用户手动触发）：清探测闸再探一次 */
    async retryProbe() {
      this.probed = false
      this.probeFailed = false
      initPromise = null
      await this.init()
    },

    /** 会话过期统一处理：任何 /api 调用收到 401 → 清登录态 + 清空本机个人数据（防账号间串数据） */
    handleUnauthorized() {
      this.user = null
      this.isAdmin = false
      useUserDataStore().clearAll()
    },

    /** 浏览中放行前必验服务端（总司令拍板 2026-12-15）：账号可能已失效，只信 Cookie 复检结果，不信 pinia 旧态 */
    async checkSession(): Promise<boolean> {
      if (!this.backendAvailable) return false
      try {
        const res = await fetchTimeout(`${BASE}api/auth/me`)
        if (res.ok) {
          const d = (await res.json()) as { username: string; isAdmin?: boolean }
          this.user = d.username
          this.isAdmin = d.isAdmin === true
          this.lastVerifiedAt = Date.now()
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
        // 记住本次成功登录的凭据，下次进登录页自动填充（总司令 2026-12-16）
        if (body.username && body.password) writeRemembered(body.username, body.password)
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
      // 账号拥有数据：退出清空本机订阅/收藏，账号之间互不串（2026-12-15 总司令拍板）
      useUserDataStore().clearAll()
      // 记住的登录凭据保留：下次进登录页仍自动填充，用户自己点登录（总司令 2026-12-16）
    },
  },
})
