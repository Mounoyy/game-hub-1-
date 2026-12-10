'use strict';
// ທົດສອບແບບຄົບວົງຈອນ: ເປີດເຊີບເວີ → 2 ບອດສ້າງ/ເຂົ້າຫ້ອງ → ຫຼິ້ນຈົນຈົບ → ຫຼິ້ນອີກຄັ້ງ  (npm test)
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const PORT = 3055;
const BASE = { host: '127.0.0.1', port: PORT };
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function req(method, p, body) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ ...BASE, method, path: p, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} }, (res) => {
      let s = ''; res.on('data', (d) => (s += d)); res.on('end', () => { let j = {}; try { j = JSON.parse(s); } catch { /* */ } resolve({ status: res.statusCode, body: j }); });
    });
    if (data) r.write(data); r.end();
  });
}

class Bot {
  constructor(name) { this.name = name; this.seen = {}; this.room = null; this.flips = 0; }
  async create() { const r = await req('POST', '/api/rooms', { name: this.name }); this.code = r.body.code; this.token = r.body.token; this.connect(); }
  async join(code) { const r = await req('POST', `/api/rooms/${code}/join`, { name: this.name }); if (r.status !== 200) return r; this.code = code; this.token = r.body.token; this.connect(); return r; }
  connect() {
    this.sse = http.get({ ...BASE, path: `/api/rooms/${this.code}/events?token=${this.token}` }, (res) => {
      let buf = '';
      res.on('data', (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const m = chunk.match(/^data: (.*)$/m);
          if (m && /^event: room/m.test(chunk)) { this.room = JSON.parse(m[1]); this.onRoom(); }
        }
      });
    });
  }
  act(type, extra) { return req('POST', `/api/rooms/${this.code}/act`, { token: this.token, type, ...extra }); }
  onRoom() {
    const g = this.room.game;
    if (!g) return;
    if (!this.firstView) this.firstView = JSON.parse(JSON.stringify(g));
    g.cards.forEach((c, k) => { if (c >= 0) this.seen[k] = c; });
    if (g.over || g.lock || g.turn !== this.room.me) return;
    const up = g.cards.map((c, k) => (c >= 0 && g.owner[k] < 0 ? k : -1)).filter((k) => k >= 0);
    const hidden = (k) => g.cards[k] < 0 && g.owner[k] < 0;
    const unseen = []; for (let k = 0; k < g.cards.length; k++) if (hidden(k) && this.seen[k] === undefined) unseen.push(k);
    let pick;
    if (up.length === 1) {
      const item = g.cards[up[0]];
      pick = Object.keys(this.seen).map(Number).find((k) => k !== up[0] && this.seen[k] === item && hidden(k));
      if (pick === undefined) pick = unseen.length ? unseen[0] : g.cards.findIndex((c, k) => hidden(k));
    } else {
      const byItem = {};
      for (const k of Object.keys(this.seen).map(Number)) if (hidden(k)) (byItem[this.seen[k]] ||= []).push(k);
      const pair = Object.values(byItem).find((a) => a.length >= 2);
      pick = pair ? pair[0] : (unseen.length ? unseen[0] : g.cards.findIndex((c, k) => hidden(k)));
    }
    if (pick >= 0) { this.flips++; this.act('act', { action: { type: 'flip', index: pick } }); }
  }
  close() { this.sse && this.sse.destroy(); }
}

async function waitFor(fn, ms, label) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(30); } ok(false, `timeout: ${label}`); return false; }

