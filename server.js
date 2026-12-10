'use strict';
// Game Hub server — Node.js ລ້ວນໆ ບໍ່ຕ້ອງ npm install
// ເວັບ + ຫ້ອງເກມ realtime (Server-Sent Events + POST)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const games = require('./games');
const cats = require('./games/memory/categories');
const { Room } = require('./lib/room');

const PORT = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const PUBLIC = path.join(__dirname, 'public');
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon',
};

function newCode() {
  for (let t = 0; t < 100; t++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error('ສ້າງລະຫັດຫ້ອງບໍ່ໄດ້');
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (d) => {
      s += d;
      if (s.length > 20000) { reject(new Error('ຂໍ້ມູນໃຫຍ່ເກີນໄປ')); req.destroy(); }
    });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('ຂໍ້ມູນບໍ່ຖືກຕ້ອງ')); } });
    req.on('error', reject);
  });
}

function openStream(req, res, room, player) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  room.attach(player, res);
  const ka = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* ປິດແລ້ວ */ } }, 20000);
  req.on('close', () => { clearInterval(ka); room.detach(player, res); });
}

async function api(req, res, url, p) {
  if (req.method === 'GET' && p === '/api/games') return json(res, 200, { games: games.list() });
  if (req.method === 'GET' && p === '/api/report') return json(res, 200, cats.report());

  if (req.method === 'POST' && p === '/api/rooms') {
    if (rooms.size >= 500) throw new Error('ເຊີບເວີເຕັມ ລອງໃໝ່ພາຍຫຼັງ');
    const body = await readBody(req);
    const room = new Room(newCode());
    rooms.set(room.code, room);
    const pl = room.join(body.name);
    return json(res, 200, { code: room.code, token: pl.token, id: pl.id });
  }

  const m = p.match(/^\/api\/rooms\/([A-Za-z0-9]{4})\/(events|join|act)$/);
  if (m) {
    const room = rooms.get(m[1].toUpperCase());
    if (!room) return json(res, 404, { error: 'ບໍ່ພົບຫ້ອງນີ້' });
    if (m[2] === 'events' && req.method === 'GET') {
      const pl = room.byToken(url.searchParams.get('token'));
      if (!pl) return json(res, 401, { error: 'ເຊດຊັນໝົດອາຍຸ' });
      return openStream(req, res, room, pl);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (m[2] === 'join') {
        const pl = room.join(body.name, body.token);
        return json(res, 200, { code: room.code, token: pl.token, id: pl.id });
      }
      const pl = room.byToken(body.token);
      if (!pl) return json(res, 401, { error: 'ເຊດຊັນໝົດອາຍຸ' });
      room.handle(pl, body);
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: 'not found' });
}

function serveStatic(req, res, p) {
  let rel;
  try { rel = decodeURIComponent(p); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  const full = path.join(PUBLIC, rel);
  if (full !== PUBLIC && !full.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('ບໍ່ພົບໜ້ານີ້'); }
    const ext = path.extname(full).toLowerCase();
    const isImg = rel.startsWith('/images/');
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': isImg ? 'public, max-age=3600' : 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url, url.pathname);
    if (url.pathname === '/healthz') return json(res, 200, { ok: true });
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: e.message });
    else res.end();
  }
});

// ລຶບຫ້ອງທີ່ບໍ່ມີຄົນ 10 ນາທີ
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (!room.anyConnected() && now - room.lastActive > 10 * 60 * 1000) { room.destroy(); rooms.delete(code); }
  }
}, 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', () => {
  const port = server.address().port;
  console.log(`\n🎮 Game Hub ເປີດແລ້ວ\n   ໃນເຄື່ອງນີ້:   http://localhost:${port}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) console.log(`   ໃນ WiFi ດຽວກັນ: http://${i.address}:${port}`);
  }
  const short = cats.report().filter((c) => c.short.length);
  if (short.length) console.log(`\nℹ️  ${short.length} ໝວດ emoji ຍັງບໍ່ພໍບາງຂະໜາດ — ເບິ່ງລາຍລະອຽດ: npm run report`);
  console.log('');
});

module.exports = server;
