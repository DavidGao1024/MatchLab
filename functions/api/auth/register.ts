import {
  clientIp, createSession, err, hashPassword, json, pbkdf2Iterations, randomSalt,
  readJson, sessionCookie, throttle, validInviteCode, validPassword, validUsername, type Env,
} from '../../_lib'

interface RegisterBody {
  username?: unknown
  password?: unknown
  inviteCode?: unknown
}

/** 邀请码注册：销码是原子闸门（UPDATE ... WHERE used_by IS NULL），并发抢码只有一人得逞 */
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const body = await readJson<RegisterBody>(request)
  if (!body) return err('请求体必须是 JSON', 400)
  const { username, password, inviteCode } = body
  if (!validUsername(username)) return err('用户名须为 3–20 位字母/数字/下划线/连字符', 400)
  if (!validPassword(password)) return err('密码至少 8 位', 400)
  if (!validInviteCode(inviteCode)) return err('邀请码格式不正确', 400)

  if (!(await throttle(env, `register:${clientIp(request)}`, 5, 3600))) {
    return err('尝试过于频繁，请稍后再试', 429)
  }

  const codeRow = await env.DB.prepare('SELECT used_by FROM invite_codes WHERE code = ?').bind(inviteCode).first<{ used_by: number | null }>()
  if (!codeRow) return err('邀请码无效', 403)
  if (codeRow.used_by != null) return err('邀请码已被使用', 403)

  const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first()
  if (exists) return err('用户名已被占用', 409)

  const iterations = pbkdf2Iterations(env)
  const salt = randomSalt()
  const pwdHash = await hashPassword(password, salt, iterations)
  const now = new Date().toISOString()

  let userId: number
  try {
    const ins = await env.DB
      .prepare('INSERT INTO users (username, pwd_hash, salt, pwd_iters, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(username, pwdHash, salt, iterations, now)
      .run()
    userId = Number(ins.meta?.last_row_id)
  } catch {
    return err('用户名已被占用', 409) // UNIQUE 约束兜底（并发同名）
  }

  // 原子销码：抢不到（changes=0）说明码刚被别人用掉 → 回滚刚建的用户
  const consumed = await env.DB
    .prepare('UPDATE invite_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL')
    .bind(userId, now, inviteCode)
    .run()
  if ((consumed.meta?.changes ?? 0) !== 1) {
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId).run()
    return err('邀请码已被使用', 403)
  }

  const token = await createSession(env, userId)
  return json({ username, isAdmin: false }, 200, { 'set-cookie': sessionCookie(token) })
}
