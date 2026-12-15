import { defineStore } from 'pinia'
import { useConfirm } from '../composables/useConfirm'
import { useAppStore } from './app'
import { useUserDataStore } from './userData'
import { USER_DATA_VERSION } from '../types/user-data'

/**
 * 子项目 3「用户账号 + 云端个人数据」前端中枢。
 * 后端 = CF Pages Functions（/api/*）；GH Pages 线路探测失败 → 登录 UI 全隐藏，体验与纯本地版一致。
 * 数据策略：登录且云端有货 → 云端权威覆盖本地；云端空且本地有货 → 询问一键迁移；
 * 登录态下本地每次落盘后防抖推送云端；退出登录保留本地数据。
 */

const BASE = import.meta.env.BASE_URL
const BACKEND_KEY = 'matchlab:backend-available'
const PUSH_DEBOUNCE_MS = 1000
const SESSION_COOKIE = 'ml_session'

interface AuthState {
  backendAvailable: boolean
  probed: boolean
  user: string | null
  isAdmin: boolean
  busy: boolean
  error: string | null
  pendingMigration: boolean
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
    user: null,
    isAdmin: false,
    busy: false,
    error: null,
    pendingMigration: false,
    pushing: false,
    lastVerifiedAt: 0,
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
      let cached: string | null = null
      try { cached = sessionStorage.getItem(BACKEND_KEY) } catch { /* 隐私模式 */ }
      if (cached === '1' || cached === '0') {
        this.backendAvailable = cached === '1'
      } else {
        try {
          // GH Pages 无 Functions：/api/health 落 SPA 回退返回 HTML → json() 抛错 → 判不可用
          const res = await fetchTimeout(`${BASE}api/health`, 8000, { cache: 'no-store' })
          const ok = res.ok && ((await res.json()) as { ok?: boolean }).ok === true
          this.backendAvailable = ok
        } catch {
          this.backendAvailable = false
        }
        try { sessionStorage.setItem(BACKEND_KEY, this.backendAvailable ? '1' : '0') } catch { /* 隐私模式 */ }
      }
      this.probed = true
      if (!this.backendAvailable) return
      try {
        const res = await fetchTimeout(`${BASE}api/auth/me`)
        if (res.ok) {
          const d = (await res.json()) as { username: string; isAdmin?: boolean }
          this.user = d.username
          this.isAdmin = d.isAdmin === true
          this.lastVerifiedAt = Date.now()
          const ud = useUserDataStore()
          await ud.init() // 先 hydrate 本地，再拉云端，避免启动时序互相覆盖
          await this.pullCloudData()
          await this.resolveMigrationIfAny()
        }
      } catch { /* 会话校验失败按未登录处理 */ }
    },

    /** 会话过期统一处理：任何 /api 调用收到 401 → 清登录态（App 监听后弹回登录页） */
    handleUnauthorized() {
      this.user = null
      this.isAdmin = false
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

    /** 拉云端数据：云端有货 → 权威覆盖本地；云端空且本地有货 → 挂迁移旗标等用户确认 */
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
        const cloudEmpty = !(cloud.subscriptions?.items?.length) && !(cloud.favorites?.teams?.length) && !(cloud.favorites?.players?.length)
        const localHas = ud.subscriptions.length > 0 || ud.favorites.teams.length > 0 || ud.favorites.players.length > 0
        if (cloudEmpty && localHas) {
          this.pendingMigration = true
          return
        }
        if (!cloudEmpty && cloud.subscriptions && cloud.favorites) {
          ud.applyCloud(cloud.subscriptions, cloud.favorites)
        }
      } catch { /* 拉取失败保留本地，下次登录再试 */ }
    },

    /** 迁移确认（全局 ConfirmDialog）：同步 → 推本地全量上云；不同步 → 本地保留，后续改动自然全量推送 */
    async resolveMigrationIfAny() {
      if (!this.pendingMigration) return
      const app = useAppStore()
      const confirm = useConfirm()
      const ok = await confirm.open(
        app.lang === 'zh' ? '同步本地数据到账号？' : 'Sync local data to your account?',
        app.lang === 'zh'
          ? '检测到本设备已有订阅/收藏。同步后换设备登录也能看到；选择暂不同步则保留本地，之后的改动仍会同步。'
          : 'This device already has subscriptions/favorites. Sync them so other devices can see them too. If you skip, local data stays and future changes will still sync.',
      )
      this.pendingMigration = false
      if (ok) await this.pushCloudData()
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
      this.pendingMigration = false
      // 本地数据保留：退出后设备继续纯本地体验
    },
  },
})
