const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { Client, RichPresence } = require('discord.js-selfbot-v13');

const CONFIG_PATH = path.join(__dirname, 'config.json');
const TIME_ZONE = 'Asia/Bangkok';
const FALLBACK_STREAM_URL = 'https://www.youtube.com/watch?v=0HQZQjC-76o';
const FALLBACK_BUTTON_URL = 'https://discord.gg/5gAsw4Pawq';

const sessions = new Map();
let currentConfig = null;
let watchTimer = null;
let loopTimer = null;

process.on('unhandledRejection', (err) => {
  console.error('[UNHANDLED REJECTION]', err?.code || err?.message || err);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err?.code || err?.message || err);
});

function startKeepAliveServer() {
  const port = Number(process.env.PORT) || 3000;
  http
    .createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Render Status RPC is running');
    })
    .listen(port, () => {
      console.log(`[RENDER] HTTP server listening on port ${port}`);
    });
}

function isValidHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeStreamUrl(value) {
  if (!isValidHttpUrl(value)) return FALLBACK_STREAM_URL;
  const trimmed = value.trim();
  const parsed = new URL(trimmed);
  const host = parsed.hostname.toLowerCase();
  const isTwitch = host === 'twitch.tv' || host.endsWith('.twitch.tv');
  const isYouTube =
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be';

  if (!isTwitch && !isYouTube) {
    return FALLBACK_STREAM_URL;
  }
  return trimmed;
}

function sanitizeButtonUrl(value) {
  return isValidHttpUrl(value) ? value.trim() : FALLBACK_BUTTON_URL;
}

function resolveUserToken(userCfg, index) {
  const envSingle = index === 0 ? process.env.DISCORD_TOKEN : '';
  const envIndexed = process.env[`DISCORD_TOKEN_${index + 1}`] || '';
  const raw = envIndexed || envSingle || userCfg.token || '';
  return String(raw).trim().replace(/^["']|["']$/g, '');
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    const cleaned = raw.replace(/,\s*([\]}])/g, '$1');
    const parsed = JSON.parse(cleaned);
    if (!parsed || !Array.isArray(parsed.user)) {
      throw new Error('โครงสร้าง config.json ไม่ถูกต้อง ต้องมี array "user"');
    }
    parsed.user = parsed.user.map((u, idx) => ({
      ...u,
      token: resolveUserToken(u, idx),
    }));
    return parsed;
  } catch (err) {
    console.error('[CONFIG ERROR]', err.message);
    return null;
  }
}

