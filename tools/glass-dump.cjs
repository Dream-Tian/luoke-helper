#!/usr/bin/env node
/**
 * 炫彩统计 · 原始返回抓取工具
 *
 * 背景：`profile/pet-summary` 与 `battle/pets?pet_subset=3` 属于账号数据接口，
 * 必须带游戏账号的 frameworkToken（扫码登录）才能读。本工具负责完成一次授权，
 * 并把原始 JSON 落盘，用于确认「配色 / 粒子」在装饰后的列表里到底叫什么字段。
 *
 * 用法：
 *   node tools/glass-dump.cjs            # QQ 通道
 *   node tools/glass-dump.cjs --wechat   # 微信通道
 *   node tools/glass-dump.cjs --timeout=600   # 最长等待秒数，默认 600
 *
 * 行为：生成二维码 → 自动用浏览器打开 tools/glass-dump/qr.html（页面会自行刷新，
 * 二维码快过期时自动换新，不必手动重开）→ 扫码确认后自动抓取并落盘。
 *
 * 该脚本只读取数据，不写入游戏账号；抓取完成后可以直接删除本文件与 glass-dump 目录。
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(__dirname, 'glass-dump');
const API_KEY = require(path.join(ROOT, 'src/private-config.json')).apiKey;
const BASE_URL = 'https://wegame.shallow.ink';
const USER_IDENTIFIER = 'mobile-glass-dump';

const args = process.argv.slice(2);
const provider = args.includes('--wechat') ? 'wechat' : 'qq';
const timeoutArg = args.find((arg) => arg.startsWith('--timeout='));
const timeoutMs = (Number(timeoutArg?.split('=')[1]) || 600) * 1000;

fs.mkdirSync(OUT_DIR, { recursive: true });
const pagePath = path.join(OUT_DIR, 'qr.html');

let qrImage = '';
let frameworkToken = '';
let expiresAt = 0;
let phase = '准备中';
let detail = '';
let finished = false;
let busy = false;
const logLines = [];

function log(line) {
  const text = `${new Date().toLocaleTimeString('zh-CN')} ${line}`;
  logLines.unshift(text);
  logLines.length = Math.min(logLines.length, 10);
  console.log(text);
}

async function call(pathname, options = {}) {
  const url = new URL(pathname, BASE_URL);
  for (const [key, value] of Object.entries(options.params || {})) url.searchParams.set(key, String(value));
  const headers = { 'X-API-Key': API_KEY, 'X-User-Identifier': USER_IDENTIFIER, Accept: 'application/json' };
  if (options.token !== false) headers['X-Framework-Token'] = options.token || frameworkToken;
  if (options.headers) Object.assign(headers, options.headers);
  if (options.body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let json = {};
  try { json = JSON.parse(text); } catch { /* 非 JSON 时保留原文用于排查 */ }
  return { status: response.status, json, text };
}

