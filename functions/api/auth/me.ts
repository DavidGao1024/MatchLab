import { err, getSessionUser, json, type Env } from '../../_lib'

export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const user = await getSessionUser(env, request)
  if (!user) return err('未登录', 401)
  return json({ username: user.username, isAdmin: user.isAdmin })
}
