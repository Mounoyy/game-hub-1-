'use strict';
// ທະບຽນເກມ — ເພີ່ມເກມໃໝ່: ສ້າງໂຟນເດີ games/<ຊື່>/index.js ແລ້ວລົງທະບຽນຢູ່ບ່ອນນີ້ (ເບິ່ງ README)
const registry = {
  memory: require('./memory'),
};

module.exports = {
  defaultId: 'memory',
  get: (id) => registry[id],
  list: () => Object.values(registry).map((g) => g.getMeta()),
};