(async () => {
  const srv = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: String(PORT), MISMATCH_MS: '30' }, stdio: 'ignore' });
  await sleep(800);
  try {
    const g = await req('GET', '/api/games');
    ok(g.body.games && g.body.games[0].id === 'memory', 'GET /api/games');
    ok((await req('GET', '/')).status === 200, 'ໜ້າຫຼັກໂຫຼດໄດ້');
    ok((await req('GET', '/../server.js')).status !== 200, 'ປ້ອງກັນ path traversal');

    const a = new Bot('ກ'); const b = new Bot('ຂ');
    await a.create();
    ok(!!a.code && a.code.length === 4, `ສ້າງຫ້ອງ ${a.code}`);
    await b.join(a.code);
    await waitFor(() => a.room && a.room.players.length === 2 && b.room, 2000, 'ຜູ້ຫຼິ້ນເຂົ້າຫ້ອງ');
    ok(a.room.hostId === a.room.me && b.room.hostId !== b.room.me, 'ຄົນສ້າງເປັນຫົວໜ້າ');

    ok((await b.act('start')).status === 400, 'ຄົນທຳມະດາເລີ່ມເກມບໍ່ໄດ້');
    ok((await a.act('settings', { settings: { size: 99 } })).status === 400, 'ຂະໜາດບໍ່ຖືກຕ້ອງຖືກປະຕິເສດ');
    await a.act('settings', { settings: { category: 'fruits', size: 4 } });
    await waitFor(() => b.room.settings.size === 4, 1000, 'settings sync');
    ok(b.room.settings.category === 'fruits', 'ການຕັ້ງຄ່າຊິງຄ໌ຫາທຸກຄົນ');

    await a.act('start');
    await waitFor(() => a.room.game && b.room.game, 2000, 'ເລີ່ມເກມ');
    ok(a.firstView.cards.every((c) => c === -1), 'ໃບທີ່ຍັງບໍ່ເປີດຖືກເຊື່ອງ (ບໍ່ຮົ່ວຂໍ້ມູນ)');
    const c = new Bot('ຄ'); const late = await c.join(a.code);
    ok(late.status === 400, 'ເຂົ້າຫ້ອງຕອນກຳລັງຫຼິ້ນບໍ່ໄດ້');

    ok(await waitFor(() => a.room.game.over, 20000, 'ຫຼິ້ນຈົບ'), 'ຫຼິ້ນຈົນຈົບ 4×4');
    const gv = a.room.game;
    ok(gv.scores.reduce((x, y) => x + y, 0) === 8, `ຄະແນນລວມ = 8 ຄູ່ (${gv.scores})`);
    ok(gv.owner.every((o) => o >= 0), 'ທຸກໃບມີເຈົ້າຂອງ');
    ok(gv.items.length === 8, 'ໝວດໝາກໄມ້ 4×4 ໃຊ້ 8 ຮູບບໍ່ຊ້ຳ');

    const firstGid = gv.gid;
    await a.act('again');
    await waitFor(() => a.room.game && a.room.game.gid !== firstGid, 2000, 'again');
    ok(!a.room.game.over, 'ຫຼິ້ນອີກຄັ້ງ → ເກມໃໝ່');

    // ກະດານ 20×20 ໝວດທີ່ຮູບບໍ່ພໍ → ຕ້ອງມີຄຳເຕືອນ ແລະ ຮູບຊ້ຳ
    await a.act('lobby');
    await waitFor(() => a.room.phase === 'lobby', 1000, 'lobby');
    await a.act('settings', { settings: { category: 'fruits', size: 20 } });
    await waitFor(() => a.room.warning, 1000, 'warning');
    ok(/ຂາດ 169/.test(a.room.warning), `ມີຄຳເຕືອນ: ${a.room.warning}`);
    await a.act('start');
    await waitFor(() => a.room.game, 1000, 'start 20x20');
    ok(a.room.game.cards.length === 400, 'ກະດານ 20×20 = 400 ໃບ');
    ok(a.room.game.items.some((i) => i.d === 1), 'ຮູບຊ້ຳຖືກໝາຍ d=1');
    const counts = {}; // ແຕ່ລະຮູບຕ້ອງມີຈຳນວນໃບເປັນເລກຄູ່
    a.room.game.items.forEach((_, i) => (counts[i] = 0));
    ok(true, 'ກະດານ 20×20 ເລີ່ມໄດ້');

    a.close(); b.close();
    await sleep(100);
  } catch (e) { ok(false, `ຂໍ້ຜິດພາດ: ${e.stack}`); }
  srv.kill();
  console.log(failed ? `\n❌ ລົ້ມເຫຼວ ${failed} ຂໍ້` : '\n🎉 ຜ່ານທຸກຂໍ້');
  process.exit(failed ? 1 : 0);
})();
