/**
 * cf-setup.js — 子项目 3 一次性建库脚本（零依赖，本地跑，不进 Actions）
 *
 * 流程：验令牌 → 取账户 → 建 D1 库 matchlab → 建表 → 首批 20 个邀请码 → 尝试 API 配 Pages D1 绑定
 * 令牌来自 .env（CLOUDFLARE_API_TOKEN，需 Account → D1 → Edit；配绑定另需 Pages → Edit）。
 * 幂等：库已存在则复用；表 IF NOT EXISTS；重复跑只新增邀请码。
 *
 * 用法：node scripts/cf-setup.js
 */
'use strict';

const path = require('path');
const { readEnvFile, cfApi, findAccount, findDatabase, d1Query, genInviteCode } = require('./lib/cloudflare');

const ROOT = path.join(__dirname, '..');
const DB_NAME = 'matchlab';
const BINDING = 'DB'; // 与 functions/_lib.ts Env.DB 对应

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT UNIQUE NOT NULL,
     pwd_hash TEXT NOT NULL,
     salt TEXT NOT NULL,
     pwd_iters INTEGER NOT NULL,
     is_admin INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL,
     expires_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS user_data (
     user_id INTEGER PRIMARY KEY,
     subscriptions TEXT NOT NULL,
     favorites TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS invite_codes (
     code TEXT PRIMARY KEY,
     used_by INTEGER,
     used_at TEXT,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS throttle (
     key TEXT PRIMARY KEY,
     hits INTEGER NOT NULL,
     reset_at INTEGER NOT NULL
   )`,
];

async function main() {
  const env = readEnvFile(ROOT);
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    console.error('[setup] .env 里没有 CLOUDFLARE_API_TOKEN。请把令牌粘进 .env 后重跑。');
    process.exit(1);
  }

  // 1. 验令牌：不用 /user/tokens/verify——它只认用户级令牌，账户级 API Token（新版，53 位）
  //    在该端点恒 401（2026-12-14 实测）。改用「能列出账户」作有效性判据，两类令牌通用。
  const probe = await cfApi(token, 'GET', '/accounts?per_page=1');
  if (!probe.data.success) {
    console.error(`[setup] 令牌无效或无账户读取权限: ${JSON.stringify(probe.data.errors || probe.data)}`);
    process.exit(1);
  }
  console.log('[setup] 令牌有效 ✓');

  // 2. 账户
  const accountId = await findAccount(token, env);
  console.log(`[setup] 账户: ${accountId}`);

  // 3. 建库（已存在则复用）
  let db = await findDatabase(token, accountId, DB_NAME);
  if (db) {
    console.log(`[setup] D1 库已存在，复用: ${db.uuid}`);
  } else {
    const created = await cfApi(token, 'POST', `/accounts/${accountId}/d1/database`, { name: DB_NAME });
    if (!created.data.success) {
      console.error(`[setup] 建库失败（令牌需要 D1 Edit 权限）: ${JSON.stringify(created.data.errors || created.data)}`);
      process.exit(1);
    }
    db = created.data.result;
    console.log(`[setup] D1 库已建: ${db.uuid}`);
  }

  // 4. 建表
  for (const sql of SCHEMA) {
    await d1Query(token, accountId, db.uuid, sql);
  }
  console.log(`[setup] 表结构就绪（${SCHEMA.length} 条 DDL）✓`);

  // 5. 首批邀请码
  const codes = [];
  const now = new Date().toISOString();
  for (let i = 0; i < 20; i += 1) {
    const code = genInviteCode();
    await d1Query(token, accountId, db.uuid, 'INSERT INTO invite_codes (code, created_at) VALUES (?, ?)', [code, now]);
    codes.push(code);
  }
  console.log('[setup] 首批 20 个邀请码（一次性，请妥善分发）:');
  for (const c of codes) console.log(`  ${c}`);

  // 6. 尝试 API 配 Pages 绑定（失败给手动指引，不阻塞）
  const projects = await cfApi(token, 'GET', `/accounts/${accountId}/pages/projects`);
  let project = null;
  if (projects.data.success) {
    const list = projects.data.result || [];
    project = env.CF_PAGES_PROJECT
      ? list.find((p) => p.name === env.CF_PAGES_PROJECT)
      : list.find((p) => (p.subdomain || '').startsWith('matchlab'));
  }
  if (!project) {
    console.log('[setup] 未找到 Pages 项目（或令牌无 Pages 读取权限）。请手动配绑定：');
  } else {
    const patch = await cfApi(token, 'PATCH', `/accounts/${accountId}/pages/projects/${project.name}`, {
      deployment_configs: {
        production: { d1_databases: { [BINDING]: { id: db.uuid } } },
        preview: { d1_databases: { [BINDING]: { id: db.uuid } } },
      },
    });
    if (patch.data.success) {
      console.log(`[setup] Pages 项目 ${project.name} 的 D1 绑定（${BINDING}）已配 ✓（production + preview）`);
    } else {
      console.log(`[setup] API 配绑定失败（${JSON.stringify(patch.data.errors || patch.data)}）。请手动配：`);
      project = null;
    }
  }
  if (!project) {
    console.log(`  CF 控制台 → Workers & Pages → 项目 → Settings → Functions → D1 database bindings`);
    console.log(`  → Add binding：变量名 ${BINDING}，数据库 ${DB_NAME}（production 与 preview 都配）`);
  }

  console.log('\n[setup] 完成。后续：');
  console.log('  · 补邀请码：node scripts/invite-codes.js --gen 10');
  console.log('  · 查码使用：node scripts/invite-codes.js --list');
  console.log('  · push 代码后 CF 自动部署 Functions；注册/登录实测见计划 T13');
}

main().catch((e) => {
  console.error(`[setup] 致命错误: ${e.stack || e.message}`);
  process.exit(1);
});
