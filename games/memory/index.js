'use strict';
// ເກມເປີດພາບ (Memory) — ຜັດກັນເປີດ 2 ໃບ ຖ້າຄືກັນໄດ້ຄະແນນ ແລະ ໄດ້ຫຼິ້ນຕໍ່
const cats = require('./categories');

const MISMATCH_MS = Number(process.env.MISMATCH_MS) || 1300;
const SIZES = [4, 6, 8, 10, 12, 16, 20];

const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const defaults = () => ({ category: 'animals', size: 6 });

function getMeta() {
  return {
    id: 'memory',
    name: 'ເກມເປີດພາບ',
    icon: '🃏',
    description: 'ປ່ຽນກັນເປີດໄພ່ຫາຄູ່ທີ່ຄືກັນ ໃຜໄດ້ຄູ່ຫຼາຍສຸດຊະນະ',
    minPlayers: 1,
    maxPlayers: 6,
    settings: [
      { key: 'category', label: 'ໝວດໝູ່', options: cats.list().map((c) => ({ value: c.id, label: `${c.icon} ${c.name}` })) },
      { key: 'size', label: 'ຂະໜາດກະດານ', options: SIZES.map((n) => ({ value: n, label: `${n}×${n} (${(n * n) / 2} ຄູ່)` })) },
    ],
    defaults: defaults(),
  };
}

function validate(s) {
  const out = { ...defaults(), ...s };
  out.size = Number(out.size);
  if (!SIZES.includes(out.size)) return { error: 'ຂະໜາດບໍ່ຖືກຕ້ອງ' };
  if (!cats.get(out.category)) return { error: 'ບໍ່ມີໝວດໝູ່ນີ້' };
  return { settings: { category: out.category, size: out.size } };
}

// ແຈ້ງເຕືອນຕອນຮູບບໍ່ພໍ
function warning(s) {
  const need = (s.size * s.size) / 2;
  const have = cats.available(s.category);
  if (have >= need) return null;
  return `ໝວດນີ້ມີ ${have} ຮູບ ແຕ່ກະດານນີ້ຕ້ອງການ ${need} ຮູບ — ຂາດ ${need - have} ຮູບ (ລະບົບຈະໃຊ້ຮູບຊ້ຳແທນ)`;
}

// ເລືອກຮູບ: ຮູບຈິງໃນໂຟນເດີກ່ອນ ແລ້ວຈຶ່ງ emoji; ຖ້າບໍ່ພໍ ແຈກຮູບຊ້ຳໃຫ້ທົ່ວ
function buildItems(category, pairs) {
  const p = cats.pool(category);
  const unique = [...shuffle(p.imgs), ...shuffle(p.emoji).map((e) => ({ e }))].slice(0, pairs);
  if (!unique.length) throw new Error('ໝວດນີ້ບໍ່ມີຮູບເລີຍ');
  const base = Math.floor(pairs / unique.length);
  const rem = pairs % unique.length;
  return shuffle(unique).map((it, i) => ({ ...it, pairs: Math.max(1, base) + (i < rem && base >= 1 ? 1 : 0) }));
}

class MemoryGame {
  constructor(ctx) {
    this.ctx = ctx;
    this.n = ctx.settings.size;
    this.total = this.n * this.n;
    this.pairs = this.total / 2;
    this.items = buildItems(ctx.settings.category, this.pairs);
    const deck = [];
    this.items.forEach((it, idx) => { for (let k = 0; k < it.pairs * 2; k++) deck.push(idx); });
    this.cards = shuffle(deck);
    this.revealed = new Array(this.total).fill(false);
    this.owner = new Array(this.total).fill(-1);
    this.order = ctx.playerIds.slice();
    this.scores = this.order.map(() => 0);
    this.moves = this.order.map(() => 0);
    this.turn = 0;
    this.flips = [];
    this.lock = false;
    this.matched = 0;
    this.over = false;
    this.startedAt = 0;
    this.elapsedMs = 0;
    this.gid = Math.random().toString(36).slice(2, 8);
  }

  seatOf(id) { return this.order.indexOf(id); }

  nextTurn() {
    const len = this.order.length;
    for (let i = 1; i <= len; i++) {
      const s = (this.turn + i) % len;
      if (this.ctx.isConnected(this.order[s])) { this.turn = s; return; }
    }
  }

  // ຍົກເລີກໃບທີ່ເປີດຄ້າງຢູ່ (ໃບດຽວ) ແລ້ວຂ້າມຄິວ
  forceNext() {
    if (this.lock || this.over) return;
    if (this.flips.length === 1) { this.revealed[this.flips[0]] = false; this.flips = []; }
    this.nextTurn();
  }

  handle(pid, action, { isHost } = {}) {
    if (this.over) return;
    if (action.type === 'skip') {
      if (isHost) { this.forceNext(); this.ctx.changed(); }
      return;
    }
    if (action.type !== 'flip' || this.lock) return;
    if (this.order[this.turn] !== pid) return;
    const i = action.index;
    if (!Number.isInteger(i) || i < 0 || i >= this.total) return;
    if (this.revealed[i] || this.owner[i] >= 0) return;

    this.revealed[i] = true;
    if (!this.startedAt) this.startedAt = Date.now();
    this.flips.push(i);
    if (this.flips.length === 2) {
      const [a, b] = this.flips;
      this.moves[this.turn]++;
      if (this.cards[a] === this.cards[b]) {
        this.owner[a] = this.owner[b] = this.turn;
        this.scores[this.turn]++;
        this.matched++;
        this.flips = [];
        if (this.matched === this.pairs) { this.over = true; this.elapsedMs = Date.now() - this.startedAt; }
      } else {
        this.lock = true;
        this.ctx.schedule(MISMATCH_MS, () => {
          this.revealed[a] = this.revealed[b] = false;
          this.flips = [];
          this.lock = false;
          this.nextTurn();
          this.ctx.changed();
        });
      }
    }
    this.ctx.changed();
  }

  // ຜູ້ຫຼິ້ນເຂົ້າ/ອອກ: ຖ້າຄິວຂອງຄົນທີ່ຫຼຸດ ໃຫ້ຂ້າມໄປຄົນຕໍ່ໄປ
  playerStatus() {
    if (this.over || this.lock) return;
    if (!this.ctx.isConnected(this.order[this.turn])) { this.forceNext(); this.ctx.changed(); }
  }

  view() {
    return {
      game: 'memory',
      gid: this.gid,
      n: this.n,
      items: this.items.map((it) => ({ e: it.e, i: it.img, d: it.pairs > 1 ? 1 : 0 })),
      cards: this.cards.map((c, k) => (this.revealed[k] ? c : -1)),
      owner: this.owner,
      order: this.order,
      turn: this.order[this.turn],
      scores: this.scores,
      moves: this.moves,
      lock: this.lock,
      mismatch: this.lock ? this.flips : [],
      over: this.over,
      pairs: this.pairs,
      matched: this.matched,
      elapsedMs: this.startedAt ? (this.over ? this.elapsedMs : Date.now() - this.startedAt) : 0,
      startedAt: this.startedAt || 0,
      started: this.startedAt > 0,
    };
  }
}

module.exports = {
  getMeta,
  defaults,
  validate,
  warning,
  create: (ctx) => new MemoryGame(ctx),
};
