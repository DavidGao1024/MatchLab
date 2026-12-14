import { clearSessionCookie, getCookie, json, SESSION_COOKIE, type Env } from '../../_lib'

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const token = getCookie(request, SESSION_COOKIE)
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
  }
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
}
