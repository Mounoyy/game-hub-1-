'use strict';
// ໝວດໝູ່ຂອງເກມເປີດພາບ.
// - emoji: ລາຍຊື່ emoji ໃນໂຄດ (ໃຊ້ໄປກ່ອນ)
// - ຮູບຈິງ: ເອົາໄຟລ໌ຮູບໄປວາງໃນ public/images/<id>/ ລະບົບຈະເຫັນເອງ (ບໍ່ຕ້ອງແກ້ໂຄດ)
// - ໝວດໃໝ່: ສ້າງໂຟນເດີໃໝ່ໃນ public/images/ ກໍຈະກາຍເປັນໝວດໃໝ່ເອງ (ໃສ່ _meta.json {"name":"..","icon":".."} ໄດ້)
const fs = require('fs');
const path = require('path');

const IMG_DIR = path.join(__dirname, '..', '..', 'public', 'images');
const IMG_EXT = /\.(png|jpe?g|webp|gif|svg|avif)$/i;

// ເກັບສະເພາະ emoji ທີ່ສະແດງເປັນຮູບສີໂດຍອັດຕະໂນມັດ (ຕັດຕົວທີ່ອາດສະແດງເປັນຕົວໜັງສືອອກ)
const emo = (s) => Array.from(new Set(Array.from(s).filter((ch) => /\p{Emoji_Presentation}/u.test(ch))));

const BASE = [
  { id: 'animals', name: 'ສັດ', icon: '🐶', emoji: emo(
    '🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🐤🦆🦅🦉🦇🐺🐗🐴🦄🐝🐛🦋🐌🐞🐜🦟🦗🦂🐢🐍🦎🦖🦕🐙🦑🦐🦞🦀🐡🐠🐟🐬🐳🐋🦈🐊🐅🐆🦓🦍🦧🐘🦛🦏🐪🐫🦒🦘🐃🐂🐄🐎🐖🐏🐑🦙🐐🦌🐕🐩🦮🐈🐓🦃🦚🦜🦢🦩🐇🦝🦨🦡🦦🦥🐁🐀🦔🐉🐲') },
  { id: 'fruits', name: 'ໝາກໄມ້ ແລະ ຜັກ', icon: '🍎', emoji: emo(
    '🍏🍎🍐🍊🍋🍌🍉🍇🍓🍈🍒🍑🥭🍍🥥🥝🍅🍆🥑🥦🥬🥒🌽🥕🧄🧅🥔🍠🍄🥜🌰') },
  { id: 'food', name: 'ອາຫານ ແລະ ເຄື່ອງດື່ມ', icon: '🍔', emoji: emo(
    '🍞🥐🥖🥨🥯🥞🧇🧀🍖🍗🥩🥓🍔🍟🍕🌭🥪🌮🌯🥙🧆🥚🍳🥘🍲🥣🥗🍿🧈🧂🥫🍱🍘🍙🍚🍛🍜🍝🍢🍣🍤🍥🥮🍡🥟🥠🥡🦪🍦🍧🍨🍩🍪🎂🍰🧁🥧🍫🍬🍭🍮🍯🍼🥛🍵🍶🍾🍷🍸🍹🍺🍻🥂🥃🧃🧉🥤') },
  { id: 'vehicles', name: 'ພາຫະນະ', icon: '🚗', emoji: emo(
    '🚗🚕🚙🚌🚎🚓🚑🚒🚐🚚🚛🚜🛵🚲🛴🛹🛼🚂🚃🚄🚅🚆🚇🚈🚊🚝🚞🚋🚍🚔🚘🚖🚡🚠🚟🚁🛸🚀🛶🚤🚢🛺🛻🛷🦽🦼') },
  { id: 'sports', name: 'ກິລາ ແລະ ບັນເທີງ', icon: '⚽', emoji: emo(
    '⚽🏀🏈⚾🥎🎾🏐🏉🥏🎱🏓🏸🏒🏑🥍🏏🥅⛳🏹🎣🥊🥋🎽🥌🎿🏂🎯🎮🎲🧩🎨🎭🎸🎹🥁🎺🎻🎷🎤🎧🎬🎳🪁🏃🏄🏊🚴🏇🤺🤸🤼🤽🤾🤹🧘🎪🎡🎢🎠') },
  { id: 'nature', name: 'ທຳມະຊາດ ແລະ ທ້ອງຟ້າ', icon: '🌸', emoji: emo(
    '🌸💮🌹🥀🌺🌻🌼🌷🌱🌲🌳🌴🌵🌾🌿🍀🍁🍂🍃🐚🌍🌎🌏🌕🌖🌗🌘🌑🌒🌓🌔🌙🌛🌜🌝🌞⭐🌟🌠⛅⛈☔⚡⛄🔥💧🌊🌋🗻🌅🌄🌃🌌💫✨🪐🌈☁') },
  { id: 'faces', name: 'ໜ້າຕາ ແລະ ອາລົມ', icon: '😀', emoji: emo(
    '😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😗😚😙😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬🤥😌😔😪🤤😴😷🤒🤕🤢🤮🤧🥵🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁😮😯😲😳🥺😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬😈👿💀👻👽🤖💩😺😸😹😻😼😽🙀😿😾🤡👹👺🎃') },
  { id: 'objects', name: 'ເຄື່ອງໃຊ້', icon: '💡', emoji: emo(
    '⌚📱💻💽💾📷📺📻📞🔋🔌💡🔦🧯💰💎🔧🔨🔩🧲🔑🔒🔔📌📎📏🧪🧫🧬🔬🔭📡💊🩸🩹🧸🎁🎈🎀🎊🎉📚📖📝🎒👓👑💍👜👛🎩🧢👟👠👕👖🧥🧦🧤🧣⏰⌛🧭🧳🌂🛒🚪🪑🚽🚿🛁🧴🧷🧹🧺🧻🧼🧽🪣🪒🧿🪀🔮🎻📸📹💿📀🔍🔎📮📦✏📅📆🗝') },
  { id: 'places', name: 'ສະຖານທີ່', icon: '🏠', emoji: emo(
    '🏠🏡🏢🏣🏤🏥🏦🏨🏩🏪🏫🏬🏭🏯🏰💒🗼🗽⛪🕌🛕🕍⛩🕋⛲⛺🌁🌆🌇🌉🎠🎡🎢🎪🚏🗿🏟🏗🏘🏚') },
  { id: 'symbols', name: 'ສີ ແລະ ຮູບຮ່າງ', icon: '🔷', emoji: emo(
    '🧡💛💚💙💜🖤🤍🤎💔💕💖💗💘💝🔴🟠🟡🟢🔵🟣⚫⚪🟤🔺🔻🔷🔶🔸🔹🔳🔲⬛⬜🟥🟧🟨🟩🟦🟪🟫♈♉♊♋♌♍♎♏♐♑♒♓⛎🆒🆕🆓🆙🆗🔰♻✅❌❓❗💯🔥💤') },
  { id: 'body', name: 'ມື ແລະ ຮ່າງກາຍ', icon: '✋', emoji: emo(
    '👋🤚✋🖖👌🤏🤞🤟🤘🤙👈👉👆👇👍👎✊👊🤛🤜👏🙌👐🤲🤝🙏💪🦾🦵🦶👂🦻👃🧠🦷🦴👀👅👄👶🧒👦👧🧑👨👩🧓👴👵🧔👮🕵💂👷🤴👸🧙🧚🧛🧜🧝🧞🧟🎅🤶🦸🦹') },
];
const BASE_IDS = new Set(BASE.map((c) => c.id));
const MIXED = { id: 'mixed', name: 'ປະສົມທຸກໝວດ', icon: '🎲' };

