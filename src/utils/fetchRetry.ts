/**
 * 跨境网络容错（2026-12-16 总司令反馈：线上登录/首页数据半天回不来）。
 * 实测 pages.dev 跨境约四成连接卡死（TCP 通但 TLS 握手或正文传输停滞），
 * 裸 fetch 无超时会让首页 Promise.all 无限挂起。此处统一「超时兜底 + 换连接重试」：
 * 单次卡死按超时中断，重试换新连接（每次约六成成功率，多次≈必成）。
 * 仅对「网络层失败」（fetch reject / 超时 abort / 正文停滞）重试；HTTP 响应（含 4xx/5xx）是明确结果，不重试。
 */

export interface RetryOpts {
  /** 单次尝试超时（毫秒），默认 10s */
  timeoutMs?: number
  /** 网络失败后的重试次数（总尝试 = retries + 1），默认 2 */
  retries?: number
  init?: RequestInit
}

/** 明确的 HTTP 错误响应（非网络失败）：不重试，交由调用方按状态/正文处理 */
export class HttpStatusError extends Error {
  status: number
  /** 错误响应正文（尽力解析，供登录等透传服务端错误文案）；解析失败为 undefined */
  body: unknown
  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'HttpStatusError'
    this.status = status
    this.body = body
  }
}

/**
 * 取 Response（任意状态码原样返回，调用方自行判 status）；仅网络失败/超时重试。
 * 超时覆盖连接 + 响应头；适用于不读正文或正文极小的场景（如登出吊销）。
 */
export async function fetchWithRetry(url: string, opts: RetryOpts = {}): Promise<Response> {
  const { timeoutMs = 10000, retries = 2, init } = opts
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      return await fetch(url, { ...init, signal: ctl.signal })
    } catch (e) {
      lastErr = e // 网络/超时 → 换连接重试
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr ?? new Error(`fetch failed: ${url}`)
}

/**
 * 取并解析 JSON：超时覆盖「连接 + 响应头 + 正文读取」全程（正文停滞也能中断重试，
 * 实测 CF 静态文件曾响应头 200 但正文卡死）。HTTP 非 2xx 抛 HttpStatusError（带尽力解析的正文）不重试；
 * 网络/超时/解析失败重试。用于静态数据、登录、ESPN 等需全程超时的场景。
 */
export async function fetchJsonWithRetry<T>(url: string, opts: RetryOpts = {}): Promise<T> {
  const { timeoutMs = 10000, retries = 2, init } = opts
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const res = await fetch(url, { ...init, signal: ctl.signal })
      if (!res.ok) {
        let body: unknown
        try { body = await res.json() } catch { body = undefined } // 正文读取仍在超时窗内
        throw new HttpStatusError(res.status, `HTTP ${res.status}: ${url}`, body)
      }
      return (await res.json()) as T
    } catch (e) {
      if (e instanceof HttpStatusError) throw e // 明确 HTTP 结果，不重试
      lastErr = e // 网络/超时/解析失败 → 重试
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr ?? new Error(`fetch failed: ${url}`)
}
