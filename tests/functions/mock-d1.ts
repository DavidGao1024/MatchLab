/**
 * 内存版 D1 mock：按 SQL 模式匹配执行，覆盖 functions 用到的全部语句。
 * 仅供单测；形状与 D1PreparedStatement 兼容（bind/first/run/all）。
 */
import type { D1Database, D1PreparedStatement, D1Result } from '../../functions/_lib'

interface UserRow { id: number; username: string; pwd_hash: string; salt: string; pwd_iters: number; is_admin: number; created_at: string }
interface SessionRow { token: string; user_id: number; expires_at: string }
interface CodeRow { code: string; used_by: number | null; used_at: string | null; created_at: string }
interface DataRow { user_id: number; subscriptions: string; favorites: string; updated_at: string }
interface ThrottleRow { key: string; hits: number; reset_at: number }

export class MockD1 implements D1Database {
  users: UserRow[] = []
  sessions: SessionRow[] = []
  codes = new Map<string, CodeRow>()
  data = new Map<number, DataRow>()
  throttles = new Map<string, ThrottleRow>()
  private nextUserId = 1
  /** 测试钩子：强制销码失败（模拟并发抢码） */
  forceCodeConsumed = false
  /** 测试钩子：接下来 N 次邀请码 INSERT 抛 UNIQUE（模拟撞码重试） */
  failNextCodeInserts = 0

  prepare(sql: string): D1PreparedStatement {
    const db = this
    const s = sql.replace(/\s+/g, ' ').trim()
    let bound: unknown[] = []
    const stmt: D1PreparedStatement = {
      bind(...values: unknown[]) { bound = values; return stmt },
      async first<T>(): Promise<T | null> {
        const rows = db.exec(s, bound)
        return (rows[0] as T) ?? null
      },
      async all<T>(): Promise<{ results: T[] }> {
        return { results: db.exec(s, bound) as T[] }
      },
      async run(): Promise<D1Result> {
        return db.execRun(s, bound)
      },
    }
    return stmt
  }

  private exec(s: string, b: unknown[]): Record<string, unknown>[] {
    if (s.startsWith('SELECT used_by FROM invite_codes')) {
      const c = this.codes.get(b[0] as string)
      return c ? [{ used_by: c.used_by }] : []
    }
    if (s.startsWith('SELECT id FROM users WHERE username')) {
      const u = this.users.find((x) => x.username === b[0])
      return u ? [{ id: u.id }] : []
    }
    if (s.startsWith('SELECT id, pwd_hash, salt, pwd_iters')) {
      const u = this.users.find((x) => x.username === b[0])
      return u ? [u] : []
    }
    if (s.includes('FROM sessions s')) {
      const sess = this.sessions.find((x) => x.token === b[0])
      if (!sess) return []
      const u = this.users.find((x) => x.id === sess.user_id)
      if (!u) return []
      return [{ id: u.id, username: u.username, is_admin: u.is_admin, expires_at: sess.expires_at }]
    }
    if (s.includes('FROM users u LEFT JOIN user_data')) {
      return this.users.map((u) => {
        const d = this.data.get(u.id)
        return {
          id: u.id, username: u.username, is_admin: u.is_admin, created_at: u.created_at,
          subscriptions: d?.subscriptions ?? null, favorites: d?.favorites ?? null, updated_at: d?.updated_at ?? null,
        }
      })
    }
    if (s.startsWith('SELECT hits, reset_at FROM throttle')) {
      const t = this.throttles.get(b[0] as string)
      return t ? [{ hits: t.hits, reset_at: t.reset_at }] : []
    }
    if (s.startsWith('SELECT subscriptions, favorites, updated_at FROM user_data')) {
      const d = this.data.get(b[0] as number)
      return d ? [d] : []
    }
    if (s.startsWith('SELECT c.code')) {
      return [...this.codes.values()].map((c) => ({
        code: c.code, used_by: c.used_by, used_at: c.used_at, created_at: c.created_at,
        username: this.users.find((u) => u.id === c.used_by)?.username ?? null,
      }))
    }
    if (s.startsWith('SELECT COUNT(*) AS n')) {
      if (s.includes('FROM users')) return [{ n: this.users.length }]
      if (s.includes('FROM sessions')) return [{ n: this.sessions.length }]
      if (s.includes('FROM user_data')) return [{ n: this.data.size }]
      if (s.includes('FROM invite_codes')) {
        const all = [...this.codes.values()]
        return [{ n: s.includes('used_by IS NOT NULL') ? all.filter((c) => c.used_by != null).length : all.length }]
      }
    }
    throw new Error(`MockD1 未实现的 SELECT: ${s}`)
  }

