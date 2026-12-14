import {
  clientIp, createSession, err, json, readJson, sessionCookie, throttle,
  validPassword, validUsername, verifyPassword, type Env,
} from '../../_lib'

interface LoginBody {
  username?: unknown
  password?: unknown
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const body = await readJson<LoginBody>(request)
  if (!body) return err('请求体必须是 JSON', 400)
  const { username, password } = body
  if (!validUsername(username) || !validPassword(password)) return err('用户名或密码错误', 401)

  if (!(await throttle(env, `login:${clientIp(request)}`, 10, 900))) {
    return err('尝试过于频繁，请 15 分钟后再试', 429)
  }

  const user = await env.DB
    .prepare('SELECT id, pwd_hash, salt, pwd_iters, is_admin FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: number; pwd_hash: string; salt: string; pwd_iters: number; is_admin: number }>()
  // 用户不存在与密码错误同文案，不泄露用户名是否存在
  if (!user) return err('用户名或密码错误', 401)
  if (!(await verifyPassword(password, user.salt, user.pwd_hash, user.pwd_iters))) {
    return err('用户名或密码错误', 401)
  }

  const token = await createSession(env, user.id)
  return json({ username, isAdmin: user.is_admin === 1 }, 200, { 'set-cookie': sessionCookie(token) })
}
