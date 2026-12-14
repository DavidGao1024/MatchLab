import { json, type Env } from '../_lib'

/** 后端可用性探测：GH Pages 无 Functions，此路径落 SPA 回退返回 HTML → 前端判不可用 */
export async function onRequestGet(_ctx: { request: Request; env: Env }): Promise<Response> {
  return json({ ok: true })
}
