import { err, json, requireAdmin, type Env } from '../../_lib'

/** 用户列表（仅管理员；绝不返回哈希/盐） */
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const admin = await requireAdmin(env, request)
  if (admin === null) return err('未登录', 401)
  if (admin === false) return err('需要管理员权限', 403)

  const { results } = await env.DB
    .prepare('SELECT u.id AS id, u.username AS username, u.is_admin AS is_admin, u.created_at AS created_at, d.subscriptions AS subscriptions, d.favorites AS favorites, d.updated_at AS updated_at FROM users u LEFT JOIN user_data d ON d.user_id = u.id ORDER BY u.id LIMIT 200')
    .all<{ id: number; username: string; is_admin: number; created_at: string; subscriptions: string | null; favorites: string | null; updated_at: string | null }>()

  const countItems = (raw: string | null, key: 'items' | 'teams' | 'players'): number => {
    if (!raw) return 0
    try {
      const arr = (JSON.parse(raw) as Record<string, unknown>)[key]
      return Array.isArray(arr) ? arr.length : 0
    } catch {
      return 0
    }
  }

  const users = results.map((r) => ({
    id: r.id,
    username: r.username,
    isAdmin: r.is_admin === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    subscriptions: countItems(r.subscriptions, 'items'),
    favorites: countItems(r.favorites, 'teams') + countItems(r.favorites, 'players'),
  }))
  return json({ users, count: users.length })
}
