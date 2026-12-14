// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import TeamLogo from '../../src/components/common/TeamLogo.vue'
import type { Team } from '../../src/types/models'

function makeTeam(over: Partial<Team> = {}): Team {
  return {
    id: 367, name: 'Tottenham Hotspur', displayName: 'Tottenham', shortDisplayName: 'Spurs', abbreviation: 'TOT',
    color: '#FFFFFF', alternateColor: '#132257', logo: 'logos/367.png', logoDark: 'logos/367-dark.png',
    venue: { name: 'X', city: 'Y', country: 'Z' }, record: null,
    ...over,
  }
}

beforeEach(() => setActivePinia(createPinia()))

/** 沿回退链连续 error 直到 img 消失，落到兜底圆牌 span */
async function toBadge(w: ReturnType<typeof mount>) {
  for (let i = 0; i < 8 && w.find('img').exists(); i++) {
    await w.find('img').trigger('error')
  }
  return w.find('span')
}

describe('TeamLogo 兜底圆牌', () => {
  it('白主色队用深字（白底白字看不清）', async () => {
    const w = mount(TeamLogo, { props: { team: makeTeam({ color: '#FFFFFF' }) } })
    const span = await toBadge(w)
    expect(span.classes()).toContain('text-slate-900')
    expect(span.classes()).not.toContain('text-white')
  })

  it('深主色队用白字', async () => {
    const w = mount(TeamLogo, { props: { team: makeTeam({ color: '#EF0107' }) } })
    const span = await toBadge(w)
    expect(span.classes()).toContain('text-white')
    expect(span.classes()).not.toContain('text-slate-900')
  })
})

describe('TeamLogo 小图优先与回退链', () => {
  it('首选小图暗色变体（jsdom 无 WebP → sm PNG）', () => {
    const w = mount(TeamLogo, { props: { team: makeTeam() } })
    expect(w.find('img').attributes('src')).toContain('logos/sm/367-dark.png')
  })

  it('回退链：小图暗 → 原图暗 → 小图亮 → 原图亮 → 圆牌', async () => {
    const w = mount(TeamLogo, { props: { team: makeTeam() } })
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      seen.push(w.find('img').attributes('src') ?? '')
      await w.find('img').trigger('error')
    }
    expect(seen[0]).toContain('logos/sm/367-dark.png')
    expect(seen[1]).toContain('logos/367-dark.png')
    expect(seen[1]).not.toContain('/sm/')
    expect(seen[2]).toContain('logos/sm/367.png')
    expect(seen[3]).toContain('logos/367.png')
    expect(seen[3]).not.toContain('/sm/')
    expect(w.find('img').exists()).toBe(false)
    expect(w.find('span').exists()).toBe(true)
  })

  it('无 logoDark：小图亮 → 原图亮 → 圆牌', async () => {
    const w = mount(TeamLogo, { props: { team: makeTeam({ logoDark: '' }) } })
    expect(w.find('img').attributes('src')).toContain('logos/sm/367.png')
    await w.find('img').trigger('error')
    expect(w.find('img').attributes('src')).toContain('logos/367.png')
    expect(w.find('img').attributes('src')).not.toContain('/sm/')
    await w.find('img').trigger('error')
    expect(w.find('span').exists()).toBe(true)
  })

  it('远程 URL（直播 ESPN 兜底队）不走小图映射，失败一次即换亮色', async () => {
    const w = mount(TeamLogo, {
      props: {
        team: makeTeam({
          logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/367.png',
          logoDark: 'https://a.espncdn.com/i/teamlogos/soccer/500-dark/367.png',
        }),
      },
    })
    expect(w.find('img').attributes('src')).toBe('https://a.espncdn.com/i/teamlogos/soccer/500-dark/367.png')
    await w.find('img').trigger('error')
    expect(w.find('img').attributes('src')).toBe('https://a.espncdn.com/i/teamlogos/soccer/500/367.png')
    await w.find('img').trigger('error')
    expect(w.find('span').exists()).toBe(true)
  })

  it('换队后回退链重置（不带着上一队的失败状态）', async () => {
    const w = mount(TeamLogo, { props: { team: makeTeam() } })
    await w.find('img').trigger('error')
    await w.find('img').trigger('error')
    await w.setProps({ team: makeTeam({ id: 359, logo: 'logos/359.png', logoDark: 'logos/359-dark.png' }) })
    expect(w.find('img').attributes('src')).toContain('logos/sm/359-dark.png')
  })

  it('无任何 logo 时直接圆牌', () => {
    const w = mount(TeamLogo, { props: { team: makeTeam({ logo: '', logoDark: '' }) } })
    expect(w.find('img').exists()).toBe(false)
    expect(w.find('span').exists()).toBe(true)
  })
})