function getDateNumeric() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(now);

  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${Number(d)}/${Number(m)}/${y}`;
}

function getDateThai() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('th-TH', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(now);

  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  return `${d}/${m}/${y}`;
}

function getDateEnglish() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(now);

  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  return `${d}/${m}/${y}`;
}

function getTimeHHMM() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

function getDayThai() {
  const dayMap = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const wd = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
  }).format(new Date());
  const indexMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return dayMap[indexMap[wd] ?? 0];
}

function getDayEnglishStyled() {
  const styledMap = {
    Sun: '𝐒𝐮𝐧𝐝𝐚𝐲',
    Mon: '𝐌𝐨𝐧𝐝𝐚𝐲',
    Tue: '𝐓𝐮𝐞𝐬𝐝𝐚𝐲',
    Wed: '𝐖𝐞𝐝𝐧𝐞𝐬𝐝𝐚𝐲',
    Thu: '𝐓𝐡𝐮𝐫𝐬𝐝𝐚𝐲',
    Fri: '𝐅𝐫𝐢𝐝𝐚𝐲',
    Sat: '𝐒𝐚𝐭𝐮𝐫𝐝𝐚𝐲',
  };
  const wd = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
  }).format(new Date());
  return styledMap[wd] ?? wd;
}

function getRamGB() {
  const totalGB = os.totalmem() / 1024 ** 3;
  const usedGB = (os.totalmem() - os.freemem()) / 1024 ** 3;
  return `${usedGB.toFixed(1)}/${totalGB.toFixed(1)} GB`;
}

function getCpuInfo() {
  const cpus = os.cpus();
  if (!cpus || !cpus.length) return 'CPU';
  const model = cpus[0].model.trim();
  const speedGHz = (cpus[0].speed / 1000).toFixed(1);
  return `${model} ${speedGHz} GHz`;
}

function getTempCelsius() {
  const load = os.loadavg()[0] || 0;
  const estimated = Math.min(85, Math.max(35, Math.round(42 + load * 8)));
  return `${estimated}`;
}

function formatPlaceholders(template, pingMs) {
  if (typeof template !== 'string') return '';
  return template
    .replaceAll('time:t', getTimeHHMM())
    .replaceAll('date:th', getDateThai())
    .replaceAll('date:eg', getDateEnglish())
    .replaceAll('date:n', getDateNumeric())
    .replaceAll('day:th', getDayThai())
    .replaceAll('day:eg', getDayEnglishStyled())
    .replaceAll('ping:ms', `${pingMs ?? 0}`)
    .replaceAll('temp:c', getTempCelsius())
    .replaceAll('ram:g', getRamGB())
    .replaceAll('cpu:g', getCpuInfo());
}

function pickFromArray(arr, index, fallback = '') {
  if (!Array.isArray(arr) || arr.length === 0) return fallback;
  return arr[index % arr.length];
}

function buildPresence(client, userCfg, stepIndex) {
  const ping = Math.max(1, Math.round(client.ws.ping || 25));
  const rawUrl = Array.isArray(userCfg.setURL)
    ? pickFromArray(userCfg.setURL, stepIndex, FALLBACK_STREAM_URL)
    : userCfg.setURL || FALLBACK_STREAM_URL;

  const streamUrl = sanitizeStreamUrl(rawUrl);
  const appId = String(userCfg.applicationId || '').trim() || '1094687374484721784';

  const detailsRaw = pickFromArray(userCfg.Details, stepIndex, '');
  const stateRaw = pickFromArray(userCfg.setState, stepIndex, '');
  const largeTextRaw = pickFromArray(userCfg.LargeText, stepIndex, '');
  const largeImgRaw = pickFromArray(userCfg.largeImageLinks, stepIndex, '');
  const smallImgRaw = pickFromArray(userCfg.smallImageLinks, stepIndex, '');

  const rpc = new RichPresence(client)
    .setApplicationId(appId)
    .setType('STREAMING')
    .setName(String(userCfg.name || 'Streaming').slice(0, 128))
    .setURL(streamUrl);

  const details = formatPlaceholders(detailsRaw, ping).trim().slice(0, 128);
  const state = formatPlaceholders(stateRaw, ping).trim().slice(0, 128);
  const largeText = formatPlaceholders(largeTextRaw, ping).trim().slice(0, 128);

  if (details) rpc.setDetails(details);
  if (state) rpc.setState(state);
  if (typeof largeImgRaw === 'string' && largeImgRaw.trim()) {
    rpc.setAssetsLargeImage(largeImgRaw.trim());
  }
  if (typeof smallImgRaw === 'string' && smallImgRaw.trim()) {
    rpc.setAssetsSmallImage(smallImgRaw.trim());
  }
  if (largeText) rpc.setAssetsLargeText(largeText);

  const btn1Label = String(userCfg.button1 || '').trim().slice(0, 32);
  const btn2Label = String(userCfg.button2 || '').trim().slice(0, 32);

  if (btn1Label && userCfg.link1) {
    rpc.addButton(btn1Label, sanitizeButtonUrl(userCfg.link1));
  }
  if (btn2Label && userCfg.link2) {
    rpc.addButton(btn2Label, sanitizeButtonUrl(userCfg.link2));
  }

  return rpc;
}

function applyPresenceSafe(session) {
  if (!session.ready || !sessions.has(session.token)) return;
  try {
    const rpc = buildPresence(session.client, session.config, session.stepIndex);
    session.client.user.setActivity(rpc);
    session.stepIndex += 1;
  } catch (err) {
    console.error(`[PRESENCE ERROR] ${session.client.user?.username || 'account'}:`, err?.message || err);
  }
}

async function startAccountSession(userCfg) {
  const token = String(userCfg.token || '').trim();
  if (!token || sessions.has(token)) return;

  const client = new Client({
    checkUpdate: false,
  });

  const session = {
    token,
    client,
    config: userCfg,
    stepIndex: 0,
    ready: false,
  };

  sessions.set(token, session);

  client.on('invalidated', () => {
    console.warn(`[WARN] บัญชี ${client.user?.username || 'unknown'} เซสชันถูกยกเลิก`);
    sessions.delete(token);
  });

  client.on('error', (err) => {
    console.error(`[CLIENT ERROR] ${client.user?.username || 'account'}:`, err?.code || err?.message || err);
  });

  client.on('ready', () => {
    session.ready = true;
    console.log(`[ONLINE] ${client.user.username} พร้อมใช้งานสถานะ Streaming แล้ว`);
    applyPresenceSafe(session);
  });

  try {
    await client.login(token);
  } catch (err) {
    console.error(`[LOGIN FAILED] ล็อกอินไม่สำเร็จ:`, err?.message || err);
    sessions.delete(token);
  }
}

async function syncAccounts(cfg) {
  const users = Array.isArray(cfg.user) ? cfg.user : [];
  const activeTokens = new Set();

  for (const [index, u] of users.entries()) {
    const tk = String(u.token || '').trim();
    if (!tk) continue;
    activeTokens.add(tk);

    if (sessions.has(tk)) {
      sessions.get(tk).config = u;
      applyPresenceSafe(sessions.get(tk));
    } else {
      if (index > 0) {
        await new Promise((r) => setTimeout(r, 2500));
      }
      await startAccountSession(u);
    }
  }

  for (const [tk, session] of sessions.entries()) {
    if (!activeTokens.has(tk)) {
      session.client.destroy();
      sessions.delete(tk);
    }
  }
}

function startPresenceLoop() {
  if (loopTimer) clearInterval(loopTimer);
  const intervalMs = Math.max(20000, Number(currentConfig?.intervalMs) || 20000);

  loopTimer = setInterval(() => {
    for (const session of sessions.values()) {
      applyPresenceSafe(session);
    }
  }, intervalMs);
}

function watchConfigFile() {
  fs.watchFile(CONFIG_PATH, { interval: 1500 }, () => {
    clearTimeout(watchTimer);
    watchTimer = setTimeout(async () => {
      const nextCfg = loadConfig();
      if (!nextCfg) return;
      currentConfig = nextCfg;
      console.log('[CONFIG] ตรวจพบการอัปเดต config.json — อัปเดตสถานะให้อัตโนมัติแล้ว');
      await syncAccounts(currentConfig);
      startPresenceLoop();
    }, 500);
  });
}

(async () => {
  startKeepAliveServer();

  if (!fs.existsSync(CONFIG_PATH)) {
    console.error(`[ERROR] ไม่พบไฟล์ ${CONFIG_PATH}`);
    process.exit(1);
  }

  currentConfig = loadConfig();
  if (!currentConfig) {
    process.exit(1);
  }

  await syncAccounts(currentConfig);
  startPresenceLoop();
  watchConfigFile();
})();