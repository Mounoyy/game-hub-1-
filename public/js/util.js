// ຕົວຊ່ວຍນ້ອຍໆ ທີ່ທຸກໄຟລ໌ໃຊ້ຮ່ວມກັນ
(() => {
  'use strict';

  // ສ້າງ DOM: h('div', {class:'x', onclick:fn}, ລູກ...)
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return el;
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* ບໍ່ເປັນຫຍັງ */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ບໍ່ເປັນຫຍັງ */ } },
  };

  function toast(msg) {
    const box = document.getElementById('toasts');
    const t = h('div', { class: 'toast' }, msg);
    box.append(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
  }

  window.U = { h, store, toast };
  window.GameUI = window.GameUI || {};
})();
