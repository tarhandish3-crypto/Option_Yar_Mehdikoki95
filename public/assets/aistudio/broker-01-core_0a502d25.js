// broker-01-core.js — هسته مشترک، انتخابگرها، ابزارهای DOM، ممیزی و روتر پیام‌های برنامه
(function () {
  'use strict';
  const OY = (window.__OY_BRK__ = window.__OY_BRK__ || {});
  if (window.__tsetabBroker) { OY.__disabled = true; return; }
  window.__tsetabBroker = true;
  OY.__disabled = false;


  // ---- انتخابگرها (در یک‌جا تا با تغییر سایت راحت اصلاح شوند)
  const SEL = {
    newBtn: 'button.e-btnNew',
    rowBody: '.o-item-body',
    rowMark: '.instrument-title, .ng-select',
    addRow: ['section.o-footer button', 'div.o-item-row > div:nth-child(1) > button'],
    search: 'client-instrument-search',
    selectContainer: '.ng-select-container',
    option: 'div.ng-option',
    title: '.instrument-title span',
    qty: 'c-k-input-number[formcontrolname="quantity"] input',
    side: 'client-option-strategy-estimation-main-ui-order-side',
    lock: 'client-option-strategy-estimation-main-ui-lock[formcontrolname="priceLock"]',
    headerTitle: 'client-option-strategy-estimation-header input[formcontrolname="title"]',
    posTab: 'button.c-tab',
    grid: '.ag-body-viewport',
    gridCenter: '.ag-center-cols-container .ag-row',
    gridPinned: '.ag-pinned-right-cols-container .ag-row'
  };
  const STRATEGY_HASH = '#/stock/derivative/main/strategy-estimation';
  const PRICE_SOURCE = 'سرخط';

  OY.st = { trace: [], t0: Date.now(), busy: false, pendingOpenHudOnLogin: null, hudZ: 2147483000, hudSeq: 0, hudPollTimer: null, hudInFlight: false, hudRestoring: false };
  const T = (s) => { OY.st.trace.push(((Date.now() - OY.st.t0) / 1000).toFixed(1) + 's ' + s); if (OY.st.trace.length > 80) OY.st.trace.shift(); };
  const OY_BRK_AUDIT_KEY = 'oy_broker_audit_v1', OY_BRK_AUDIT_MAX = 100;
  function brkAuditAdd(action, detail, ok) {
    try {
      const raw = JSON.parse(localStorage.getItem(OY_BRK_AUDIT_KEY) || '[]');
      const list = Array.isArray(raw) ? raw : [];
      list.push({ ts: Date.now(), action: String(action || ''), detail: String(detail || '').slice(0, 240), ok: ok !== false });
      if (list.length > OY_BRK_AUDIT_MAX) list.splice(0, list.length - OY_BRK_AUDIT_MAX);
      localStorage.setItem(OY_BRK_AUDIT_KEY, JSON.stringify(list));
    } catch (e) {}
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => String(s == null ? '' : s).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌‎‏\s]+/g, '')
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 1776).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632);
  const isLogin = () => location.hash.includes('/login');
  const isStrategy = () => location.hash.includes('/strategy-estimation');
  const state = () => ({ isLogin: isLogin(), isStrategy: isStrategy(), url: location.href, ver: (() => { try { return chrome.runtime.getManifest().version; } catch (e) { return ''; } })() });
  const fail = (error, message, extra) => Object.assign({ ok: false, error, message }, extra || {});

  function waitUntil(fn, timeout, step) {
    timeout = timeout || 10000; step = step || 40;
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      (function tick() {
        let v = null;
        try { v = fn(); } catch (e) { v = null; }
        if (v) return resolve(v);
        if (Date.now() - t0 > timeout) return reject(new Error('TIMEOUT'));
        setTimeout(tick, step);
      })();
    });
  }

  const nativeSet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  function setVal(input, v) {
    input.focus();
    nativeSet.call(input, String(v));
    ['input', 'change', 'blur'].forEach((n) => input.dispatchEvent(new Event(n, { bubbles: true })));
  }
  function press(el) {
    ['mousedown', 'mouseup', 'click'].forEach((n) => el.dispatchEvent(new MouseEvent(n, { bubbles: true, cancelable: true, view: window })));
  }

  const rows = () => Array.from(document.querySelectorAll(SEL.rowBody)).filter((b) => b.querySelector(SEL.rowMark));
  /* کادر «جستجو نماد»: ng-select ای که placeholder آن «جستجو نماد» است (نام تگ والد در سایت ثابت فرض نمی‌شود) */
  const PH = 'جستجو نماد';
  const emptySearch = () => {
    const ph = Array.from(document.querySelectorAll('.ng-placeholder')).find((e) => norm(e.textContent).includes(norm(PH)) && e.offsetParent !== null);
    return ph ? (ph.closest('.ng-select') || ph.closest('.ng-select-container') || ph.parentElement) : null;
  };
  const domInfo = () => ({ placeholders: Array.from(document.querySelectorAll('.ng-placeholder')).map((e) => e.textContent.trim().slice(0, 20)), ngSelects: document.querySelectorAll('.ng-select').length, itemBodies: document.querySelectorAll('.o-item-body').length, titles: document.querySelectorAll('.instrument-title').length });
  const filledTitles = () => Array.from(document.querySelectorAll(SEL.title)).filter((t) => t.textContent.trim());
  const overlayText = () => {
    const o = Array.from(document.querySelectorAll('.cdk-overlay-container, .modal, [role="dialog"], dialog, .swal2-container, .c-modal'))
      .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
    return o.slice(0, 300);
  };

  // ---- وضعیت صفحه برای برنامه
  let lastHash = location.hash;

  function report() {
    try { chrome.runtime.sendMessage({ type: 'BROKER_STATE', state: state() }).catch(() => {}); } catch (e) {}
    if (OY.st.pendingOpenHudOnLogin && !isLogin()) {
      const pend = OY.st.pendingOpenHudOnLogin;
      OY.st.pendingOpenHudOnLogin = null;
      setTimeout(() => { try { OY.openHudFromAction(pend); } catch (e) {} }, 450);
    }
  }
  window.addEventListener('hashchange', () => { if (location.hash !== lastHash) { lastHash = location.hash; report(); } });
  setTimeout(report, 300);


  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'GET_TRACE') { sendResponse({ ok: true, trace: OY.st.trace.slice(), busy: OY.st.busy }); return; }
    const run = {
      PING_BROKER: async () => Object.assign({ ok: true }, state()),
      GET_CLOCK: async () => {
        const el = document.querySelector('section.c-clock') || document.querySelector('.c-clock');
        if (!el) return fail('NO_CLOCK', 'ساعت کارگزاری در صفحه پیدا نشد');
        const rd = (sel) => { const e = el.querySelector(sel); return e ? parseInt(norm(e.textContent), 10) : NaN; };
        const h = rd('.e-hour'), m = rd('.e-minute'), s = rd('.e-second');
        if (![h, m, s].every(Number.isFinite) || h < 0 || h > 23 || m < 0 || m > 59 || s < 0 || s > 59) return fail('BAD_CLOCK', 'ساعت کارگزاری قابل خواندن نبود');
        return { ok: true, h: h, m: m, s: s, at: Date.now(), visible: document.visibilityState === 'visible' };
      },
      NAVIGATE_TO_STRATEGY: () => OY.navigate(),
      FILL_STRATEGY: () => OY.fill(msg.payload),
      READ_POSITIONS: () => OY.readPositions(),
      OFFSET_POSITIONS: () => OY.offsetPositions(msg.payload),
      BATCH_OFFSET_OPEN: () => OY.batchOpenFromApp(msg.payload),
      OPEN_HUD: () => OY.openHudFromAction(msg.payload)
    }[msg && msg.type];
    if (!run) { sendResponse(fail('UNKNOWN_TYPE', 'پیام ناشناخته')); return; }
    run(msg.payload || {}).then((r) => sendResponse((msg.type === 'FILL_STRATEGY' || msg.type === 'OFFSET_POSITIONS') && r ? Object.assign(r, { trace: OY.st.trace.slice() }) : r), (e) => sendResponse(fail('BROKER_ERROR', String((e && e.message) || e))));
    return true;
  });



  Object.assign(OY, {
    SEL, STRATEGY_HASH, PRICE_SOURCE, T, brkAuditAdd, sleep, norm,
    isLogin, isStrategy, state, fail, waitUntil, nativeSet, setVal, press,
    rows, PH, emptySearch, domInfo, filledTitles, overlayText, report
  });
})();
