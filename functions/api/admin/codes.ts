import { err, genInviteCode, json, readJson, requireAdmin, throttle, type Env } from '../../_lib'

/** 邀请码列表（仅管理员）：使用人/使用时间一并给出 */
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const admin = await requireAdmin(env, request)
  if (admin === null) return err('未登录', 401)
  if (admin === false) return err('需要管理员权限', 403)

  const { results } = await env.DB
    .prepare('SELECT c.code AS code, c.used_by AS used_by, u.username AS username, c.used_at AS used_at, c.created_at AS created_at FROM invite_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.created_at DESC, c.code LIMIT 500')
    .all<{ code: string; used_by: number | null; username: string | null; used_at: string | null; created_at: string }>()

  return json({
    codes: results.map((r) => ({
      code: r.code,
      used: r.used_by != null,
      usedBy: r.username,
      usedAt: r.used_at,
      createdAt: r.created_at,
    })),
    total: results.length,
    used: results.filter((r) => r.used_by != null).length,
  })
}

interface GenBody { count?: unknown }

/**
 * 生成新邀请码（仅管理员，1–100 个/次，限频 10 次/分）。
 * 防重复：code 是主键，覆盖全部存量（含已用，已用码永不删除）；
 * UNIQUE 冲突自动换码重试（32^8 ≈ 1.1 万亿空间，冲突概率趋零，重试只是保险）。
 */
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const admin = await requireAdmin(env, request)
  if (admin === null) return err('未登录', 401)
  if (admin === false) return err('需要管理员权限', 403)

  if (!(await throttle(env, `admin-codes:${admin.id}`, 10, 60))) {
    return err('生成过于频繁，请稍后再试', 429)
  }

  const body = await readJson<GenBody>(request)
  const count = Number(body?.count ?? 5)
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    return err('数量须为 1–100 的整数', 400)
  }

  const now = new Date().toISOString()
  const codes: string[] = []
  for (let i = 0; i < count; i += 1) {
    let inserted = false
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      const code = genInviteCode()
      try {
        await env.DB.prepare('INSERT INTO invite_codes (code, created_at) VALUES (?, ?)').bind(code, now).run()
        codes.push(code)
        inserted = true
      } catch {
        // UNIQUE 冲突（撞存量码，含已用）→ 换码重试
      }
    }
    if (!inserted) return err('生成失败：连续撞码，请重试', 500)
  }
  return json({ codes, count: codes.length })
}