function scanImages(id) {
  const dir = path.join(IMG_DIR, id);
  try {
    return fs.readdirSync(dir).filter((f) => IMG_EXT.test(f)).sort()
      .map((f) => ({ img: `/images/${encodeURIComponent(id)}/${encodeURIComponent(f)}` }));
  } catch { return []; }
}

function customCategories() {
  let dirs = [];
  try { dirs = fs.readdirSync(IMG_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { /* ບໍ່ມີໂຟນເດີ */ }
  const out = [];
  for (const d of dirs) {
    if (BASE_IDS.has(d.name) || d.name === 'mixed' || /^[._]/.test(d.name)) continue;
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(path.join(IMG_DIR, d.name, '_meta.json'), 'utf8')); } catch { /* ບໍ່ມີ meta */ }
    out.push({ id: d.name, name: String(meta.name || d.name), icon: String(meta.icon || '🖼️'), emoji: [] });
  }
  return out;
}

let cache = { t: 0, data: null };
function all() {
  if (cache.data && Date.now() - cache.t < 3000) return cache.data;
  const cats = [...BASE, ...customCategories()].map((c) => ({ ...c, imgs: scanImages(c.id) }));
  const mixed = {
    ...MIXED,
    emoji: Array.from(new Set(cats.flatMap((c) => c.emoji))),
    imgs: [...scanImages('mixed'), ...cats.flatMap((c) => c.imgs)],
  };
  cache = { t: Date.now(), data: [mixed, ...cats] };
  return cache.data;
}

const get = (id) => all().find((c) => c.id === id);
const count = (c) => c.emoji.length + c.imgs.length;

module.exports = {
  all,
  get,
  list: () => all().map((c) => ({ id: c.id, name: c.name, icon: c.icon, count: count(c) })),
  available: (id) => { const c = get(id); return c ? count(c) : 0; },
  pool: (id) => { const c = get(id); return c ? { imgs: c.imgs, emoji: c.emoji } : { imgs: [], emoji: [] }; },
  // ລາຍງານວ່າໝວດໃດ + ຂະໜາດໃດ ຮູບບໍ່ພໍ
  report(sizes = [4, 6, 8, 10, 12, 16, 20]) {
    return all().map((c) => {
      const have = count(c);
      return {
        id: c.id, name: c.name, emoji: c.emoji.length, images: c.imgs.length, total: have,
        short: sizes.map((n) => ({ size: n, need: (n * n) / 2, missing: Math.max(0, (n * n) / 2 - have) })).filter((x) => x.missing > 0),
      };
    });
  },
};