function renderPage() {
  const secondsLeft = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="refresh" content="5"><title>炫彩统计 · 扫码抓取</title>
<style>
body{margin:0;background:#f6f4fb;color:#26243b;font:14px/1.7 -apple-system,"PingFang SC",sans-serif}
.wrap{max-width:680px;margin:28px auto;padding:26px 28px;background:#fff;border-radius:18px;box-shadow:0 8px 30px rgba(70,50,140,.10)}
h1{margin:0 0 6px;font-size:20px}p.sub{margin:0 0 18px;color:#6c6885;font-size:12px}
.badge{display:inline-block;margin-bottom:14px;padding:5px 12px;border-radius:999px;background:#efe9ff;color:#6a3fd4;font-weight:700;font-size:12px}
.qr{display:flex;gap:26px;align-items:center;flex-wrap:wrap}
.qr img{width:300px;height:300px;image-rendering:pixelated;border:1px solid #ece8f6;border-radius:12px;background:#fff}
.meta{font-size:12px;color:#6c6885;flex:1;min-width:210px}.meta b{color:#26243b}
pre{margin:16px 0 0;padding:12px;background:#faf9fd;border:1px solid #f0edf7;border-radius:12px;font-size:11px;white-space:pre-wrap;color:#4a4763}
ol{margin:10px 0 0 18px;padding:0;font-size:12px;color:#4a4763}
</style></head><body><div class="wrap">
<h1>炫彩统计 · 扫码抓取原始返回</h1>
<p class="sub">只读取本账号（配色 / 粒子 / 隐藏炫彩字段），不修改任何游戏数据。</p>
<div class="badge">${phase}</div>
<div class="qr">
  ${finished ? '' : `<img src="${qrImage}" alt="登录二维码">`}
  <div class="meta">
    <p><b>通道：</b>${provider === 'wechat' ? '微信' : 'QQ'}</p>
    ${finished ? '' : `<p><b>二维码剩余：</b>${secondsLeft} 秒（页面会自动换新）</p>`}
    <p>${detail}</p>
    <ol>
      <li>用手机 ${provider === 'wechat' ? '微信' : 'QQ'} 扫描左侧二维码</li>
      <li>在手机上确认授权</li>
      <li>本页面会自动完成抓取并显示结果</li>
    </ol>
  </div>
</div>
<pre>${logLines.join('\n')}</pre>
</div></body></html>`;
}

function writePage() {
  fs.writeFileSync(pagePath, renderPage(), 'utf8');
}

function openPage() {
  execFile('open', [pagePath], () => { /* 打开失败不影响抓取 */ });
}

async function createQr() {
  const endpoint = provider === 'wechat' ? '/api/v1/login/wegame/wechat/qr' : '/api/v1/login/wegame/qr';
  const result = await call(endpoint, {
    token: false,
    headers: { 'X-Client-Type': 'bot', 'X-Client-ID': 'astrbot' },
    params: { client_type: 'bot', client_id: 'astrbot', provider: 'rocom', user_identifier: USER_IDENTIFIER },
  });
  const data = result.json.data || {};
  if (!data.frameworkToken || !data.qr_image) {
    throw new Error(`未取得二维码：HTTP ${result.status} ${result.text.slice(0, 140)}`);
  }
  frameworkToken = String(data.frameworkToken);
  qrImage = String(data.qr_image);
  expiresAt = Number(data.expire) || Date.now() + 110000;
  phase = '等待扫码';
  detail = '二维码有效期内扫码即可';
  log(`已生成新二维码（${provider}）`);
}

const TARGETS = [
  ['pet-summary-qq.json', '/api/v1/games/rocom/profile/pet-summary', { account_type: '1' }],
  ['pet-summary-wechat.json', '/api/v1/games/rocom/profile/pet-summary', { account_type: '2' }],
  ['battle-pets-glass-qq.json', '/api/v1/games/rocom/battle/pets', { pet_subset: '3', page_no: '1', page_size: '20', zone: '0' }],
  ['battle-pets-glass-wechat.json', '/api/v1/games/rocom/battle/pets', { pet_subset: '3', page_no: '1', page_size: '20', zone: '1' }],
  ['profile-collection-qq.json', '/api/v1/games/rocom/profile/collection', { account_type: '1' }],
];

async function dump() {
  phase = '抓取中';
  writePage();
  for (const [file, pathname, params] of TARGETS) {
    try {
      const result = await call(pathname, { params });
      const target = path.join(OUT_DIR, file);
      fs.writeFileSync(target, result.text, 'utf8');
      log(`${file} → HTTP ${result.status}（${result.text.length} 字节）`);
    } catch (error) {
      log(`${file} 失败：${error.message}`);
    }
  }
  phase = '抓取完成';
  detail = `结果已写入 ${OUT_DIR}`;
  finished = true;
  writePage();
  log('全部完成，可以关闭本页面');
  console.log(`\n输出目录：${OUT_DIR}`);
  process.exit(0);
}

async function tick() {
  if (busy || finished) return;
  busy = true;
  try {
    if (!frameworkToken || Date.now() > expiresAt - 12000) {
      await createQr();
      writePage();
      return;
    }
    const endpoint = provider === 'wechat' ? '/api/v1/login/wegame/wechat/status' : '/api/v1/login/wegame/status';
    const result = await call(endpoint, { params: { user_identifier: USER_IDENTIFIER } });
    const data = result.json.data || {};
    const status = String(data.status || data.state || 'pending').toLowerCase();
    if (status === 'done') {
      log('授权成功');
      await call('/api/v1/user/bindings', {
        method: 'POST',
        headers: { 'X-Client-Type': 'bot', 'X-Client-ID': 'astrbot' },
        body: { framework_token: frameworkToken, user_identifier: USER_IDENTIFIER, client_type: 'bot', client_id: 'astrbot' },
      });
      await dump();
      return;
    }
    if (['expired', 'failed', 'canceled', 'cancelled'].includes(status)) {
      frameworkToken = '';
      expiresAt = 0;
      return;
    }
    detail = '已扫码，等待手机确认…';
  } catch (error) {
    detail = `轮询失败：${error.message}`;
  } finally {
    busy = false;
    if (!finished) writePage();
  }
}

(async () => {
  writePage();
  openPage();
  log(`本地页面：${pagePath}`);
  try {
    await tick();
    const timer = setInterval(() => void tick(), 3000);
    setTimeout(() => {
      clearInterval(timer);
      if (!finished) {
        console.error('等待超时，未完成授权。可重新运行本脚本。');
        process.exit(1);
      }
    }, timeoutMs);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
})();
