// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { smallLogoPath, supportsWebp } from '../../src/utils/logoSrc'

const BASE = import.meta.env.BASE_URL

describe('smallLogoPath 小图变体映射', () => {
  it('jsdom 无 canvas WebP 编码 → 恒走 PNG 兜底', () => {
    expect(supportsWebp()).toBe(false)
  })

  it('相对路径队徽 → logos/sm/ 同名 PNG', () => {
    expect(smallLogoPath('logos/359.png')).toBe('logos/sm/359.png')
    expect(smallLogoPath('logos/359-dark.png')).toBe('logos/sm/359-dark.png')
  })

  it('相对路径联赛徽标 → leagues/sm/', () => {
    expect(smallLogoPath('leagues/eng.1.png')).toBe('leagues/sm/eng.1.png')
    expect(smallLogoPath('leagues/uefa.champions.png')).toBe('leagues/sm/uefa.champions.png')
  })

  it('带 BASE 前缀的路径保留前缀（GitHub Pages 子路径部署）', () => {
    expect(smallLogoPath(`${BASE}leagues/eng.1.png`)).toBe(`${BASE}leagues/sm/eng.1.png`)
    expect(smallLogoPath(`${BASE}logos/359.png`)).toBe(`${BASE}logos/sm/359.png`)
  })

  it('远程 URL 一律返回 null（ESPN 直播兜底队照用原图）', () => {
    expect(smallLogoPath('https://a.espncdn.com/i/teamlogos/soccer/500/359.png')).toBeNull()
    expect(smallLogoPath('https://a.espncdn.com/i/teamlogos/soccer/500-dark/359.png')).toBeNull()
    // 外站即使路径形似本站 logos/ 也拒绝（前缀守卫）
    expect(smallLogoPath('https://evil.example/logos/359.png')).toBeNull()
  })

  it('空串与非 PNG 资源返回 null', () => {
    expect(smallLogoPath('')).toBeNull()
    expect(smallLogoPath('logos/359.svg')).toBeNull()
    expect(smallLogoPath('flags/gb-eng.png')).toBeNull()
  })
})
