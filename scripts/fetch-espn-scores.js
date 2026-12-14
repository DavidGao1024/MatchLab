/**
 * ESPN site.api 赛程/比分抓取 + 本地计算积分榜（零依赖）
 *
 * 数据源：https://site.api.espn.com（浏览器 CORS 已验证；实时比分由前端直连，
 *        本脚本产出「按月归档的静态赛程」+ 从比分本地计算的积分榜）
 *
 * 输出：
 *   public/data/{league}/matches/{YYYY-MM}.json   按月拆分的赛程/比分
 *   public/data/{league}/matches/season-{YYYY}.json  赛季聚合（byMonth 按月分组，前端积分榜一次拉取替代逐月请求，2026-12-14）
 *   public/data/{league}/standings.json           本地从已完赛比分计算（ESPN standings 端点返回空的已知坑）
 *
 * 用法：
 *   node scripts/fetch-espn-scores.js                # 六联赛 + 欧冠（月窗口 2025-07 → 2026-06）
 *   node scripts/fetch-espn-scores.js eng.1 esp.1    # 指定联赛
 *   SEASON_START=2026 node scripts/fetch-espn-scores.js  # 下赛季窗口（2026-07 → 2027-06）
 *
 * 积分榜排序：积分 → 净胜球 → 进球数 → 队名（联赛通用规则，未含同分加赛特例）
 */
'use strict';

const path = require('path');
const { sleep, fetchJson, writeJsonIfChanged, UA_CURL } = require('./lib/http');
const { SEASON, LEAGUES, site, monthToken, matchesForStandings, stageFilterEmptied, resolveSeasonsInPlace } = require('./lib/espn-endpoints');

const DATA_ROOT = path.join(__dirname, '..', 'public', 'data');
const DELAY_MS = 200;

const requested = process.argv.slice(2);
const targets = requested.length ? LEAGUES.filter((l) => requested.includes(l.slug)) : LEAGUES;
if (requested.length && targets.length !== requested.length) {
  console.error(`[scores] 未知联赛 slug: ${requested.filter((s) => !targets.find((t) => t.slug === s)).join(', ')}`);
  process.exit(1);
}

/** 某月归档键 YYYY-MM（取数用 ESPN 月令牌，见 lib/espn-endpoints.js monthToken） */
function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** 赛季月窗口：欧洲制 startYear 年 7 月 → 次年 6 月 */
function seasonMonthsEuropean(startYear) {
  const months = [];
  for (let m = 7; m <= 12; m += 1) months.push(monthKey(startYear, m));
  for (let m = 1; m <= 6; m += 1) months.push(monthKey(startYear + 1, m));
  return months;
}

/** 赛季月窗口：自然年制 1 月 → 12 月 */
function seasonMonthsCalendar(year) {
  const months = [];
  for (let m = 1; m <= 12; m += 1) months.push(monthKey(year, m));
  return months;
}

function seasonMonthsFor(league) {
  const year = Number(process.env.SEASON_START || league.season || SEASON);
  return league.seasonType === 'calendar' ? seasonMonthsCalendar(year) : seasonMonthsEuropean(year);
}

function mapCompetitor(c) {
  if (!c) return null;
  return {
    id: Number(c.id),
    name: c.team ? c.team.displayName : null,
    abbreviation: c.team ? c.team.abbreviation : null,
    logo: c.team ? c.team.logo : null,
    score: c.score != null ? Number(c.score) : null,
    winner: c.winner === true || c.winner === 'true' ? true : null,
  };
}

