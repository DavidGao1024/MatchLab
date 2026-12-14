const BASE = import.meta.env.BASE_URL

let webpSupported: boolean | null = null

/**
 * Canvas 特性检测：能否编码 WebP。
 * 支持 → 小图走 .webp（平均 5.4KB）；不支持（老浏览器/老微信内核）→ .png 兜底（平均 16.3KB）。
 * 非浏览器环境（jsdom 单测）恒 false，走 PNG 分支，保证测试确定性。
 */
export function supportsWebp(): boolean {
  if (webpSupported === null) {
    try {
      const c = document.createElement('canvas')
      c.width = 1
      c.height = 1
      webpSupported = c.toDataURL('image/webp').startsWith('data:image/webp')
    } catch {
      webpSupported = false
    }
  }
  return webpSupported
}

/**
 * 本地徽标原图路径 → 128px 小图变体路径（logos/sm/、leagues/sm/）。
 * 接受相对路径（logos/359.png）或带 BASE 前缀的路径；远程 URL（ESPN 等）返回 null，照用原图。
 * 小图由 scripts/make-small-logos.py 生成；将来新增队徽若缺变体，组件 error 回退链路自动落回原图，不会破图。
 */
export function smallLogoPath(url: string): string | null {
  const m = /^(.*?)(logos|leagues)\/([^/]+)\.png$/.exec(url)
  if (!m) return null
  const [, prefix, dir, stem] = m
  // 只认本站资源：空前缀（相对路径）或 BASE 前缀；远程域名一律拒绝
  if (prefix !== '' && prefix !== BASE) return null
  const ext = supportsWebp() ? 'webp' : 'png'
  return `${prefix}${dir}/sm/${stem}.${ext}`
}
