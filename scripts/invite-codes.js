/**
 * invite-codes.js — 邀请码管理（零依赖，本地跑，走 D1 REST API + .env 令牌）
 *
 * 用法：
 *   node scripts/invite-codes.js --gen 10   # 生成 10 个新码并打印
 *   node scripts/invite-codes.js --list     # 列出全部码及使用状态
 */
'use strict';

const path = require('path');
const { readEnvFile, findAccount, findDatabase, d1Query, genInviteCode } = require('./lib/cloudflare');

const ROOT = path.join(__dirname, '..');
const DB_NAME = 'matchlab';

async function main() {
  const args = process.argv.slice(2);
  const genIdx = args.indexOf('--gen');
  const list = args.includes('--list');
  if (genIdx < 0 && !list) {
    console.log('用法: node scripts/invite-codes.js --gen N | --list');
    process.exit(0);
  }

  const env = readEnvFile(ROOT);
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    console.error('[codes] .env 里没有 CLOUDFLARE_API_TOKEN');
    process.exit(1);
  }
  const accountId = await findAccount(token, env);
  const db = await findDatabase(token, accountId, DB_NAME);
  if (!db) {
    console.error('[codes] D1 库 matchlab 不存在，先跑 node scripts/cf-setup.js');
    process.exit(1);
  }

  if (genIdx >= 0) {
    const n = Math.max(1, Math.min(100, Number(args[genIdx + 1]) || 5));
    const now = new Date().toISOString();
    const codes = [];
    for (let i = 0; i < n; i += 1) {
      const code = genInviteCode();
      await d1Query(token, accountId, db.uuid, 'INSERT INTO invite_codes (code, created_at) VALUES (?, ?)', [code, now]);
      codes.push(code);
    }
    console.log(`[codes] 新码 ${n} 个:`);
    for (const c of codes) console.log(`  ${c}`);
  }

  if (list) {
    const res = await d1Query(
      token, accountId, db.uuid,
      'SELECT c.code, c.used_by, u.username, c.used_at, c.created_at FROM invite_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.created_at DESC'
    );
    const rows = (res[0] && res[0].results) || [];
    console.log(`[codes] 共 ${rows.length} 个:`);
    for (const r of rows) {
      console.log(`  ${r.code}  ${r.used_by ? `已用（${r.username}，${r.used_at}）` : '未用'}`);
    }
  }
}

main().catch((e) => {
  console.error(`[codes] 致命错误: ${e.stack || e.message}`);
  process.exit(1);
});
