import { err, json, requireAdmin, type Env } from '../../_lib'

/** 概览计数（仅管理员） */
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const admin = await requireAdmin(env, request)
  if (admin === null) return err('未登录', 401)
  if (admin === false) return err('需要管理员权限', 403)

  const one = async (sql: string): Promise<number> => {
    const r = await env.DB.prepare(sql).first<{ n: number }>()
    return r?.n ?? 0
  }
  const [users, sessions, codesTotal, codesUsed, dataRows] = await Promise.all([
    one('SELECT COUNT(*) AS n FROM users'),
    one('SELECT COUNT(*) AS n FROM sessions'),
    one('SELECT COUNT(*) AS n FROM invite_codes'),
    one('SELECT COUNT(*) AS n FROM invite_codes WHERE used_by IS NOT NULL'),
    one('SELECT COUNT(*) AS n FROM user_data'),
  ])
  return json({ users, sessions, codesTotal, codesUsed, dataRows })
}
