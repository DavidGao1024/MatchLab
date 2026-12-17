import { defineStore } from 'pinia'
import { useAppStore } from './app'
import { useUserDataStore } from './userData'
import { USER_DATA_VERSION } from '../types/user-data'
import { fetchWithRetry, fetchJsonWithRetry, HttpStatusError } from '../utils/fetchRetry'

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
// 探测代际号：retryProbe 递增以作废在飞旧探测结果，防并发 last-writer-wins 覆盖（审查 MEDIUM-3）
let probeGen = 0
export function __resetAuthInitForTests() { initPromise = null; probeGen = 0 }

/** 线路判定：GH 镜像（github.io）明确无后端（公开）；其余线路（pages.dev/localhost/自定义域）应有后端。
 *  用 hostname 而非探测响应判「无后端」——CF 故障/挑战返回的 5xx/403/200-HTML 不能被误判为无后端而放行（审查 HIGH-1）。 */
function isGithubMirror(): boolean {
  try { return location.hostname.endsWith('github.io') } catch { return false }
}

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
      const gen = probeGen
      // GH 镜像明确无后端 → 公开体验，无需探测（hostname 判定，不靠响应）
      if (isGithubMirror()) {
        this.backendAvailable = false
        this.probeFailed = false
        this.probed = true
        return
      }
      // 正缓存：上次确认有后端 → 登录墙生效，不再探测。只信正缓存 '1'（兼容旧 sessionStorage 正存量）；
      // 否定结果绝不写死——一次跨境探测失败不能把登录永久判死（2026-12-16 总司令反馈）。
      let pos: string | null = null
      try { pos = localStorage.getItem(BACKEND_KEY) ?? sessionStorage.getItem(BACKEND_KEY) } catch { /* 隐私模式 */ }
      if (pos === '1') {
        this.backendAvailable = true
        this.probeFailed = false
        this.probed = true
        return
      }
      // 探测：仅「health 返回 ok JSON」判有后端；任何失败（网络/5xx/403/挑战非 JSON）= 线路未确认 → fail-closed
      let ok = false
      try {
        const res = await fetchTimeout(`${BASE}api/health`, 8000, { cache: 'no-store' })
        ok = res.ok && ((await res.json()) as { ok?: boolean }).ok === true
      } catch {
        ok = false
      }
      if (gen !== probeGen) return // retryProbe 已起新代：丢弃过期结果，防覆盖
      this.backendAvailable = ok
      this.probeFailed = !ok
      if (ok) { try { localStorage.setItem(BACKEND_KEY, '1') } catch { /* 隐私模式 */ } }
      this.probed = true
    },

    /** 重试线路探测（登录页「网络不佳」时用户手动触发）：起新代作废在飞旧探测，再探一次 */
    async retryProbe() {
      probeGen++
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

    /** 浏览中放行前必验服务端（总司令拍板 2026-12-15）：账号可能已失效，只信 Cookie 复检结果，不信 pinia 旧态。
     *  但「网络失败/服务器错误」≠会话失效——复验失败时放行（fail-open），否则「弹登录→已登录又弹回首页」
     *  会形成 / ↔ /login 死循环致 vue-router 中止导航、整站点击失效（2026-12-17 总司令反馈）。
     *  真失效（401）才吊销；其余情况更新节流时间防反复重试，真失效会在后续 /api 401 时兜底。 */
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
        if (res.status === 401) {
          this.handleUnauthorized()
          return false
        }
        // 其它 HTTP 错误（5xx 等）：服务器故障≠会话失效，放行
        this.lastVerifiedAt = Date.now()
        return true
      } catch {
        // 网络失败/超时：无法确认失效，放行（fail-open）
        this.lastVerifiedAt = Date.now()
        return true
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
        // 12s 全程超时（含正文）+ 网络失败换连接重试 1 次（2026-12-16）：跨境 TLS/正文卡死自动再试，
        // 不让转圈无限挂起；HTTP 401（密码错）是明确响应不重试，透传服务端文案
        const data = await fetchJsonWithRetry<{ username?: string; isAdmin?: boolean; error?: string }>(`${BASE}api/auth/${kind}`, {
          timeoutMs: 12000,
          retries: 1,
          init: {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          },
        })
        this.user = data.username ?? null
        this.isAdmin = data.isAdmin === true
        this.lastVerifiedAt = Date.now()
        // 记住本次成功登录的凭据，下次进登录页自动填充（总司令 2026-12-16）
        if (body.username && body.password) writeRemembered(body.username, body.password)
        const ud = useUserDataStore()
        await ud.init()
        await this.pullCloudData()
        return true
      } catch (e) {
        const zh = useAppStore().lang === 'zh'
        if (e instanceof HttpStatusError) {
          const b = e.body as { error?: string } | undefined
          this.error = b?.error || (zh ? '请求失败，请稍后再试' : 'Request failed, please retry')
        } else {
          this.error = zh ? '网络错误，请稍后再试' : 'Network error, please retry'
        }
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
      // 服务端吊销才是真退出：12s 超时 + 网络失败重试 2 次，尽量确保吊销成功（审查 M1）。
      // ml_session 是 HttpOnly，JS 清不掉（document.cookie 对其空操作），故不依赖客户端清 Cookie；
      // 服务端吊销后残留 Cookie 即失效，且启动不免登录，不会拿旧 Cookie 把人认回去。
      try { await fetchWithRetry(`${BASE}api/auth/logout`, { timeoutMs: 12000, retries: 2, init: { method: 'POST' } }) } catch { /* 离线/超时也清本地登录态 */ }
      this.user = null
      this.isAdmin = false
      // 账号拥有数据：退出清空本机订阅/收藏，账号之间互不串（2026-12-15 总司令拍板）
      useUserDataStore().clearAll()
      // 记住的登录凭据保留：下次进登录页仍自动填充，用户自己点登录（总司令 2026-12-16）
    },
  },
})