function mapEvent(ev, league) {
  const comp = (ev.competitions || [])[0] || {};
  const competitors = comp.competitors || [];
  const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
  const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
  const type = (ev.status && ev.status.type) || {};
  return {
    eventId: String(ev.id),
    date: ev.date,
    name: ev.name,
    status: type.state || null, // 'pre' | 'in' | 'post'
    completed: type.completed === true,
    clock: ev.status ? ev.status.displayClock : null,
    period: ev.status ? ev.status.period : null,
    venue: (comp.venue && comp.venue.fullName) || (ev.venue && ev.venue.fullName) || null,
    home: mapCompetitor(home),
    away: mapCompetitor(away),
    // 分阶段联赛（欧冠）才写 stage，其余联赛字段零变化；淘汰赛不计入联赛阶段积分榜
    ...(league && league.hasStages ? { stage: ev.season?.slug || null } : {}),
  };
}

/** 从已完赛比分本地计算积分榜（沿用世界杯项目 computeStandings 模式） */
function computeStandings(matches, deductions = {}) {
  const byTeam = new Map();
  const get = (id, name) => {
    if (!byTeam.has(id)) {
      byTeam.set(id, { teamId: id, team: name, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 });
    }
    return byTeam.get(id);
  };

  for (const m of matches) {
    if (m.home && m.home.id != null && !Number.isNaN(m.home.id)) get(m.home.id, m.home.name);
    if (m.away && m.away.id != null && !Number.isNaN(m.away.id)) get(m.away.id, m.away.name);
  }

  for (const m of matches) {
    if (!m.completed || !m.home || !m.away || m.home.score == null || m.away.score == null) continue;
    const h = get(m.home.id, m.home.name);
    const a = get(m.away.id, m.away.name);
    h.played += 1;
    a.played += 1;
    h.goalsFor += m.home.score;
    h.goalsAgainst += m.away.score;
    a.goalsFor += m.away.score;
    a.goalsAgainst += m.home.score;
    if (m.home.score > m.away.score) {
      h.won += 1;
      a.lost += 1;
    } else if (m.home.score < m.away.score) {
      a.won += 1;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
    }
  }

  const rows = [...byTeam.values()].map((r) => {
    const deduction = deductions[r.teamId] || 0;
    return {
      ...r,
      goalDiff: r.goalsFor - r.goalsAgainst,
      points: r.won * 3 + r.drawn - deduction,
      deduction: deduction || undefined,
    };
  });
  rows.sort(
    (x, y) =>
      y.points - x.points ||
      y.goalDiff - x.goalDiff ||
      y.goalsFor - x.goalsFor ||
      String(x.team).localeCompare(String(y.team))
  );
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

async function processLeague(league) {
  const leagueSeason = league.season || SEASON;
  const months = seasonMonthsFor(league);
  const rangeLabel = league.seasonType === 'calendar'
    ? `${leagueSeason}-01 → ${leagueSeason}-12`
    : `${leagueSeason}-07 → ${Number(leagueSeason) + 1}-06`;
  console.log(`\n===== [${league.slug}] ${league.name} 赛程（${rangeLabel}） =====`);
  const leagueDir = path.join(DATA_ROOT, league.slug);
  const allMatches = [];
  // 赛季聚合料：键 = 本次抓取成功的月份（含零赛事空月），值 = 与月文件逐字节同构的 Match 数组
  const byMonth = {};
  let successMonths = 0; // 请求成功的月份数（含空赛月）；0 = 全失败，防线拒绝空榜覆写（2026-08-10）

  for (const key of months) {
    await sleep(DELAY_MS);
    try {
      // site.api 服务端抓取必须用 curl UA（浏览器 UA + 服务器 IP 会被 Akamai 403，2026-08-10 实测）
      // dates 用整月令牌（区间语法已被 ESPN 废弃，2026-09）
      const resp = await fetchJson(site.scoreboard(league.slug, monthToken(key), 200), { ua: UA_CURL });
      successMonths += 1;
      const events = resp.events || [];
      if (events.length === 0) {
        byMonth[key] = []; // 空月也记覆盖：前端据此免发该月的静态请求
        console.log(`  · ${key}: 无比赛`);
        continue;
      }
      const matches = events.map((ev) => mapEvent(ev, league));
      allMatches.push(...matches);
      byMonth[key] = matches;
      const changed = writeJsonIfChanged(path.join(leagueDir, 'matches', `${key}.json`), {
        source: 'site.api.espn.com',
        updateTime: new Date().toISOString(),
        league: league.slug,
        month: key,
        count: matches.length,
        matches,
      });
      const done = matches.filter((m) => m.completed).length;
      console.log(`  · ${key}: ${matches.length} 场（已完赛 ${done}）${changed ? '' : ' 无变化'}`);
    } catch (e) {
      console.warn(`  ! ${key} 抓取失败: ${e.message}`);
    }
  }

  // 空榜防线：全月份抓取失败时若继续，会用空数组算出空榜覆写上一份正确数据
  // （2026-08-05 线上积分榜空窗事故根因）。此处抛错让工作流红灯，人工介入。
  // 注：部分月份失败的榜单缺失风险仍存在，属既有行为，暂不扩线。
  if (successMonths === 0) {
    throw new Error(`[${league.slug}] ${months.length} 个月 scoreboard 全部抓取失败，拒绝以空榜覆写 standings.json`);
  }

  // 分阶段联赛（欧冠）积分榜只计联赛阶段（standingsStage），其余联赛 matchesForStandings 原样返回
  const counted = matchesForStandings(allMatches, league);
  // 阶段过滤空榜防线：窗口内有比赛但过滤后 0 场，多为 ESPN season.slug 变更/缺失/空串。
  // 与 2026-08-05 空榜事故同类——抛错让工作流红灯，拒绝以空榜覆写上一份正确数据。
  if (stageFilterEmptied(allMatches, counted, league)) {
    throw new Error(`[${league.slug}] 阶段过滤 ${league.standingsStage} 后 0 场，但窗口内共 ${allMatches.length} 场——疑 ESPN season.slug 变更/缺失，拒绝以空榜覆写 standings.json（请核对 matches/*.json 的 stage 值）`);
  }
  const standings = computeStandings(counted, league.pointDeductions || {});
  writeJsonIfChanged(path.join(leagueDir, 'standings.json'), {
    source: '本地从 ESPN site.api 比分计算（computeStandings）',
    updateTime: new Date().toISOString(),
    league: league.slug,
    season: leagueSeason,
    matchesCounted: counted.filter((m) => m.completed).length,
    count: standings.length,
    standings,
  });
  const top = standings[0];
  console.log(`  · standings: ${standings.length} 队${top ? `，榜首 ${top.team} ${top.points} 分` : ''}`);

  // 赛季聚合文件（2026-12-14 首页减请求）：前端积分榜优先一次拉取，替代逐月静态请求。
  // 文件名年份取月窗口口径（SEASON_START 覆写时跟随窗口，防止跨赛季数据串文件）；
  // 覆盖缺口（某月抓取失败/聚合生成后新月完赛）由前端逐个补拉月文件兜底。
  const windowYear = Number(process.env.SEASON_START || league.season || SEASON);
  const aggCount = Object.values(byMonth).reduce((n, arr) => n + arr.length, 0);
  const aggChanged = writeJsonIfChanged(path.join(leagueDir, 'matches', `season-${windowYear}.json`), {
    source: 'site.api.espn.com',
    updateTime: new Date().toISOString(),
    league: league.slug,
    season: String(windowYear),
    count: aggCount,
    byMonth,
  });
  console.log(`  · season-${windowYear}: 覆盖 ${Object.keys(byMonth).length} 个月 / ${aggCount} 场${aggChanged ? '' : ' 无变化'}`);
}

async function main() {
  await resolveSeasonsInPlace(LEAGUES);
  console.log(`[scores] 联赛: ${targets.map((t) => t.slug).join(', ')}`);
  for (const league of targets) {
    await processLeague(league);
  }
  console.log('\n[scores] 完成');
}

main().catch((e) => {
  console.error(`[scores] 致命错误: ${e.stack || e.message}`);
  process.exit(1);
});
