// UI ຂອງເກມເປີດພາບ — ລົງທະບຽນເປັນ GameUI.memory
// ແຕ່ລະເກມມີ class ຂອງຕົນ: constructor(root, api), update(room), destroy()
(() => {
  'use strict';
  const { h, toast } = window.U;
  const DEV = /[?&]dev=1/.test(location.search); // ?dev=1 → ສະແດງຈຸດແດງໃສ່ຮູບທີ່ຊ້ຳ (ເພາະຮູບບໍ່ພໍ)

  class MemoryUI {
    constructor(root, api) {
      this.api = api;
      this.gid = null;
      this.n = 0;
      this.cards = [];
      this.faces = [];
      this.g = null;
      this.room = null;
      this.hideOver = false;
      this.timerId = null;
      this.soundContext = null;
      this.localStartedAt = 0;
      this.localElapsedMs = 0;

      this.side = h('aside', { class: 'mem-side panel' });
      this.banner = h('div', { class: 'mem-banner' });
      this.board = h('div', { class: 'board' });
      this.wrap = h('div', { class: 'board-wrap' }, this.board);
      this.over = h('div', { class: 'overlay hidden' });
      this.stage = h('div', { class: 'mem-stage' }, this.banner, this.wrap, this.over);
      this.el = h('div', { class: 'mem' }, this.side, this.stage);
      root.append(this.el);

      this.board.addEventListener('click', (e) => {
        const c = e.target.closest('.card');
        if (c) this.click(Number(c.dataset.i));
      });
      this.onResize = () => this.fit();
      window.addEventListener('resize', this.onResize);
    }

    click(i) {
      const g = this.g;
      if (!g || g.over || g.lock || g.cards[i] >= 0) return;
      if (g.turn !== this.room.me) { toast('ຍັງບໍ່ເຖິງຮອບຂອງເຈົ້າ'); return; }
      if (g.order.length === 1 && !this.localStartedAt) {
        this.localStartedAt = Date.now();
        if (!this.timerId) this.timerId = setInterval(() => this.syncSide(this.room, this.g), 100);
      }
      this.api.send('act', { action: { type: 'flip', index: i } });
    }

    build(g) {
      this.gid = g.gid;
      this.n = g.n;
      this.hideOver = false;
      this.cards = [];
      this.faces = new Array(g.n * g.n).fill(-2);
      const frag = document.createDocumentFragment();
      for (let i = 0; i < g.n * g.n; i++) {
        const front = h('div', { class: 'face front' });
        const el = h('button', { class: 'card', type: 'button', 'data-i': i, 'aria-label': 'ໃບໄພ່' },
          h('div', { class: 'inner' }, h('div', { class: 'face back' }), front));
        this.cards.push({ el, front });
        frag.append(el);
      }
      this.board.replaceChildren(frag);
      this.board.style.setProperty('--n', g.n);
      this.fit();
    }

    // ປັບຂະໜາດກະດານໃຫ້ພໍດີໜ້າຈໍ
    fit() {
      const n = this.n;
      const w = this.wrap.clientWidth;
      if (!n || !w) return;
      const top = this.wrap.getBoundingClientRect().top + window.scrollY;
      const availH = Math.max(260, window.innerHeight - (top - window.scrollY) - 12);
      const side = Math.floor(Math.min(w, availH));
      const gap = n >= 16 ? 1 : n >= 10 ? 2 : n >= 8 ? 4 : 8;
      const cell = Math.max(8, Math.floor((side - gap * (n - 1)) / n));
      this.board.style.setProperty('--cell', `${cell}px`);
      this.board.style.setProperty('--gap', `${gap}px`);
    }

    renderFace(front, item) {
      front.replaceChildren(item.i
        ? h('img', { src: item.i, alt: '', draggable: 'false' })
        : h('span', { class: 'emo' }, item.e));
      if (DEV && item.d) front.append(h('i', { class: 'dupmark', title: 'ຮູບຊ້ຳ (ຮູບບໍ່ພໍ)' }));
    }

    update(room) {
      const g = room.game;
      const prevTurn = this.g && this.g.turn;
      this.room = room;
      this.g = g;
      if (g.over && this.localStartedAt && !this.localElapsedMs) this.localElapsedMs = Date.now() - this.localStartedAt;
      if (g.gid !== this.gid) this.build(g);
      this.syncBoard(room, g);
      this.syncSide(room, g);
      this.syncBanner(room, g);
      this.syncOver(room, g);
      if ((g.started || this.localStartedAt) && !g.over && !this.timerId) this.timerId = setInterval(() => this.syncSide(this.room, this.g), 100);
      if ((!g.started || g.over) && this.timerId) { clearInterval(this.timerId); this.timerId = null; }
      const previous = this.previousCards || [];
      const newlyOpened = g.cards.map((v, i) => v >= 0 && (previous[i] == null || previous[i] < 0) ? i : -1).filter(i => i >= 0);
      this.pendingSoundFlips ||= [];
      this.pendingSoundFlips.push(...newlyOpened);
      if (this.pendingSoundFlips.length >= 2) {
        const [a, b] = this.pendingSoundFlips;
        this.playTone(g.cards[a] === g.cards[b]);
        this.pendingSoundFlips = [];
      }
      this.previousCards = g.cards.slice();
      if (!g.over && g.turn === room.me && prevTurn !== room.me) { try { navigator.vibrate && navigator.vibrate(60); } catch { /* */ } }
    }

    playTone(correct) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.soundContext ||= new Ctx();
        const ctx = this.soundContext; if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = correct ? 740 : 220;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.23);
      } catch { /* ອຸປະກອນບໍ່ຮອງຮັບສຽງ */ }
    }

    ownerColor(room, g, seat) {
      const p = room.players.find((x) => x.id === g.order[seat]);
      return p ? p.color : '#888';
    }

    syncBoard(room, g) {
      const colors = g.order.map((_, s) => this.ownerColor(room, g, s));
      const miss = new Set(g.mismatch);
      for (let k = 0; k < this.cards.length; k++) {
        const c = this.cards[k];
        const v = g.cards[k];
        if (v >= 0 && this.faces[k] !== v) { this.faces[k] = v; this.renderFace(c.front, g.items[v]); }
        c.el.classList.toggle('up', v >= 0);
        const own = g.owner[k];
        c.el.classList.toggle('matched', own >= 0);
        c.el.classList.toggle('miss', miss.has(k));
        if (own >= 0) c.el.style.setProperty('--own', colors[own]);
      }
    }

    playerOf(room, id) {
      return room.players.find((p) => p.id === id) || { name: '—', color: '#888', avatar: '👤', connected: false };
    }

    syncSide(room, g) {
      const rows = g.order.map((id, seat) => {
        const p = this.playerOf(room, id);
        const off = !p.connected || p.gone;
        return h('div', { class: `prow${g.turn === id && !g.over ? ' turn' : ''}${off ? ' off' : ''}` },
          h('span', { class: 'av', style: { background: p.color } }, p.avatar),
          h('span', { class: 'pname' }, p.name, id === room.me ? h('em', {}, ' (ເຈົ້າ)') : '', off ? h('small', {}, p.gone ? ' ອອກແລ້ວ' : ' ຫຼຸດ') : ''),
          h('span', { class: 'score', title: `ເປີດ ${g.moves[seat]} ຮອບ` }, g.scores[seat]));
      });
      this.side.replaceChildren(
        h('h3', {}, 'ຄະແນນ'),
        g.order.length === 1 ? h('div', { class: 'left timer' }, `⏱ ${(((g.over ? (this.localElapsedMs || g.elapsedMs) : (this.localStartedAt ? Date.now() - this.localStartedAt : 0))) / 1000).toFixed(1)} ວິນາທີ`) : null,
        ...rows,
        h('div', { class: 'left' }, `ຄູ່ທີ່ເຫຼືອ: ${g.pairs - g.matched} / ${g.pairs}`));
    }

    syncBanner(room, g) {
      const mine = g.turn === room.me;
      let text; let cls = 'mem-banner';
      if (g.over) { text = '🏁 ຈົບເກມແລ້ວ!'; cls += ' done'; }
      else if (mine) { text = '🎯 ຮອບຂອງເຈົ້າ! ເປີດ 2 ໃບຫາຄູ່ທີ່ຄືກັນ'; cls += ' mine'; }
      else text = `⏳ ຮອບຂອງ ${this.playerOf(room, g.turn).name}`;
      this.banner.className = cls;
      this.banner.textContent = text;
      document.title = mine && !g.over ? '🎯 ຮອບຂອງເຈົ້າ! · Game Hub' : 'Game Hub · ຫຼິ້ນເກມກັບໝູ່';
    }

    syncOver(room, g) {
      if (!g.over || this.hideOver) { this.over.classList.add('hidden'); return; }
      const ranked = g.order.map((id, s) => ({ id, score: g.scores[s], moves: g.moves[s] })).sort((a, b) => b.score - a.score);
      const top = ranked[0].score;
      const medal = ['🥇', '🥈', '🥉'];
      const isHost = room.hostId === room.me;
      this.over.className = 'overlay';
      this.over.replaceChildren(h('div', { class: 'modal panel' },
        h('h2', {}, ranked.filter((r) => r.score === top).length > 1 ? '🤝 ເສມີກັນ!' : '🏆 ມີຜູ້ຊະນະແລ້ວ!'),
        g.order.length === 1 ? this.soloResult(room, g) : null,
        h('ol', { class: 'rank' }, ranked.map((r, i) => {
          const p = this.playerOf(room, r.id);
          return h('li', { class: r.score === top ? 'win' : '' },
            h('span', { class: 'medal' }, r.score === top ? '🏆' : (medal[i] || `${i + 1}.`)),
            h('span', { class: 'av', style: { background: p.color } }, p.avatar),
            h('span', { class: 'pname' }, p.name), h('b', {}, `${r.score} ຄູ່`));
        })),
        isHost
          ? h('div', { class: 'row' },
            h('button', { class: 'btn primary', onclick: () => this.api.send('again') }, '🔁 ຫຼິ້ນອີກຄັ້ງ'),
            h('button', { class: 'btn', onclick: () => this.api.send('lobby') }, '⚙️ ປ່ຽນການຕັ້ງຄ່າ'))
          : h('p', { class: 'muted' }, 'ລໍຖ້າຫົວໜ້າຫ້ອງເລືອກຫຼິ້ນຕໍ່…'),
        h('button', { class: 'btn ghost', onclick: () => { this.hideOver = true; this.over.classList.add('hidden'); } }, 'ເບິ່ງກະດານ')));
    }

    soloResult(room, g) {
      const elapsed = this.localElapsedMs || g.elapsedMs;
      const key = `gh.record.${room.settings.category}.${g.n}`;
      let best = Number(localStorage.getItem(key)) || 0;
      if (this.savedGid !== g.gid) {
        if (!best || elapsed < best) { best = elapsed; localStorage.setItem(key, String(best)); this.newRecordGid = g.gid; }
        this.savedGid = g.gid;
      }
      return h('div', { class: 'solo-result' },
        h('p', {}, `⏱ ເວລາຮອບນີ້: ${(elapsed / 1000).toFixed(1)} ວິນາທີ`),
        h('p', {}, `🏆 ສະຖິຕິດີສຸດ (${g.n}×${g.n}): ${(best / 1000).toFixed(1)} ວິນາທີ${this.newRecordGid === g.gid ? ' · ສະຖິຕິໃໝ່!' : ''}`));
    }

    destroy() {
      if (this.timerId) clearInterval(this.timerId);
      if (this.soundContext) this.soundContext.close();
      window.removeEventListener('resize', this.onResize);
      this.el.remove();
      document.title = 'Game Hub · ຫຼິ້ນເກມກັບໝູ່';
    }
  }

  window.GameUI.memory = MemoryUI;
})();
