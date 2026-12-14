import {
  emptyUserData, err, getSessionUser, json, readJson, throttle,
  validFavorites, validSubscriptions, type Env,
} from '../../_lib'

interface DataBody {
  subscriptions?: unknown
  favorites?: unknown
}

/** 拉取云端个人数据（未登录 401；无数据返回 version=1 空载荷） */
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const user = await getSessionUser(env, request)
  if (!user) return err('未登录', 401)
  const row = await env.DB
    .prepare('SELECT subscriptions, favorites, updated_at FROM user_data WHERE user_id = ?')
    .bind(user.id)
    .first<{ subscriptions: string; favorites: string; updated_at: string }>()
  if (!row) return json({ ...emptyUserData(), updatedAt: null })
  try {
    return json({ subscriptions: JSON.parse(row.subscriptions), favorites: JSON.parse(row.favorites), updatedAt: row.updated_at })
  } catch {
    return json({ ...emptyUserData(), updatedAt: null }) // 库内损坏按空处理，不让前端崩
  }
}

/** 推送云端个人数据（形状/上限校验；与 localStorage 载荷同构） */
export async function onRequestPut({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const user = await getSessionUser(env, request)
  if (!user) return err('未登录', 401)
  if (!(await throttle(env, `put:${user.id}`, 60, 300))) {
    return err('同步过于频繁，请稍后再试', 429)
  }
  const body = await readJson<DataBody>(request)
  if (!body) return err('请求体必须是 JSON', 400)
  if (!validSubscriptions(body.subscriptions) || !validFavorites(body.favorites)) {
    return err('数据形状不正确或超出上限（订阅 3 队 / 收藏 50 项）', 400)
  }
  const updatedAt = new Date().toISOString()
  await env.DB
    .prepare('INSERT INTO user_data (user_id, subscriptions, favorites, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET subscriptions = excluded.subscriptions, favorites = excluded.favorites, updated_at = excluded.updated_at')
    .bind(user.id, JSON.stringify(body.subscriptions), JSON.stringify(body.favorites), updatedAt)
    .run()
  return json({ ok: true, updatedAt })
}