  private execRun(s: string, b: unknown[]): D1Result {
    if (s.startsWith('INSERT INTO users')) {
      const [username, pwd_hash, salt, pwd_iters, created_at] = b as [string, string, string, number, string]
      if (this.users.some((u) => u.username === username)) throw new Error('UNIQUE constraint failed: users.username')
      const id = this.nextUserId++
      this.users.push({ id, username, pwd_hash, salt, pwd_iters, is_admin: 0, created_at })
      return { success: true, meta: { changes: 1, last_row_id: id } }
    }
    if (s.startsWith('UPDATE invite_codes SET used_by')) {
      const [userId, now, code] = b as [number, string, string]
      const c = this.codes.get(code)
      if (!c || c.used_by != null || this.forceCodeConsumed) return { success: true, meta: { changes: 0 } }
      c.used_by = userId
      c.used_at = now
      return { success: true, meta: { changes: 1 } }
    }
    if (s.startsWith('DELETE FROM users WHERE id')) {
      const before = this.users.length
      this.users = this.users.filter((u) => u.id !== b[0])
      return { success: true, meta: { changes: before - this.users.length } }
    }
    if (s.startsWith('INSERT INTO sessions')) {
      const [token, user_id, expires_at] = b as [string, number, string]
      this.sessions.push({ token, user_id, expires_at })
      return { success: true, meta: { changes: 1 } }
    }
    if (s.startsWith('DELETE FROM sessions WHERE token')) {
      const before = this.sessions.length
      this.sessions = this.sessions.filter((x) => x.token !== b[0])
      return { success: true, meta: { changes: before - this.sessions.length } }
    }
    if (s.startsWith('INSERT INTO throttle')) {
      // 注意：hits=1 是 SQL 内联字面量，绑定参数只有 [key, reset_at]
      const [key, reset_at] = b as [string, number]
      this.throttles.set(key, { key, hits: 1, reset_at })
      return { success: true, meta: { changes: 1 } }
    }
    if (s.startsWith('UPDATE throttle SET hits')) {
      const t = this.throttles.get(b[0] as string)
      if (t) t.hits += 1
      return { success: true, meta: { changes: t ? 1 : 0 } }
    }
    if (s.startsWith('INSERT INTO user_data')) {
      const [user_id, subscriptions, favorites, updated_at] = b as [number, string, string, string]
      this.data.set(user_id, { user_id, subscriptions, favorites, updated_at })
      return { success: true, meta: { changes: 1 } }
    }
    if (s.startsWith('INSERT INTO invite_codes')) {
      const [code, created_at] = b as [string, string]
      if (this.failNextCodeInserts > 0) {
        this.failNextCodeInserts -= 1
        throw new Error('UNIQUE constraint failed: invite_codes.code')
      }
      if (this.codes.has(code)) throw new Error('UNIQUE constraint failed: invite_codes.code')
      this.codes.set(code, { code, used_by: null, used_at: null, created_at })
      return { success: true, meta: { changes: 1 } }
    }
    throw new Error(`MockD1 未实现的 RUN: ${s}`)
  }
}

export function makeEnv(db: MockD1) {
  // 测试用低迭代（≥1000 下限），避免 PBKDF2 拖慢单测
  return { DB: db, PBKDF2_ITERATIONS: '1000' }
}

export function post(path: string, body: unknown, ip = '1.2.3.4', sessionToken?: string): Request {
  return new Request(`https://matchlab-c2o.pages.dev${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': ip,
      ...(sessionToken ? { cookie: `ml_session=${sessionToken}` } : {}),
    },
    body: JSON.stringify(body),
  })
}

export function get(path: string, sessionToken?: string): Request {
  return new Request(`https://matchlab-c2o.pages.dev${path}`, {
    headers: sessionToken ? { cookie: `ml_session=${sessionToken}` } : {},
  })
}

export function put(path: string, body: unknown, sessionToken?: string): Request {
  return new Request(`https://matchlab-c2o.pages.dev${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(sessionToken ? { cookie: `ml_session=${sessionToken}` } : {}) },
    body: JSON.stringify(body),
  })
}
