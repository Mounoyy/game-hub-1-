// ໂຕຫຼັກຂອງໜ້າເວັບ: ໜ້າຫຼັກ → ຫ້ອງລໍຖ້າ (lobby) → ໜ້າເກມ
(() => {
  'use strict';
  const { h, store, toast } = window.U;
  const app = document.getElementById('app');
  const connEl = document.getElementById('conn');

  const S = { games: [], code: null, token: null, room: null, es: null, screen: null, gameUI: null, gid: null, lobbySig: '' };

  // ---------- ເຄືອຂ່າຍ ----------
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let j = {};
    try { j = await r.json(); } catch { /* */ }
    if (!r.ok) throw new Error(j.error || 'ເກີດຂໍ້ຜິດພາດ');
    return j;
  }

  function send(type, extra) {
    return post(`/api/rooms/${S.code}/act`, { token: S.token, type, ...extra }).catch((e) => toast(e.message));
  }

  async function loadGames() {
    try { S.games = (await (await fetch('/api/games')).json()).games; } catch { /* */ }
  }

  async function enter(code, name, create) {
    name = (name || '').trim();
    if (!name) { toast('ໃສ່ຊື່ຂອງເຈົ້າກ່ອນ'); return; }
    try {
      const saved = code && store.get(`gh.s.${code}`);
      const j = create
        ? await post('/api/rooms', { name })
        : await post(`/api/rooms/${code}/join`, { name, token: saved || undefined });
      S.code = j.code; S.token = j.token;
      store.set(`gh.s.${j.code}`, j.token);
      store.set('gh.name', name);
      history.replaceState(null, '', `?room=${j.code}`);
      await loadGames();
      connect();
    } catch (e) { toast(e.message); }
  }

  function connect() {
    closeStream();
    const es = new EventSource(`/api/rooms/${S.code}/events?token=${S.token}`);
    S.es = es;
    es.addEventListener('room', (e) => {
      connEl.classList.add('hidden');
      S.room = JSON.parse(e.data);
      render();
    });
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) exitRoom('ຫ້ອງນີ້ບໍ່ມີແລ້ວ ຫຼື ເຈົ້າຖືກເຊີນອອກ');
      else connEl.classList.remove('hidden');
    };
  }

  function closeStream() { if (S.es) { S.es.close(); S.es = null; } }

  function exitRoom(msg) {
    closeStream();
    if (S.code) store.del(`gh.s.${S.code}`);
    S.code = S.token = S.room = null;
    connEl.classList.add('hidden');
    history.replaceState(null, '', '/');
    if (msg) toast(msg);
    render();
  }

  async function leave() {
    if (S.code && S.token) await send('leave');
    exitRoom();
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('ຄັດລອກແລ້ວ ✅'); } catch { window.prompt('ຄັດລອກລິ້ງນີ້:', text); }
  }

  // ---------- ສະແດງໜ້າ ----------
  function setScreen(name, build) {
    if (S.screen !== name) {
      destroyGame();
      app.replaceChildren(build());
      S.screen = name;
      return true;
    }
    return false;
  }

  function destroyGame() {
    if (S.gameUI) { S.gameUI.destroy(); S.gameUI = null; S.gid = null; }
  }

  function render() {
    if (!S.room) return renderHome();
    if (S.room.phase === 'lobby') return renderLobby(S.room);
    return renderGame(S.room);
  }

  function renderHome() {
    S.screen = null;
    destroyGame();
    const urlCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
    const nameIn = h('input', { class: 'input', maxlength: 16, placeholder: 'ຊື່ຂອງເຈົ້າ', value: store.get('gh.name') || '', autocomplete: 'nickname' });
    const codeIn = h('input', { class: 'input code', maxlength: 4, placeholder: 'ລະຫັດຫ້ອງ', value: urlCode, autocapitalize: 'characters' });
    codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    const join = () => (codeIn.value.length === 4 ? enter(codeIn.value, nameIn.value, false) : toast('ລະຫັດຫ້ອງມີ 4 ໂຕ'));
    codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

    app.replaceChildren(h('main', { class: 'home' },
      h('div', { class: 'logo' }, '🎮'),
      h('h1', {}, 'Game Hub'),
      h('p', { class: 'muted' }, 'ຫຼິ້ນເກມກັບໝູ່ແບບອອນລາຍ ແຕ່ລະຄົນຢູ່ຄົນລະເຄື່ອງ'),
      h('div', { class: 'panel stack' },
        h('label', { class: 'lbl' }, 'ຊື່ຂອງເຈົ້າ'), nameIn,
        h('button', { class: 'btn primary big', onclick: () => enter(null, nameIn.value, true) }, '✨ ສ້າງຫ້ອງໃໝ່'),
        h('div', { class: 'or' }, 'ຫຼື ເຂົ້າຫ້ອງຂອງໝູ່'),
        h('div', { class: 'row' }, codeIn, h('button', { class: 'btn big', onclick: join }, 'ເຂົ້າຫ້ອງ'))),
      S.games.length ? h('div', { class: 'chips' }, S.games.map((g) => h('span', { class: 'chip' }, `${g.icon} ${g.name}`)), h('span', { class: 'chip soon' }, '➕ ເກມໃໝ່ເລັ໊ວໆນີ້')) : null));
    if (urlCode && store.get(`gh.s.${urlCode}`) && store.get('gh.name')) enter(urlCode, store.get('gh.name'), false); // ກັບເຂົ້າຫ້ອງເກົ່າອັດຕະໂນມັດ
  }

  function playerRow(r, p, isHost) {
    return h('li', { class: p.connected ? '' : 'off' },
      h('span', { class: 'av', style: { background: p.color } }, p.avatar),
      h('span', { class: 'pname' }, p.name, p.id === r.me ? h('em', {}, ' (ເຈົ້າ)') : ''),
      p.id === r.hostId ? h('span', { class: 'tag' }, '👑 ຫົວໜ້າ') : null,
      p.connected ? null : h('span', { class: 'tag dim' }, 'ຫຼຸດ'),
      isHost && p.id !== r.me ? h('button', { class: 'x', title: 'ເຊີນອອກ', onclick: () => send('kick', { id: p.id }) }, '✕') : null);
  }

  function renderLobby(r) {
    const sig = JSON.stringify([r.players, r.settings, r.warning, r.hostId, r.me, r.gameId, S.games.length]);
    if (S.screen === 'lobby' && sig === S.lobbySig) return;
    S.lobbySig = sig;
    destroyGame();
    S.screen = 'lobby';
    const isHost = r.hostId === r.me;
    const meta = S.games.find((g) => g.id === r.gameId) || { settings: [], name: '', icon: '', maxPlayers: 6, minPlayers: 1 };
    const link = `${location.origin}/?room=${r.code}`;
    const live = r.players.filter((p) => p.connected).length;

    const settings = meta.settings.map((s) => {
      const cur = s.options.find((o) => String(o.value) === String(r.settings[s.key]));
      return h('label', { class: 'field' }, h('span', {}, s.label),
        isHost
          ? h('select', { class: 'input', onchange: (e) => { const o = s.options.find((x) => String(x.value) === e.target.value); send('settings', { settings: { [s.key]: o.value } }); } },
            s.options.map((o) => h('option', { value: o.value, selected: String(o.value) === String(r.settings[s.key]) }, o.label)))
          : h('b', {}, cur ? cur.label : '—'));
    });

    app.replaceChildren(h('main', { class: 'lobby' },
      h('div', { class: 'top' },
        h('div', {}, h('div', { class: 'muted small' }, 'ລະຫັດຫ້ອງ'), h('div', { class: 'roomcode', onclick: () => copy(r.code) }, r.code)),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => copy(link) }, '🔗 ຄັດລອກລິ້ງເຊີນໝູ່'),
          h('button', { class: 'btn ghost', onclick: leave }, 'ອອກ'))),
      h('div', { class: 'cols' },
        h('section', { class: 'panel' },
          h('h3', {}, `ຜູ້ຫຼິ້ນ (${r.players.length}/${meta.maxPlayers})`),
          h('ul', { class: 'plist' }, r.players.map((p) => playerRow(r, p, isHost)))),
        h('section', { class: 'panel' },
          h('h3', {}, `${meta.icon} ${meta.name}`),
          S.games.length > 1 && isHost
            ? h('div', { class: 'chips' }, S.games.map((g) => h('button', { class: `chip btnchip${g.id === r.gameId ? ' on' : ''}`, onclick: () => send('game', { gameId: g.id }) }, `${g.icon} ${g.name}`)))
            : h('p', { class: 'muted small' }, meta.description),
          h('div', { class: 'stack' }, settings),
          r.warning ? h('div', { class: 'warn' }, `⚠️ ${r.warning}`) : null,
          isHost
            ? h('button', { class: 'btn primary big', disabled: live < meta.minPlayers, onclick: () => send('start') }, '▶ ເລີ່ມເກມ')
            : h('p', { class: 'muted center' }, '⏳ ລໍຖ້າຫົວໜ້າຫ້ອງເລີ່ມເກມ…')))));
  }

  function renderGame(r) {
    const isHost = r.hostId === r.me;
    const fresh = setScreen('game', () => {
      S.gameSlot = h('div', { class: 'gameslot' });
      S.topbar = h('header', { class: 'topbar' });
      return h('div', { class: 'gamewrap' }, S.topbar, S.gameSlot);
    });
    S.topbar.replaceChildren(...[
      h('strong', { class: 'brand' }, '🎮 Game Hub'),
      h('span', { class: 'chip', onclick: () => copy(`${location.origin}/?room=${r.code}`), title: 'ຄັດລອກລິ້ງເຊີນ' }, `ຫ້ອງ ${r.code}`),
      h('span', { class: 'spacer' }),
      isHost && !r.game.over ? h('button', { class: 'btn small', title: 'ຂ້າມຄິວຄົນທີ່ຄ້າງ', onclick: () => send('act', { action: { type: 'skip' } }) }, '⏭ ຂ້າມຄິວ') : null,
      isHost ? h('button', { class: 'btn small', onclick: () => { if (confirm('ກັບໄປຫ້ອງລໍຖ້າ? ເກມປັດຈຸບັນຈະຢຸດ')) send('lobby'); } }, '⚙️ ຫ້ອງລໍຖ້າ') : null,
      h('button', { class: 'btn small ghost', onclick: () => { if (confirm('ອອກຈາກຫ້ອງ?')) leave(); } }, 'ອອກ')].filter(Boolean));
    if (fresh || !S.gameUI) {
      const UI = window.GameUI[r.game.game];
      if (!UI) { toast('ບໍ່ພົບໜ້າຈໍຂອງເກມນີ້'); return; }
      S.gameUI = new UI(S.gameSlot, { send });
    }
    S.gameUI.update(r);
  }

  function beginSolo() {
    const n = S.soloOptions.size, pairs = n*n/2;
    fetch(`/api/memory/solo?category=${encodeURIComponent(S.soloOptions.category)}&pairs=${pairs}`).then(r => r.json()).then(data => { S.soloDeck=data.deck; S.soloItems=data.items; S.soloFlips=[]; S.soloMatched=new Set(); S.soloStart=Date.now(); render(); }).catch(() => toast('ເລີ່ມເກມບໍ່ສຳເລັດ'));
  }

  function renderSoloGame(r) {
    if (!S.soloDeck) { S.screen='solo-loading'; app.replaceChildren(h('main',{class:'home'},'ກຳລັງກຽມເກມ…')); return; }
    if (!S.soloTick) S.soloTick=setInterval(()=>{ if(S.soloStart&&!S.soloMatched?.size===false) render(); },1000);
    S.screen='solo'; const n=S.soloOptions.size;
    const cards=S.soloDeck.map((v,i)=>h('button',{class:`card${S.soloMatched.has(i)||S.soloFlips.includes(i)?' up':''}${S.soloMatched.has(i)?' matched':''}`,style:{'--cell':'min(12vw,70px)'},onclick:()=>{if(S.soloFlips.length>=2||S.soloMatched.has(i)||S.soloFlips.includes(i))return; S.soloFlips.push(i); render(); if(S.soloFlips.length===2){const [a,b]=S.soloFlips;if(S.soloDeck[a]===S.soloDeck[b]){S.soloMatched.add(a);S.soloMatched.add(b);S.soloFlips=[];}setTimeout(()=>{S.soloFlips=[];render();},800);}}}, h('div',{class:'inner'},h('div',{class:'face back'}),h('div',{class:'face front'},S.soloItems[v].i?h('img',{src:S.soloItems[v].i}):S.soloItems[v].e))));
    const elapsed=Math.floor((Date.now()-S.soloStart)/1000), key=`gh.best.${S.soloOptions.category}.${n}`;
    if(S.soloMatched.size===n*n && !S.soloFinished){S.soloFinished=true;clearInterval(S.soloTick);S.soloTick=null;const old=Number(localStorage.getItem(key))||0;if(!old||elapsed<old)localStorage.setItem(key,String(elapsed));}
    const best=Number(localStorage.getItem(key))||0;
    app.replaceChildren(h('main',{class:'solo-board'},h('div',{class:'row solo-head'},h('h2',{},`⏱ ${elapsed} ວິນາທີ`),h('span',{class:'chip'},`🏆 ສະຖິຕິ ${best||'—'} ວິນາທີ`),h('button',{class:'btn',onclick:()=>{clearInterval(S.soloTick);S.soloTick=null;S.soloDeck=null;S.soloFinished=false;S.soloSetup=true;S.room.game.gid='solo-config';render();}},'⚙️ ຕັ້ງຄ່າ')),S.soloFinished?h('h2',{class:'solo-win'},'🎉 ສຳເລັດ!'):null,h('div',{class:'board',style:{'--n':n,'--cell':'min(7vw,64px)','--gap':'5px'}},...cards),h('section',{class:'panel solo-scores'},h('h3',{},'🏆 ສະຖິຕິດີສຸດ'),...(S.games.find(g=>g.id==='memory').settings.find(x=>x.key==='category').options).map(o=>h('div',{class:'prow'},h('span',{class:'pname'},o.label),...[4,6,8,10,12,16,20].map(sz=>h('span',{class:'chip'},`${sz}×${sz}: ${Number(localStorage.getItem(`gh.best.${o.value}.${sz}`))||'—'}`)))))));
  }

  // ---------- ເລີ່ມຕົ້ນ ----------
  loadGames().then(render);
})();
