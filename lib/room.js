'use strict';
const crypto = require('crypto');
const games = require('../games');

const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#22b8cf', '#f06595'];
const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🐙', '🦄', '🐧', '🐵', '🦁', '🐨'];
const GRACE_MS = 20000; // ເວລາລໍຖ້າຕອນເນັດຫຼຸດ/ຣີເຟຣຊ ກ່ອນຖືວ່າອອກຈາກຫ້ອງ

const clean = (s, max = 16) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
const fail = (msg) => { throw new Error(msg); };

class Room {
  constructor(code) {
    this.code = code;
    this.players = [];
    this.hostId = null;
    this.phase = 'lobby'; // lobby | playing
    this.gameId = games.defaultId;
    this.settings = { ...games.get(this.gameId).defaults() };
    this.game = null;
    this.timers = new Set();
    this.lastActive = Date.now();
  }

  active() { return this.players.filter((p) => !p.gone); }
  byToken(t) { return t ? this.players.find((p) => p.token === t && !p.gone) : undefined; }
  byId(id) { return this.players.find((p) => p.id === id); }
  isConnected(id) { const p = this.byId(id); return !!p && !p.gone && p.streams.size > 0; }
  anyConnected() { return this.players.some((p) => !p.gone && p.streams.size > 0); }
  touch() { this.lastActive = Date.now(); }

  join(name, tok) {
    const existing = this.byToken(tok);
    if (existing) { if (name) existing.name = clean(name) || existing.name; return existing; }
    if (this.phase !== 'lobby') fail('ເກມກຳລັງຫຼິ້ນຢູ່ ລໍຖ້າຮອບຕໍ່ໄປກ່ອນ');
    if (this.active().length >= games.get(this.gameId).getMeta().maxPlayers) fail('ຫ້ອງເຕັມແລ້ວ');
    const usedColors = new Set(this.players.map((x) => x.color));
    const usedAv = new Set(this.players.map((x) => x.avatar));
    const p = {
      id: crypto.randomBytes(4).toString('hex'),
      token: crypto.randomBytes(16).toString('hex'),
      name: clean(name) || `ຜູ້ຫຼິ້ນ ${this.players.length + 1}`,
      color: COLORS.find((c) => !usedColors.has(c)) || COLORS[this.players.length % COLORS.length],
      avatar: AVATARS.find((a) => !usedAv.has(a)) || AVATARS[this.players.length % AVATARS.length],
      streams: new Set(),
      gone: false,
      dropTimer: null,
    };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.armDrop(p);
    this.touch();
    return p;
  }

  armDrop(p) {
    clearTimeout(p.dropTimer);
    p.dropTimer = setTimeout(() => {
      if (p.streams.size > 0 || p.gone) return;
      if (this.phase === 'lobby') this.remove(p);
      else if (this.hostId === p.id) { this.fixHost(); this.broadcast(); }
    }, GRACE_MS);
  }

  attach(p, res) {
    p.streams.add(res);
    clearTimeout(p.dropTimer);
    this.touch();
    if (this.game) this.game.playerStatus(p.id);
    this.broadcast();
  }

  detach(p, res) {
    p.streams.delete(res);
    if (p.streams.size === 0) {
      this.armDrop(p);
      if (this.game) this.game.playerStatus(p.id);
      this.broadcast();
    }
  }

  fixHost() {
    const h = this.byId(this.hostId);
    if (h && !h.gone && h.streams.size > 0) return;
    const next = this.active().find((p) => p.streams.size > 0) || this.active()[0];
    this.hostId = next ? next.id : null;
  }

  remove(p) {
    clearTimeout(p.dropTimer);
    if (this.phase === 'lobby') this.players = this.players.filter((x) => x !== p);
    else { p.gone = true; p.token = null; } // ເກັບໄວ້ໃນຕາຕະລາງຄະແນນ
    for (const res of p.streams) { try { res.end(); } catch { /* ປິດແລ້ວ */ } }
    p.streams.clear();
    this.fixHost();
    if (this.game) this.game.playerStatus(p.id);
    this.broadcast();
  }

  need(cond, msg) { if (!cond) fail(msg); }

