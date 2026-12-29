// broker-02-forms.js — ناوبری، پر کردن فرم برآورد استراتژی و خواندن جدول موقعیت‌های باز
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const {
    SEL, STRATEGY_HASH, PRICE_SOURCE, T, sleep, norm, isLogin, isStrategy,
    state, fail, waitUntil, setVal, press, rows, emptySearch, domInfo,
    filledTitles, overlayText
  } = OY;

  // ---- ناوبری
  async function toStrategy() {
    if (isLogin()) return fail('LOGIN_REQUIRED', 'ابتدا در کارگزاری وارد شوید');
    if (!isStrategy()) location.hash = STRATEGY_HASH;
    try { await waitUntil(() => isStrategy() && document.querySelector(SEL.newBtn), 20000, 80); }
    catch (e) { return fail('PAGE_NOT_READY', 'صفحه‌ی برآورد استراتژی بارگذاری نشد'); }
    return { ok: true };
  }
  async function navigate() { const r = await toStrategy(); return r.ok ? { ok: true, message: 'صفحه‌ی برآورد آماده است' } : r; }

  // ---- پر کردن ساق‌ها
  async function selectSymbol(sym) {
    const target = norm(sym);
    T('انتخاب نماد ' + sym + ': منتظر سطر خالی');
    const search = await waitUntil(emptySearch, 8000);
    const cont = search.querySelector(SEL.selectContainer);
    if (!cont) throw new Error('SEARCH_CONTAINER_MISSING');
    press(cont);
    const inp = await waitUntil(() => search.querySelector('input[type="text"]'), 4000);
    T('نماد تایپ شد'); setVal(inp, sym);
    const opt = await waitUntil(() => {
      const os = Array.from(document.querySelectorAll(SEL.option)).filter((o) => !o.classList.contains('ng-option-disabled'));
      if (!os.length) return null;
      const first = (o) => norm(String(o.textContent || '').trim().split(/[\s\-–—|/(]+/)[0]);
      return os.find((o) => first(o) === target) || os.find((o) => norm(o.textContent) === target) || os.find((o) => norm(o.textContent).startsWith(target)) || os.find((o) => norm(o.textContent).includes(target)) || null;
    }, 7000);
    T('گزینه پیدا شد: ' + norm(opt.textContent).slice(0, 30));
    const before = filledTitles().length; opt.click();
    await waitUntil(() => filledTitles().length > before, 7000);
    T('عنوان ساق: ' + filledTitles().map((t) => t.textContent.trim().slice(0, 20)).join('، '));
  }

  async function ensurePriceSource(row, warnings, sym) {
    try {
      const lock = await waitUntil(() => row.querySelector(SEL.lock), 3000);
      if (!lock.querySelector(SEL.selectContainer)) return; /* در این نسخه‌ی کارگزاری قفل قیمت یک دکمه است، نه لیست */
      const label = () => { const e = lock.querySelector('.ng-value-label'); return e ? norm(e.textContent) : ''; };
      await waitUntil(label, 2500).catch(() => {});
      if (label() === norm(PRICE_SOURCE)) return;
      const cont = lock.querySelector(SEL.selectContainer);
      if (!cont) { warnings.push('منبع قیمت ' + sym + ' تشخیص داده نشد؛ دستی بررسی کنید'); return; }
      press(cont);
      const opt = await waitUntil(() => Array.from(document.querySelectorAll(SEL.option)).find((o) => norm(o.textContent) === norm(PRICE_SOURCE)), 3000);
      opt.click();
      await sleep(150);
      if (label() !== norm(PRICE_SOURCE)) warnings.push('منبع قیمت ' + sym + ' روی «' + PRICE_SOURCE + '» قرار نگرفت؛ دستی بررسی کنید');
    } catch (e) { warnings.push('منبع قیمت ' + sym + ' بررسی نشد؛ دستی بررسی کنید'); }
  }

  /* دکمه‌ی «صف» کنار قیمت (button.e-toggle): اگر خاموش است (کلاس quaternary-icon-color) یک بار فشرده می‌شود تا قیمت روی صف قرار گیرد */
  async function ensureQueueToggle(row, warnings, sym) {
    try {
      const b = row.querySelector(SEL.lock + ' button.e-toggle') || row.querySelector('.o-price-group button.e-toggle') || row.querySelector('button.e-toggle');
      if (!b) { warnings.push('دکمه‌ی صف ' + sym + ' پیدا نشد؛ دستی بررسی کنید'); return; }
      const state = () => b.className + '|' + (b.getAttribute('aria-pressed') || '');
      const off = () => /quaternary-icon-color/.test(b.className);
      if (!off()) { T('دکمه‌ی صف ' + sym + ' از قبل فعال است'); return; }
      const before = state();
      b.scrollIntoView({ block: 'center' });
      b.click(); await sleep(400);
      T('دکمه‌ی صف ' + sym + ' کلیک شد؛ کلاس: ' + b.className.replace(/-is-/g, '').slice(0, 90));
      if (state() === before) {
        const o = { bubbles: true, cancelable: true, view: window, pointerId: 1, pointerType: 'mouse' };
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((n) => b.dispatchEvent(new (n.startsWith('pointer') ? PointerEvent : MouseEvent)(n, o)));
        b.click(); await sleep(400);
        T('تلاش دوم برای دکمه‌ی صف ' + sym);
      }
      if (state() === before) warnings.push('وضعیت دکمه‌ی صف ' + sym + ' تغییر نکرد؛ دستی بررسی کنید');
    } catch (e) { warnings.push('دکمه‌ی صف ' + sym + ' بررسی نشد؛ دستی بررسی کنید'); }
  }

  async function fillLeg(leg, i, warnings) {
    if (!emptySearch()) { /* فرم جدید ممکن است هیچ سطری نداشته باشد؛ با دکمه‌ی + سطر خالی اضافه می‌شود */
      let btn = null;
      for (const s of SEL.addRow) { btn = document.querySelector(s); if (btn) break; }
      if (!btn) throw Object.assign(new Error('دکمه‌ی افزودن سطر پیدا نشد'), { code: 'ADD_ROW_FAILED' });
      press(btn); T('دکمه‌ی افزودن سطر زده شد');
      await waitUntil(emptySearch, 6000).catch(() => { throw Object.assign(new Error('سطر جدید باز نشد'), { code: 'ADD_ROW_FAILED', detail: domInfo() }); });
    }
    try { await selectSymbol(leg.symbol); }
    catch (e) { throw Object.assign(new Error('نماد «' + leg.symbol + '» در کارگزاری پیدا یا انتخاب نشد (' + (e && e.message) + ')'), { code: 'SYMBOL_FAILED', detail: domInfo() }); }
    T('نماد انتخاب شد: ' + leg.symbol);
    const row = rows()[i];
    if (!row) throw Object.assign(new Error('سطر ساق ' + (i + 1) + ' پیدا نشد'), { code: 'ROW_MISSING' });
    const qi = await waitUntil(() => { const e = row.querySelector(SEL.qty); return e && !e.disabled ? e : null; }, 5000)
      .catch(() => { throw Object.assign(new Error('فیلد تعداد ساق ' + (i + 1) + ' پیدا نشد'), { code: 'QTY_FAILED' }); });
    T('تعداد: ' + leg.quantity); setVal(qi, leg.quantity);
    const side = row.querySelector(SEL.side + ' div.' + (leg.side === 'long' ? 'buy' : 'sell'));
    if (!side) throw Object.assign(new Error('دکمه‌ی خرید/فروش ساق ' + (i + 1) + ' پیدا نشد'), { code: 'SIDE_FAILED' });
    if (!side.classList.contains('-isActive')) press(side);
    await ensurePriceSource(row, warnings, leg.symbol);
    await ensureQueueToggle(row, warnings, leg.symbol);
    T('ساق ' + (i + 1) + ' کامل شد');
  }


  async function fill(p) {
    if (OY.st.busy) return fail('BUSY', 'عملیات قبلی هنوز در حال انجام است');
    OY.st.busy = true; OY.st.trace = []; OY.st.t0 = Date.now(); T('شروع پر کردن');
    const warnings = [];
    let done = 0;
    try {
      const nav = await toStrategy(); T('صفحه برآورد: ' + (nav.ok ? 'آماده' : nav.error));
      if (!nav.ok) return nav;
      T('قبل از «برآورد جدید»: ردیف ' + rows().length + '، عنوان پر ' + filledTitles().length + '، کادر نماد ' + document.querySelectorAll(SEL.search).length);
      press(document.querySelector(SEL.newBtn)); T('برآورد جدید زده شد'); await sleep(400);
      try { await waitUntil(() => !filledTitles().length, 8000); T('فرم خالی شد'); }
      catch (e) {
        const d = { searchBoxes: document.querySelectorAll(SEL.search).length, rows: rows().length, filledTitles: filledTitles().map((t) => t.textContent.trim().slice(0, 25)), dialog: overlayText(), hash: location.hash };
        T('فرم جدید آماده نشد: ' + JSON.stringify(d));
        return fail('NEW_FORM_NOT_READY', 'فرم برآورد جدید آماده نشد (شاید پنجره‌ی تأیید باز شده یا ساق‌های قبلی پاک نشده‌اند)', { detail: d });
      }
      for (let i = 0; i < p.legs.length; i++) {
        try { await fillLeg(p.legs[i], i, warnings); done++; }
        catch (e) { return fail(e.code || 'LEG_FAILED', e.message, { filled: done, failedLeg: i + 1, symbol: p.legs[i].symbol, warnings, detail: e.detail || null }); }
      }
      const ti = document.querySelector(SEL.headerTitle);
      if (ti) setVal(ti, p.title); else warnings.push('فیلد عنوان پیدا نشد؛ عنوان را دستی وارد کنید');
      if (p.chartMeta && done > 0 && !p._fromHud) {
        try { setTimeout(() => { try { OY.hudOpen(p.chartMeta); } catch (e) {} }, 60); } catch (e) {}
      }
      let ordersOpened = 0, ordersTotal = 0, ordersMissing = [];
      if (p.openOrders && done > 0 && !p._fromHud) {
        const metaLegs = (p.chartMeta && Array.isArray(p.chartMeta.legs)) ? p.chartMeta.legs : [];
        const orderReqs = p.legs.slice(0, done).map((leg, idx) => {
          const ml = metaLegs[idx] || {};
          return {
            symbol: leg.symbol,
            assetType: ml.type === 'S' ? 'S' : 'O',
            orderSide: leg.side === 'long' ? 'buy' : 'sell',
            quantity: Math.max(1, Math.round(Number(leg.quantity) || 1)),
            price: Number(ml.prem) > 0 ? Math.round(Number(ml.prem)) : 0,
            priceLocked: false,
            preferExactTrigger: true
          };
        });
        ordersTotal = orderReqs.length;
        const ordRes = await OY.openFloatingOrdersCore(orderReqs, { sharedWarnings: warnings, preferFormFirst: true, formOnly: true });
        ordersOpened = (ordRes && ordRes.opened) ? ordRes.opened : 0;
        ordersMissing = (ordRes && Array.isArray(ordRes.missing)) ? ordRes.missing : [];
        if (ordersMissing.length) {
          warnings.push('پنجره سفارش برای «' + ordersMissing.join('، ') + '» به‌صورت خودکار باز نشد (دکمه پنجره سفارش کنار نماد پیدا نشد).');
        }
      }
      return { ok: true, filled: done, warnings, ordersOpened, ordersTotal, ordersMissing };
    } finally { OY.st.busy = false; }
  }

  // ---- خواندن موقعیت‌های باز
  const toNum = (t) => {
    const s = norm(t).replace(/[,٬()]/g, '');
    if (!s || /^[-–—]+$/.test(s)) return 0;
    const v = parseFloat(s); return isFinite(v) ? v : 0;
  };
  const toSigned = (t) => { const raw = norm(t).replace(/[−–—]/g, '-'); const v = toNum(raw); return /^\(.*\)$/.test(raw.trim()) || /^-\d/.test(raw.trim()) ? -Math.abs(v) : v; };
  const headerMap = (root) => {
    const h = {}, scope = root || document;
    scope.querySelectorAll('.ag-header-cell[col-id]').forEach((e) => {
      h[e.getAttribute('col-id')] = norm(((e.querySelector('.ag-header-cell-text') || e).textContent) || '');
    });
    return h;
  };
  const isAgElemVisible = (el) => !!(el && el.offsetParent !== null && !el.classList.contains('ag-hidden'));
  const findPosGrid = (pred) => {
    const roots = Array.from(document.querySelectorAll('.ag-root-wrapper')).filter((r) => r.offsetParent !== null);
    for (const r of roots) {
      const vp = Array.from(r.querySelectorAll(SEL.grid)).find((g) => g.offsetParent !== null) || r.querySelector(SEL.grid);
      if (!vp) continue;
      const hm = headerMap(r);
      if (!pred || pred(hm, r, vp)) return { root: r, grid: vp, headers: hm };
    }
    const vp = Array.from(document.querySelectorAll(SEL.grid)).find((g) => g.offsetParent !== null) || document.querySelector(SEL.grid);
    if (!vp) return null;
    const r = (vp.closest && vp.closest('.ag-root-wrapper')) || document;
    const hm = headerMap(r);
    return (!pred || pred(hm, r, vp)) ? { root: r, grid: vp, headers: hm } : null;
  };
  async function waitGridSettled(root, timeout) {
    const sc = root || document;
    const deadline = Date.now() + (timeout || 7500);
    let lastCount = -1, stableSince = 0;
    while (Date.now() < deadline) {
      const loading = Array.from(sc.querySelectorAll('.ag-overlay-loading-wrapper')).some(isAgElemVisible);
      const noRows = Array.from(sc.querySelectorAll('.ag-overlay-no-rows-wrapper')).some(isAgElemVisible);
      const rowsNow = sc.querySelectorAll('.ag-center-cols-container .ag-row, .ag-pinned-right-cols-container .ag-row');
      const cnt = rowsNow.length;
      let hasText = false;
      for (let i = 0; i < Math.min(cnt, 6); i++) {
        if ((rowsNow[i].textContent || '').trim()) { hasText = true; break; }
      }
      if (!loading && ((noRows && cnt === 0) || (cnt > 0 && hasText))) {
        if (cnt === lastCount) {
          if (!stableSince) stableSince = Date.now();
          if (Date.now() - stableSince >= 420) return;
        } else {
          lastCount = cnt;
          stableSince = Date.now();
        }
      } else {
        lastCount = -1;
        stableSince = 0;
      }
      await sleep(120);
    }
  }
  function extractRowSymbol(rowEl) {
    if (!rowEl) return '';
    const exact = rowEl.querySelector('[col-id="instrumentName"] section span[contenttype]')
      || rowEl.querySelector('[col-id="instrumentName"] .ag-cell-value')
      || rowEl.querySelector('[col-id="instrument"] .ag-cell-value')
      || rowEl.querySelector('[col-id="lVal18AFC"] .ag-cell-value')
      || rowEl.querySelector('[col-id="symbol"] .ag-cell-value')
      || rowEl.querySelector('[col-id="namad"] .ag-cell-value');
    if (exact) {
      const t = String(exact.textContent || '').replace(/\s+/g, ' ').trim();
      if (t) return t;
    }
    const vals = rowEl.querySelectorAll('.ag-cell-value, .ag-cell');
    for (let i = 0; i < vals.length; i++) {
      const t = String(vals[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (t && !/^[-–—]+$/.test(t) && !/^\d[\d,٬.]*$/.test(t)) return t;
    }
    return String(rowEl.textContent || '').replace(/\s+/g, ' ').trim();
  }
  /* خواندن کامل جدول ag-grid فعلی: اسکوپ به همان جدول، صبر برای لود/مجازی‌سازی سطرها، پوشش اسکرول افقی و ادغام ستون‌های چسبیده و وسط */
  async function scrapeGrid(grid, onRow) {
    const root = (grid && grid.closest && grid.closest('.ag-root-wrapper')) || document;
    const allHeaders = Object.assign({}, headerMap(root));
    const store = new Map();
    const order = [];
    let skippedEmpty = 0;

    const indexRows = (sel) => {
      const m = new Map();
      Array.from(root.querySelectorAll(sel)).forEach((r, k) => {
        const rid = r.getAttribute('row-id');
        const rix = r.getAttribute('row-index');
        const key = rix != null ? 'ix:' + rix : (rid != null ? 'id:' + rid : 'o:' + k);
        m.set(key, { el: r, rid, rix });
      });
      return m;
    };

    const waitRenderFrame = () => new Promise((res) => {
      try { requestAnimationFrame(() => requestAnimationFrame(res)); } catch (e) { setTimeout(res, 34); }
    });

    const readPass = () => {
      Object.assign(allHeaders, headerMap(root));
      const prMap = indexRows('.ag-pinned-right-cols-container .ag-row');
      const crMap = indexRows('.ag-center-cols-container .ag-row');
      const lrMap = indexRows('.ag-pinned-left-cols-container .ag-row');
      const keys = new Set([...prMap.keys(), ...crMap.keys()]);
      keys.forEach((key) => {
        const prInfo = prMap.get(key) || null;
        const crInfo = crMap.get(key) || null;
        const lrInfo = lrMap.get(key) || null;
        const pr = prInfo ? prInfo.el : null;
        const cr = crInfo ? crInfo.el : null;
        const lr = lrInfo ? lrInfo.el : null;
        let symbol = extractRowSymbol(pr);
        if (!symbol && cr) {
          const symCell = cr.querySelector('[col-id="instrumentName"], [col-id="instrument"], [col-id="lVal18AFC"], [col-id="symbol"], [col-id="namad"]');
          if (symCell) {
            symbol = String(((symCell.querySelector('.ag-cell-value') || symCell).textContent) || '').replace(/\s+/g, ' ').trim();
          }
          if (!symbol) symbol = extractRowSymbol(cr);
        }
        if (!symbol) { skippedEmpty++; return; }

        const cells = {}, texts = [];
        [pr, cr, lr].forEach((part) => {
          if (!part) return;
          part.querySelectorAll('.ag-cell').forEach((c) => {
            const t = String(c.textContent || '').replace(/\s+/g, ' ').trim();
            texts.push(t);
            const id = c.getAttribute('col-id');
            if (id && (t !== '' || cells[id] === undefined)) cells[id] = t;
          });
        });
        if (!Object.keys(cells).length && !texts.some(Boolean)) return;

        const rid = (prInfo && prInfo.rid != null) ? prInfo.rid : (crInfo && crInfo.rid != null ? crInfo.rid : null);
        const rix = (prInfo && prInfo.rix != null) ? prInfo.rix : (crInfo && crInfo.rix != null ? crInfo.rix : null);
        const rowKey = (rid != null ? 'rid:' + rid : (rix != null ? 'rix:' + rix : '')) + '|' + norm(symbol);
        let rec = store.get(rowKey);
        if (!rec) {
          rec = { symbol, cells: {}, texts: [] };
          store.set(rowKey, rec);
          order.push(rowKey);
        }
        Object.keys(cells).forEach((cid) => {
          if (cells[cid] !== '' || rec.cells[cid] === undefined) rec.cells[cid] = cells[cid];
        });
        if (texts.length >= rec.texts.length) rec.texts = texts;
      });
    };

    const hScroll = root.querySelector('.ag-body-horizontal-scroll-viewport');
    const scanAtCurrentY = async () => {
      await waitRenderFrame();
      readPass();
      if (hScroll && hScroll.scrollWidth > hScroll.clientWidth + 8) {
        const origL = hScroll.scrollLeft;
        const maxSpan = hScroll.scrollWidth - hScroll.clientWidth;
        const hStep = Math.max(140, Math.floor(hScroll.clientWidth * 0.7));
        hScroll.scrollLeft = 0;
        await sleep(50);
        hScroll.scrollLeft = -hStep;
        await sleep(40);
        const dir = hScroll.scrollLeft < -1 ? -1 : 1;
        hScroll.scrollLeft = 0;
        hScroll.dispatchEvent(new Event('scroll'));
        await sleep(100);
        readPass();
        for (let off = hStep; off <= maxSpan + hStep; off += hStep) {
          const targetL = dir * Math.min(maxSpan, off);
          const prevL = hScroll.scrollLeft;
          hScroll.scrollLeft = targetL;
          hScroll.dispatchEvent(new Event('scroll'));
          await sleep(150);
          await waitRenderFrame();
          readPass();
          if (Math.abs(hScroll.scrollLeft - prevL) < 2 && off >= maxSpan) break;
        }
        hScroll.scrollLeft = origL;
        hScroll.dispatchEvent(new Event('scroll'));
        await sleep(80);
      }
    };

    try { grid.scrollTop = 0; grid.dispatchEvent(new Event('scroll')); } catch (e) {}
    await sleep(300);
    await scanAtCurrentY();

    const step = Math.max(90, Math.floor((grid.clientHeight || 260) * 0.45));
    let stagnant = 0;
    for (let k = 0; k < 260; k++) {
      const maxTop = Math.max(0, grid.scrollHeight - grid.clientHeight);
      if (grid.scrollTop >= maxTop - 2) break;
      const beforeTop = grid.scrollTop;
      grid.scrollTop = Math.min(maxTop, beforeTop + step);
      grid.dispatchEvent(new Event('scroll'));
      await sleep(270);
      await scanAtCurrentY();
      if (Math.abs(grid.scrollTop - beforeTop) < 1) {
        if (++stagnant >= 2) break;
      } else {
        stagnant = 0;
      }
    }
    if (grid.scrollHeight > grid.clientHeight + 2) {
      grid.scrollTop = grid.scrollHeight;
      grid.dispatchEvent(new Event('scroll'));
      await sleep(280);
      await scanAtCurrentY();
    }
    try { grid.scrollTop = 0; grid.dispatchEvent(new Event('scroll')); } catch (e) {}

    order.forEach((rk) => {
      const rec = store.get(rk);
      if (rec) onRow(rec.symbol, rec.cells, rec.texts);
    });
    return { headers: allHeaders, rawCount: order.length, skippedEmpty };
  }
  async function readPositions() {
    if (OY.st.busy) return fail('BUSY', 'عملیات قبلی هنوز در حال انجام است');
    if (isLogin()) return fail('LOGIN_REQUIRED', 'ابتدا در کارگزاری وارد شوید');
    OY.st.busy = true;
    let prevHash = location.hash;
    try {
      /* اگر در صفحه‌ی برآورد نیستیم، خودمان به آنجا می‌رویم (و دیگر به صفحه‌ی قبلی برنمی‌گردیم) */
      const nav = await toStrategy(); if (!nav.ok) return nav;
      prevHash = location.hash;
      const tabBtns = () => Array.from(document.querySelectorAll(SEL.posTab));
      const findOpt = () => tabBtns().find((b) => norm(b.textContent).includes(norm('موقعیت های اختیار')));
      const tabBtn = await waitUntil(findOpt, 12000, 150).catch(() => null);
      if (!tabBtn) return fail('TAB_NOT_FOUND', 'تب «موقعیت‌های اختیار» پیدا نشد؛ ابتدا به صفحه‌ی برآورد بروید');
      press(tabBtn);
      await sleep(250);
      const g1Obj = await waitUntil(() => findPosGrid((hm) => hm.strikePrice !== undefined || hm.optionSide !== undefined), 10000, 120).catch(() => null);
      if (!g1Obj || !g1Obj.grid) return fail('GRID_NOT_OPTIONS', 'جدول «موقعیت‌های اختیار» نمایش داده نشد؛ دوباره امتحان کنید');
      await waitGridSettled(g1Obj.root, 7000);
      const out = [];
      /* col-id‌های ثابت جدول موقعیت‌های اختیار: optionSide, strikePrice, cSize, buyCount, sellCount */
      const resO = await scrapeGrid(g1Obj.grid, (symbol, c) => {
        const side = c.optionSide || '';
        out.push({ symbol, kind: /خرید/.test(side) ? 'کال' : /فروش/.test(side) ? 'پوت' : side, buy: toNum(c.buyCount), sell: toNum(c.sellCount), strike: toNum(c.strikePrice), size: toNum(c.cSize), value: toSigned(c.todayValue) });
      });
      const optHeaders = resO && resO.headers ? resO.headers : headerMap(g1Obj.root);
      /* موقعیت‌های سهم: تب «پورتفوی» */
      let stocks = [], stockInfo = null;
      try {
        const pb = tabBtns().find((b) => /پورتفوی|پرتفوی|پورتفولیو|پرتفولیو/.test(norm(b.textContent)));
        if (!pb) stockInfo = { error: 'تب «پورتفوی» پیدا نشد' };
        else {
          press(pb);
          await sleep(350);
          const isPortfolioHeaders = (hm) => !hm.optionSide && !hm.strikePrice && (
            hm.instrumentName !== undefined || hm.instrument !== undefined || hm.lVal18AFC !== undefined
            || hm.symbol !== undefined || hm.quantity !== undefined || Object.keys(hm).length >= 3
          );
          const g2Obj = await waitUntil(() => findPosGrid(isPortfolioHeaders), 10000, 120).catch(() => null);
          if (!g2Obj || !g2Obj.grid) {
            stockInfo = { error: 'جدول پورتفوی جایگزین جدول اختیار نشد یا بارگذاری نشد' };
          } else {
            await waitGridSettled(g2Obj.root, 8000);
            const hdPre = headerMap(g2Obj.root);
            if (hdPre.optionSide || hdPre.strikePrice) {
              stockInfo = { error: 'جدول پورتفوی جایگزین جدول اختیار نشد' };
            } else {
              const scrapedStocks = [], samples = [];
              const resS = await scrapeGrid(g2Obj.grid, (symbol, c, texts) => {
                scrapedStocks.push({ symbol, c, texts });
              });
              const hd = (resS && resS.headers) ? resS.headers : hdPre;
              const ids = Object.keys(hd);
              const qtyId = hd.quantity !== undefined ? 'quantity'
                : (hd.remainQuantity !== undefined ? 'remainQuantity'
                  : (hd.asset !== undefined ? 'asset'
                    : (hd.balance !== undefined ? 'balance'
                      : ids.find((k) => /تعداد|مانده|دارایی|حجم/.test(hd[k]) && !/قیمت|ارزش|درصد|سود|زیان|بلوکه|سفارش|میانگین|سر به سر|سربه‌سر/.test(hd[k])))));
              const valId = hd.todayValue !== undefined ? 'todayValue'
                : (hd.dayValue !== undefined ? 'dayValue'
                  : (hd.value !== undefined ? 'value'
                    : ids.find((k) => /ارزش روز|ارزش فعلی|ارزش خالص|ارزش/.test(hd[k]) && !/خرید|فروش|تمام شده|سود|زیان/.test(hd[k]))));
              scrapedStocks.forEach(({ symbol, c, texts }) => {
                if (samples.length < 3) samples.push({ symbol, cells: c, texts: texts.slice(0, 14) });
                const q = qtyId ? toNum(c[qtyId]) : 0;
                if (q > 0) stocks.push({ symbol, kind: 'سهم', buy: q, sell: 0, strike: 0, size: 0, value: toSigned(valId ? c[valId] : c.todayValue) });
              });
              stockInfo = { headers: hd, qtyCol: qtyId || null, rawRows: resS ? resS.rawCount : scrapedStocks.length, skippedEmpty: resS ? resS.skippedEmpty : 0, samples, count: stocks.length };
            }
          }
        }
      } catch (e) { stockInfo = { error: String((e && e.message) || e) }; }
      /* بازگشت به تب «موقعیت‌های اختیار» */
      try { const back = tabBtns().find((b) => norm(b.textContent).includes(norm('موقعیت های اختیار'))); if (back) press(back); } catch (e) {}
      return { ok: true, rows: out.concat(stocks), count: out.length + stocks.length, at: Date.now(), optionCount: out.length, stockCount: stocks.length, headers: optHeaders, stockInfo };
    } catch (e) {
      return fail('READ_FAILED', 'خواندن موقعیت‌ها ناموفق بود: ' + (e && e.message || e));
    } finally {
      if (location.hash !== prevHash) { location.hash = prevHash; }
      OY.st.busy = false;
    }
  }


  Object.assign(OY, {
    toStrategy, navigate, fill, toNum, toSigned, headerMap,
    isAgElemVisible, findPosGrid, waitGridSettled, extractRowSymbol,
    scrapeGrid, readPositions
  });
})();
