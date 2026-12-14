'use strict';
// ສະແດງວ່າໝວດໃດ ຂະໜາດໃດ ຮູບ/emoji ບໍ່ພໍ  →  npm run report
const cats = require('../games/memory/categories');

const rep = cats.report();
console.log('\nໝວດໝູ່ | emoji | ຮູບຈິງ | ລວມ | ຂະໜາດທີ່ຮູບບໍ່ພໍ (ຂາດຈັກຮູບ)');
console.log('-'.repeat(72));
for (const c of rep) {
  const short = c.short.length ? c.short.map((s) => `${s.size}×${s.size} (ຂາດ ${s.missing})`).join(', ') : '✅ ພໍທຸກຂະໜາດ';
  console.log(`${c.name} | ${c.emoji} | ${c.images} | ${c.total} | ${short}`);
}
console.log('\nວິທີແກ້: ເອົາໄຟລ໌ຮູບ (png/jpg/webp/svg) ໄປວາງໃນ public/images/<id ໝວດ>/  ແລ້ວ restart ເຊີບເວີ (ຫຼື ລໍຖ້າ 3 ວິນາທີ)\n');