  handle(p, body) {
    this.touch();
    const isHost = p.id === this.hostId;
    switch (body.type) {
      case 'settings': {
        this.need(isHost && this.phase === 'lobby', 'ສະເພາະຫົວໜ້າຫ້ອງເທົ່ານັ້ນ');
        const v = games.get(this.gameId).validate({ ...this.settings, ...body.settings });
        if (v.error) fail(v.error);
        this.settings = v.settings;
        break;
      }
      case 'game': {
        this.need(isHost && this.phase === 'lobby', 'ສະເພາະຫົວໜ້າຫ້ອງເທົ່ານັ້ນ');
        const m = games.get(body.gameId);
        if (!m) fail('ບໍ່ມີເກມນີ້');
        this.gameId = m.getMeta().id;
        this.settings = { ...m.defaults() };
        break;
      }
      case 'start':
        this.need(isHost && this.phase === 'lobby', 'ສະເພາະຫົວໜ້າຫ້ອງເທົ່ານັ້ນ');
        this.start();
        return;
      case 'again':
        this.need(isHost && this.game && this.game.over, 'ຍັງຫຼິ້ນບໍ່ຈົບ');
        this.start();
        return;
      case 'lobby':
        this.need(isHost, 'ສະເພາະຫົວໜ້າຫ້ອງເທົ່ານັ້ນ');
        this.toLobby();
        return;
      case 'act':
        this.need(this.phase === 'playing' && this.game, 'ເກມຍັງບໍ່ເລີ່ມ');
        this.game.handle(p.id, body.action || {}, { isHost });
        return;
      case 'rename':
        p.name = clean(body.name) || p.name;
        break;
      case 'kick': {
        this.need(isHost, 'ສະເພາະຫົວໜ້າຫ້ອງເທົ່ານັ້ນ');
        const t = this.byId(body.id);
        this.need(t && t !== p && !t.gone, 'ບໍ່ພົບຜູ້ຫຼິ້ນ');
        this.remove(t);
        return;
      }
      case 'leave':
        this.remove(p);
        return;
      default:
        fail('ຄຳສັ່ງບໍ່ຖືກຕ້ອງ');
    }
    this.broadcast();
  }

  clearGame() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.game = null;
  }

  start() {
    const mod = games.get(this.gameId);
    const meta = mod.getMeta();
    const conn = this.active().filter((p) => p.streams.size > 0);
    if (conn.length < meta.minPlayers) fail(`ຕ້ອງມີຜູ້ຫຼິ້ນຢ່າງໜ້ອຍ ${meta.minPlayers} ຄົນ`);
    this.clearGame();
    this.phase = 'playing';
    this.game = mod.create({
      settings: { ...this.settings },
      playerIds: conn.map((p) => p.id),
      schedule: (ms, fn) => {
        const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms);
        this.timers.add(t);
      },
      changed: () => this.broadcast(),
      isConnected: (id) => this.isConnected(id),
    });
    this.broadcast();
  }

  toLobby() {
    this.clearGame();
    this.phase = 'lobby';
    this.players = this.players.filter((p) => !p.gone);
    this.fixHost();
    this.broadcast();
  }

  baseView() {
    const mod = games.get(this.gameId);
    return {
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      gameId: this.gameId,
      settings: this.settings,
      warning: this.phase === 'lobby' ? mod.warning(this.settings) : null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, connected: p.streams.size > 0, gone: p.gone })),
      game: this.game ? this.game.view() : null,
    };
  }

  broadcast() {
    this.touch();
    const base = JSON.stringify(this.baseView());
    for (const p of this.players) {
      if (p.gone || p.streams.size === 0) continue;
      const msg = `event: room\ndata: {"me":${JSON.stringify(p.id)},${base.slice(1)}\n\n`;
      for (const res of p.streams) { try { res.write(msg); } catch { /* ການເຊື່ອມຕໍ່ປິດ */ } }
    }
  }

  destroy() {
    this.clearGame();
    for (const p of this.players) { clearTimeout(p.dropTimer); for (const r of p.streams) { try { r.end(); } catch { /* */ } } }
  }
}

module.exports = { Room };
