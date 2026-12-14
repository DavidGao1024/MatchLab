/**
 * Cloudflare API 最小客户端（零依赖：仅 Node 内置 https/fs/path/crypto）
 * 仅供本地脚本（cf-setup / invite-codes）使用；令牌来自 .env，绝不进前端与仓库。
 * 与 lib/http.js 的差别：4xx 不抛错、返回响应体（CF API 的错误详情在 body 里，建库流程需要读）。
 */
'use strict';

const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const API_HOST = 'api.cloudflare.com';
const API_BASE = '/client/v4';

/** 解析 .env（KEY=VALUE，# 注释，忽略空行；不引入 dotenv 依赖） */
function readEnvFile(root) {
  const p = path.join(root, '.env');
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return out;
}

/** 一次 CF API 调用：返回 {status, data}；网络错误才抛 */
function cfApi(token, method, apiPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: API_HOST,
        path: API_BASE + apiPath,
        method,
        timeout: 30000,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'matchlab-setup/1.0',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data;
          try { data = JSON.parse(text); } catch { data = { raw: text }; }
          resolve({ status: res.statusCode, data });
        });
        res.on('error', reject);
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error(`CF API 超时: ${apiPath}`)); });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/** 取 account id：优先 env.CF_ACCOUNT_ID，否则取令牌可见的第一个账户 */
async function findAccount(token, env) {
  if (env.CF_ACCOUNT_ID) return env.CF_ACCOUNT_ID;
  const r = await cfApi(token, 'GET', '/accounts?per_page=50');
  if (!r.data.success || !r.data.result.length) {
    throw new Error(`取账户失败（令牌需要 Account 级读取权限）: ${JSON.stringify(r.data.errors || r.data)}`);
  }
  if (r.data.result.length > 1) {
    console.log('[cf] 令牌可见多个账户，默认取第一个；如不对请在 .env 加 CF_ACCOUNT_ID=<id>');
    for (const a of r.data.result) console.log(`  · ${a.id}  ${a.name}`);
  }
  return r.data.result[0].id;
}

/** 按名找 D1 库（找不到返回 null） */
async function findDatabase(token, accountId, name) {
  const r = await cfApi(token, 'GET', `/accounts/${accountId}/d1/database?name=${encodeURIComponent(name)}&per_page=50`);
  if (!r.data.success) return null;
  return (r.data.result || []).find((d) => d.name === name) || null;
}

/** 执行一条 SQL（D1 REST query API） */
async function d1Query(token, accountId, dbId, sql, params = []) {
  const r = await cfApi(token, 'POST', `/accounts/${accountId}/d1/database/${dbId}/query`, { sql, params });
  if (!r.data.success) {
    throw new Error(`SQL 失败: ${sql.slice(0, 80)}… → ${JSON.stringify(r.data.errors || r.data)}`);
  }
  return r.data.result;
}

/** 生成邀请码：ML-XXXX-XXXX（去掉易混淆的 I/O/0/1） */
function genInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => Array.from(crypto.randomBytes(4)).map((b) => alphabet[b % alphabet.length]).join('');
  return `ML-${pick()}-${pick()}`;
}

module.exports = { readEnvFile, cfApi, findAccount, findDatabase, d1Query, genInviteCode };
