// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { loadPlayerNames, __resetPlayerNames, playerName } from '../../src/utils/i18n'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as any

beforeEach(() => {
  __resetPlayerNames() // 清模块级记忆化，避免用例间互相污染
  mockFetch.mockReset()
})

describe('映射加载跨境容错（loadPlayerNames 走 fetchJsonWithRetry）', () => {
  it('网络持续失败 → 静默不抛（重试耗尽仍吞错，不阻塞启动）', async () => {
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')))
    await expect(loadPlayerNames()).resolves.toBeUndefined()
    // retries:2 → 共 3 次尝试（换连接重试），最终仍静默
    expect(mockFetch).toHaveBeenCalledTimes(3)
  })

  it('首次网络失败、二次成功 → 重试后合并译名（不永挂）', async () => {
    let n = 0
    mockFetch.mockImplementation(() => {
      n += 1
      if (n === 1) return Promise.reject(new Error('stall'))
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ players: { 'Retry Tester': '重试测试员' } }) })
    })
    await expect(loadPlayerNames()).resolves.toBeUndefined()
    expect(mockFetch).toHaveBeenCalledTimes(2)
    expect(playerName('Retry Tester', 'zh')).toBe('重试测试员')
  })
})
