/**
 * Pages Functions 共享库（子项目 3「用户账号 + 云端个人数据」）
 * 仅Workers 运行时原生 API（WebCrypto/Request/Response），零外部依赖。
 * D1 类型用最小结构化声明，避免引入 @cloudflare/workers-types 依赖。
 */

// ===== 最小 D1 结构化类型（与官方运行时形状兼容）=====
export interface D1Result {
  success: boolean
  meta?: { changes?: number; last_row_id?: number }
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(): Promise<T | null>
  run(): Promise<D1Result>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement
}

export interface Env {
  DB: D1Database
  /** 密码哈希迭代数（可调；免费版 CPU 限额 10ms/请求，超限时降迭代或上付费版，见计划 §三） */
  PBKDF2_ITERATIONS?: string
}

export const LEAGUE_SLUGS = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'chn.1', 'uefa.champions'] as const
export const SUBSCRIPTIONS_LIMIT = 3
export const FAVORITES_LIMIT = 50
export const SESSION_COOKIE = 'ml_session'
const SESSION_DAYS = 30

// ===== 响应助手 =====
export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders },
  })
}

export function err(message: string, status: number): Response {
  return json({ error: message }, status)
}

/** 只收 application/json 且限长（防大包打爆 CPU/内存） */
export async function readJson<T>(request: Request, maxBytes = 65536): Promise<T | null> {
  const ct = request.headers.get('content-type') || ''
  if (!ct.includes('application/json')) return null
  const text = await request.text()
  if (text.length > maxBytes) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

// ===== 密码（PBKDF2-SHA256，加盐，绝不明文）=====
export function pbkdf2Iterations(env: Env): number {
  const n = Number(env.PBKDF2_ITERATIONS)
  return Number.isFinite(n) && n >= 1000 ? Math.floor(n) : 100000
}

export function randomSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

export async function hashPassword(password: string, saltB64: string, iterations: number): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0))
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}

/** 常数时间比较（防时序侧信道） */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verifyPassword(password: string, saltB64: string, expectedHash: string, iterations: number): Promise<boolean> {
  const actual = await hashPassword(password, saltB64, iterations)
  return timingSafeEqual(actual, expectedHash)
}

// ===== 会话（随机令牌存 D1，可吊销；HttpOnly Cookie 承载）=====
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  // base64url，Cookie 安全
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || ''
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim()
  }
  return null
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
}

export async function createSession(env: Env, userId: number): Promise<string> {
  const token = randomToken()
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').bind(token, userId, expires).run()
  return token
}

export interface SessionUser {
  id: number
  username: string
  isAdmin: boolean
}

export async function getSessionUser(env: Env, request: Request): Promise<SessionUser | null> {
  const token = getCookie(request, SESSION_COOKIE)
  if (!token) return null
  const row = await env.DB
    .prepare('SELECT u.id AS id, u.username AS username, u.is_admin AS is_admin, s.expires_at AS expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')
    .bind(token)
    .first<{ id: number; username: string; is_admin: number; expires_at: string }>()
  if (!row) return null
  if (row.expires_at <= new Date().toISOString()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
    return null
  }
  return { id: row.id, username: row.username, isAdmin: row.is_admin === 1 }
}

/** 管理闸：未登录 null（调用方回 401），登录但非管理员 false（回 403） */
export async function requireAdmin(env: Env, request: Request): Promise<SessionUser | null | false> {
  const user = await getSessionUser(env, request)
  if (!user) return null
  return user.isAdmin ? user : false
}

/** 邀请码生成：ML-XXXX-XXXX（去易混淆 I/O/0/1；与 scripts/lib/cloudflare.js 同字母表） */
export function genInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = () => Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => alphabet[b % alphabet.length]).join('')
  return `ML-${pick()}-${pick()}`
}

// ===== 限频（固定窗口，D1 持久化，跨 isolate 有效）=====
export async function throttle(env: Env, key: string, limit: number, windowSec: number): Promise<boolean> {
  const now = Date.now()
  const row = await env.DB.prepare('SELECT hits, reset_at FROM throttle WHERE key = ?').bind(key).first<{ hits: number; reset_at: number }>()
  if (!row || row.reset_at <= now) {
    await env.DB
      .prepare('INSERT INTO throttle (key, hits, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET hits = 1, reset_at = excluded.reset_at')
      .bind(key, now + windowSec * 1000)
      .run()
    return true
  }
  if (row.hits >= limit) return false
  await env.DB.prepare('UPDATE throttle SET hits = hits + 1 WHERE key = ?').bind(key).run()
  return true
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') || 'unknown'
}

// ===== 输入校验 =====
export const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/

export function validUsername(u: unknown): u is string {
  return typeof u === 'string' && USERNAME_RE.test(u)
}

export function validPassword(p: unknown): p is string {
  return typeof p === 'string' && p.length >= 8 && p.length <= 128
}

export const INVITE_CODE_RE = /^ML-[A-Z0-9]{4}-[A-Z0-9]{4}$/

export function validInviteCode(c: unknown): c is string {
  return typeof c === 'string' && INVITE_CODE_RE.test(c)
}

/** 订阅载荷形状（与 localStorage UserData 同构） */
export function validSubscriptions(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false
  const o = x as { version?: unknown; items?: unknown }
  if (typeof o.version !== 'number' || !Array.isArray(o.items)) return false
  if (o.items.length > SUBSCRIPTIONS_LIMIT) return false
  return o.items.every((it) => {
    if (!it || typeof it !== 'object') return false
    const s = it as Record<string, unknown>
    return typeof s.league === 'string' && (LEAGUE_SLUGS as readonly string[]).includes(s.league)
      && typeof s.teamId === 'number' && Number.isInteger(s.teamId)
      && typeof s.teamName === 'string' && s.teamName.length <= 100
      && typeof s.addedAt === 'string'
  })
}

/** 收藏载荷形状（与 localStorage FavoritesData 同构） */
export function validFavorites(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false
  const o = x as { version?: unknown; teams?: unknown; players?: unknown }
  if (typeof o.version !== 'number' || !Array.isArray(o.teams) || !Array.isArray(o.players)) return false
  if (o.teams.length + o.players.length > FAVORITES_LIMIT) return false
  const okItem = (it: unknown, idKey: 'teamId' | 'athleteId') => {
    if (!it || typeof it !== 'object') return false
    const f = it as Record<string, unknown>
    return typeof f.league === 'string' && (LEAGUE_SLUGS as readonly string[]).includes(f.league)
      && typeof f.name === 'string' && f.name.length <= 100
      && typeof f.addedAt === 'string'
      && (f[idKey] === undefined || (typeof f[idKey] === 'number' && Number.isInteger(f[idKey])))
  }
  return o.teams.every((it) => okItem(it, 'teamId')) && o.players.every((it) => okItem(it, 'athleteId'))
}

/** 空载荷（服务端无数据时的默认值，与前端 version=1 契约一致） */
export function emptyUserData() {
  return {
    subscriptions: { version: 1, items: [] },
    favorites: { version: 1, teams: [], players: [] },
  }
}
