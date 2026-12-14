/**
 * make-admin.js — 管理员账号创建/重置（零依赖，本地跑，走 D1 REST API + .env 令牌）
 *
 * 用法：
 *   node scripts/make-admin.js                 # 用户名 admin + 随机 16 位密码（打印一次，妥善保存）
 *   node scripts/make-admin.js <用户名> <密码>  # 指定用户名/密码
 *
 * 幂等：用户已存在 → 重置密码并提升管理员；is_admin 列缺失自动迁移（ALTER）。
 * 哈希参数与 functions/_lib.ts 完全一致（PBKDF2-SHA256 / 16 字节盐 / 32 字节导出 / 默认 100000 迭代），
 * 保证服务端 verifyPassword 可验证。管理员不占邀请码。
 */
'use strict';

const path = require('path');
const crypto = require('crypto');
const { readEnvFile, findAccount, findDatabase, d1Query } = require('./lib/cloudflare');

const ROOT = path.join(__dirname, '..');
const DB_NAME = 'matchlab';
const ITERATIONS = 100000; // 与 functions/_lib.ts pbkdf2Iterations 默认一致
const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/;

function hashPassword(password, saltB64, iterations) {
  const salt = Buffer.from(saltB64, 'base64');
  return crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('base64');
}

function randomPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.randomBytes(16)).map((b) => alphabet[b % alphabet.length]).join('');
}

async function main() {
  const username = process.argv[2] || 'admin';
  const generated = !process.argv[3];
  const password = process.argv[3] || randomPassword();
  if (!USERNAME_RE.test(username)) {
    console.error('[admin] 用户名须为 3–20 位字母/数字/下划线/连字符');
    process.exit(1);
  }
  if (password.length < 8 || password.length > 128) {
    console.error('[admin] 密码须为 8–128 位');
    process.exit(1);
  }

  const env = readEnvFile(ROOT);
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    console.error('[admin] .env 里没有 CLOUDFLARE_API_TOKEN');
    process.exit(1);
  }
  const accountId = await findAccount(token, env);
  const db = await findDatabase(token, accountId, DB_NAME);
  if (!db) {
    console.error('[admin] D1 库 matchlab 不存在，先跑 node scripts/cf-setup.js');
    process.exit(1);
  }

  // is_admin 列迁移（幂等：重复列报错吞掉）
  try {
    await d1Query(token, accountId, db.uuid, 'ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
    console.log('[admin] users 表已加 is_admin 列');
  } catch (e) {
    if (!/duplicate column/i.test(e.message)) throw e;
  }

  const salt = crypto.randomBytes(16).toString('base64');
  const pwdHash = hashPassword(password, salt, ITERATIONS);
  const now = new Date().toISOString();

  const existing = await d1Query(token, accountId, db.uuid, 'SELECT id FROM users WHERE username = ?', [username]);
  const row = existing[0] && existing[0].results && existing[0].results[0];
  if (row) {
    await d1Query(
      token, accountId, db.uuid,
      'UPDATE users SET pwd_hash = ?, salt = ?, pwd_iters = ?, is_admin = 1 WHERE id = ?',
      [pwdHash, salt, ITERATIONS, row.id]
    );
    console.log(`[admin] 已重置密码并提升管理员: ${username}`);
  } else {
    await d1Query(
      token, accountId, db.uuid,
      'INSERT INTO users (username, pwd_hash, salt, pwd_iters, created_at, is_admin) VALUES (?, ?, ?, ?, ?, 1)',
      [username, pwdHash, salt, ITERATIONS, now]
    );
    console.log(`[admin] 管理员已创建: ${username}`);
  }

  if (generated) {
    console.log(`[admin] 随机密码（只显示这一次，请立即妥善保存）: ${password}`);
  }
  console.log('[admin] 登录入口：站点 #/login（push 部署后可用）；管理界面 #/admin');
}

main().catch((e) => {
  console.error(`[admin] 致命错误: ${e.stack || e.message}`);
  process.exit(1);
});
