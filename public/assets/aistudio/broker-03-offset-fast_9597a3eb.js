// broker-03-offset-fast.js — آفست سریع و باز کردن/پر کردن پنجره‌های شناور سفارش کارگزاری
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const {
    SEL, T, sleep, norm, isLogin, state, fail, waitUntil, setVal, press,
    toStrategy, navigate, fill, toNum, findPosGrid, waitGridSettled, readPositions
  } = OY;

  // ---- باز کردن پنجره‌های شناور آفست و سفارش برای ساق‌های اختیار و سهم پایه
  function getRowSetBySymbol(targetNorm, root) {
    const scope = root || document;
    const mapBy = (sel) => {
      const m = new Map(), list = Array.from(scope.querySelectorAll(sel));
      list.forEach((r, i) => {
        const rid = r.getAttribute('row-id');
        const rix = r.getAttribute('row-index');
        const k = rid ? 'id:' + rid : (rix != null ? 'ix:' + rix : 'o:' + i);
        m.set(k, { el: r, rid, rix });
      });
      return m;
    };
    const prMap = mapBy('.ag-pinned-right-cols-container .ag-row');
    const crMap = mapBy('.ag-center-cols-container .ag-row');
    const lrMap = mapBy('.ag-pinned-left-cols-container .ag-row');
    const matchNodeSym = (rowEl) => {
      if (!rowEl) return '';
      const symNode = rowEl.querySelector('[col-id="instrumentName"] section span[contenttype]')
        || rowEl.querySelector('[col-id="instrumentName"] .ag-cell-value')
        || rowEl.querySelector('[col-id="instrument"] .ag-cell-value')
        || rowEl.querySelector('[col-id="lVal18AFC"] .ag-cell-value')
        || rowEl.querySelector('[col-id="symbol"] .ag-cell-value')
        || rowEl.querySelector('.ag-cell-value')
        || rowEl;
      return String((symNode && symNode.textContent) || '').trim();
    };
    for (const [k, prInfo] of prMap.entries()) {
      const pr = prInfo.el;
      const symTxt = matchNodeSym(pr);
      if (!symTxt || norm(symTxt) !== targetNorm) continue;
      let cr = crMap.get(k)?.el || null;
      let lr = lrMap.get(k)?.el || null;
      if (!cr && prInfo.rix != null) {
        for (const c of crMap.values()) { if (c.rix === prInfo.rix) { cr = c.el; break; } }
      }
      if (!lr && prInfo.rix != null) {
        for (const l of lrMap.values()) { if (l.rix === prInfo.rix) { lr = l.el; break; } }
      }
      return { sym: symTxt, pr, cr, lr };
    }
    if (!prMap.size) {
      for (const [k, crInfo] of crMap.entries()) {
        const cr = crInfo.el;
        const symTxt = matchNodeSym(cr);
        if (!symTxt || norm(symTxt) !== targetNorm) continue;
        let lr = lrMap.get(k)?.el || null;
        if (!lr && crInfo.rix != null) {
          for (const l of lrMap.values()) { if (l.rix === crInfo.rix) { lr = l.el; break; } }
        }
        return { sym: symTxt, pr: null, cr, lr };
      }
    }
    return null;
  }

  async function findGridRowBySymbol(grid, sym) {
    const targetNorm = norm(sym);
    if (!targetNorm || !grid) return null;
    const root = (grid.closest && grid.closest('.ag-root-wrapper')) || document;
    grid.scrollTop = 0;
    grid.dispatchEvent(new Event('scroll'));
    await sleep(220);
    let found = getRowSetBySymbol(targetNorm, root);
    if (found) return found;
    const step = Math.max(100, Math.floor((grid.clientHeight || 280) * 0.5));
    for (let k = 0; k < 200; k++) {
      const maxTop = Math.max(0, grid.scrollHeight - grid.clientHeight);
      if (grid.scrollTop >= maxTop - 2) break;
      grid.scrollTop = Math.min(maxTop, grid.scrollTop + step);
      grid.dispatchEvent(new Event('scroll'));
      await sleep(220);
      found = getRowSetBySymbol(targetNorm, root);
      if (found) return found;
    }
    return null;
  }

  async function switchPosSubTab(kind) {
    const tabBtns = () => Array.from(document.querySelectorAll(SEL.posTab));
    const tabBtn = await waitUntil(() => {
      const btns = tabBtns();
      return kind === 'S'
        ? btns.find((b) => /پورتفوی|پرتفوی|پورتفولیو|پرتفولیو/.test(norm(b.textContent)))
        : btns.find((b) => norm(b.textContent).includes(norm('موقعیت های اختیار')));
    }, 10000, 150).catch(() => null);
    if (!tabBtn) return fail('TAB_NOT_FOUND', kind === 'S' ? 'تب «پورتفوی» پیدا نشد' : 'تب «موقعیت‌های اختیار» پیدا نشد');
    press(tabBtn);
    await sleep(220);
    const pred = (hm) => kind === 'O'
      ? (hm.strikePrice !== undefined || hm.optionSide !== undefined)
      : (!hm.optionSide && !hm.strikePrice && (hm.instrumentName !== undefined || hm.instrument !== undefined || hm.lVal18AFC !== undefined || hm.symbol !== undefined || hm.quantity !== undefined || Object.keys(hm).length >= 3));
    const gObj = await waitUntil(() => findPosGrid(pred), 10000, 120).catch(() => null);
    if (!gObj || !gObj.grid) return fail('GRID_NOT_FOUND', 'جدول موقعیت‌ها بارگذاری نشد');
    await waitGridSettled(gObj.root, 6500);
    return { ok: true, grid: gObj.grid, root: gObj.root };
  }

  async function fillFloatingModal(modal, leg, warnings) {
    const ready = await waitUntil(() => {
      const lblEl = modal.querySelector('client-option-instruments-favorites-item-header label');
      const lbl = lblEl ? lblEl.textContent.trim() : '';
      const qInp = modal.querySelector('client-trade-ui-input-quantity-advance-compact input');
      return lbl && lbl !== '-' && qInp ? { lbl, qInp } : null;
    }, 8500, 80).catch(() => null);
    if (!ready) return { ok: false, message: 'اطلاعات پنجره‌ی شناور «' + leg.symbol + '» بارگذاری نشد' };

    if (norm(ready.lbl) !== norm(leg.symbol)) {
      try {
        /* ترتیب اولویت صریح؛ بدون fallback عمومی (button:last-child) تا دکمهٔ اشتباه کلیک نشود */
        const hdr = modal.querySelector('client-option-instruments-favorites-item-header');
        const closeSels = ['button[title*="بستن"]', 'button[aria-label*="close" i]', 'button.close', '.icon-close', 'i[class*="close"]'];
        let clsBtn = null;
        for (const root of [hdr, modal]) {
          if (!root) continue;
          for (const q of closeSels) { clsBtn = root.querySelector(q); if (clsBtn) break; }
          if (clsBtn) break;
        }
        if (clsBtn) clsBtn.click();
      } catch (e) {}
      return { ok: false, message: 'عنوان پنجره‌ی بازشده («' + ready.lbl + '») با نماد ساق («' + leg.symbol + '») یکسان نیست؛ ثبت برای ایمنی متوقف شد' };
    }

    const tabSel = leg.orderSide === 'sell' ? '[data-testid="trade-tabs-cell"]' : '[data-testid="trade-tabs-buy"]';
    const sideTab = modal.querySelector(tabSel);
    if (sideTab && !sideTab.classList.contains('-is-active')) {
      sideTab.click();
      await waitUntil(() => sideTab.classList.contains('-is-active'), 1800, 50).catch(() => {});
      await sleep(120);
    }

    let fillPx = 0;
    if (leg.priceLocked && Number(leg.price) > 0) {
      fillPx = Math.round(Number(leg.price));
    } else {
      const qSel = leg.orderSide === 'sell'
        ? 'ul.-is-buy li:first-child .-is-price .c-number'
        : 'ul.-is-sell li:first-child .-is-price .c-number';
      const qEl = modal.querySelector(qSel);
      const qPx = qEl ? toNum(qEl.textContent) : 0;
      if (leg.assetType === 'S' && leg.orderSide === 'sell' && !(qPx > 0)) {
        return { ok: false, message: 'سهم «' + leg.symbol + '» خریدار ندارد (صف فروش)؛ پنجره‌ی فروش برای آفست آماده نشد' };
      }
      if (qPx > 0) fillPx = Math.round(qPx);
      else if (leg.noBookZero && leg.assetType !== 'S' && leg.orderSide === 'sell') fillPx = 0;
      else if (Number(leg.price) > 0) fillPx = Math.round(Number(leg.price));
      else {
        const lastEl = modal.querySelector('c-k-stock-value .c-number');
        const lastPx = lastEl ? toNum(lastEl.textContent) : 0;
        if (lastPx > 0) fillPx = Math.round(lastPx);
      }
    }

    const qtyInp = await waitUntil(() => modal.querySelector('client-trade-ui-input-quantity-advance-compact input'), 2500, 60).catch(() => null);
    const pxInp = modal.querySelector('client-trade-ui-input-price-advance-compact input');
    if (qtyInp) setVal(qtyInp, Math.round(Number(leg.quantity)));
    else warnings.push('کادر تعداد برای «' + leg.symbol + '» پیدا نشد');
    if (pxInp && fillPx > 0) setVal(pxInp, fillPx);
    else if (!fillPx) warnings.push('قیمت لحظه‌ای برای «' + leg.symbol + '» در دسترس نبود؛ قیمت را دستی وارد کنید');
    else warnings.push('کادر قیمت برای «' + leg.symbol + '» پیدا نشد');

    await sleep(150);
    return { ok: true, modal, symbol: leg.symbol, price: fillPx, quantity: Math.round(Number(leg.quantity)), orderSide: leg.orderSide };
  }

  async function openAndFillFloating(rowSet, leg, assetKind, warnings, usedModals) {
    const beforeModals = new Set(document.querySelectorAll('client-option-instrument-favorites-item'));
    const targetCell = (rowSet.cr && rowSet.cr.querySelector('.ag-cell')) || (rowSet.pr && rowSet.pr.querySelector('.ag-cell'));
    let triggered = false;
    if (targetCell) {
      try { targetCell.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      await sleep(70);
      const rect = targetCell.getBoundingClientRect();
      targetCell.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, view: window, button: 2, buttons: 2, which: 3,
        clientX: rect.left + Math.min(40, Math.max(8, rect.width / 2)),
        clientY: rect.top + Math.max(8, rect.height / 2)
      }));
      const opt = await waitUntil(() => Array.from(document.querySelectorAll('.ag-menu .ag-menu-option'))
        .find((o) => norm(o.textContent).includes(norm('شناور در صفحه'))), 2200, 60).catch(() => null);
      if (opt) { opt.click(); triggered = true; }
    }
    if (!triggered && assetKind === 'O' && rowSet.lr && !leg.preferExactTrigger) {
      const offBtn = Array.from(rowSet.lr.querySelectorAll('client-option-positions-operation-renderer span, span'))
        .find((s) => norm(s.textContent) === norm('آفست'));
      if (offBtn) { offBtn.click(); triggered = true; }
    }
    if (!triggered) return { ok: false, message: 'منوی «شناور در صفحه» برای «' + leg.symbol + '» باز نشد' };

    const modal = await waitUntil(() => Array.from(document.querySelectorAll('client-option-instrument-favorites-item'))
      .find((m) => !beforeModals.has(m)), 5000, 70).catch(() => null);
    if (!modal) return { ok: false, message: 'پنجره‌ی شناور برای «' + leg.symbol + '» باز نشد' };
    if (usedModals) usedModals.add(modal);

    return fillFloatingModal(modal, leg, warnings);
  }

  async function tryOpenViaStrategyFormButton(leg, warnings, usedModals, usedRowEls) {
    const targetNorm = norm(leg.symbol);
    const rowEls = Array.from(document.querySelectorAll(SEL.rowBody));
    const rowMatches = (el) => {
      const tEl = el.querySelector(SEL.title) || el.querySelector('.instrument-title');
      const txt = tEl ? tEl.textContent.trim() : '';
      return txt && norm(txt) === targetNorm;
    };
    const rowEl = rowEls.find((el) => (!usedRowEls || !usedRowEls.has(el)) && rowMatches(el))
      || rowEls.find(rowMatches);
    if (!rowEl) return null;

    const findLayerBtn = () => {
      const direct = rowEl.querySelector('button[iconname="layer-outlined"], [iconname="layer-outlined"]');
      if (direct) return direct;
      const itemWrap = rowEl.closest('.o-item-row');
      if (itemWrap && itemWrap.querySelectorAll(SEL.rowBody).length === 1) {
        return itemWrap.querySelector('button[iconname="layer-outlined"], [iconname="layer-outlined"]');
      }
      return null;
    };

    const btn = await waitUntil(findLayerBtn, 1800, 60).catch(() => null);
    if (!btn) return null;

    if (usedRowEls) usedRowEls.add(rowEl);
    try { btn.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    await sleep(50);

    const beforeModals = new Set(document.querySelectorAll('client-option-instrument-favorites-item'));
    btn.click();
    let modal = await waitUntil(() => Array.from(document.querySelectorAll('client-option-instrument-favorites-item'))
      .find((m) => !beforeModals.has(m)), 4500, 70).catch(() => null);
    if (!modal) {
      press(btn);
      modal = await waitUntil(() => Array.from(document.querySelectorAll('client-option-instrument-favorites-item'))
        .find((m) => !beforeModals.has(m)), 2500, 70).catch(() => null);
    }
    if (!modal) return { ok: false, message: 'پنجره‌ی سفارش برای «' + leg.symbol + '» پس از کلیک دکمه ساق باز نشد' };
    if (usedModals) usedModals.add(modal);
    return fillFloatingModal(modal, leg, warnings);
  }

  async function openFloatingOrdersCore(legsReq, opts) {
    const warnings = (opts && Array.isArray(opts.sharedWarnings)) ? opts.sharedWarnings : [];
    const results = [], usedModals = new Set(), usedRowEls = new Set(), doneIdx = new Set();
    if (!Array.isArray(legsReq) || !legsReq.length) {
      return { ok: false, error: 'NO_LEGS', message: 'ساقی برای سفارش وجود ندارد', opened: 0, total: 0, results, missing: [], warnings };
    }
    const formOnly = !!(opts && opts.formOnly);
    const preferFormFirst = formOnly || !!(opts && opts.preferFormFirst);
    const scannedGrids = new Set();
    T('شروع باز کردن پنجره‌های سفارش: ' + legsReq.length + ' ساق');

    const tryFromStrategyForm = async () => {
      for (let i = 0; i < legsReq.length; i++) {
        if (doneIdx.has(i)) continue;
        const r = await tryOpenViaStrategyFormButton(legsReq[i], warnings, usedModals, usedRowEls);
        if (r && r.ok) { doneIdx.add(i); results.push(r); await sleep(150); }
        else if (r && r.message) { warnings.push(r.message); }
      }
    };

    const tryFromVisibleGrids = async () => {
      const visibleGrids = Array.from(document.querySelectorAll(SEL.grid)).filter((g) => g.offsetParent !== null);
      for (const grid of visibleGrids) {
        if (doneIdx.size >= legsReq.length) break;
        scannedGrids.add(grid);
        let scrolled = false;
        for (let i = 0; i < legsReq.length; i++) {
          if (doneIdx.has(i)) continue;
          const leg = legsReq[i];
          const rowSet = await findGridRowBySymbol(grid, leg.symbol);
          scrolled = true;
          if (!rowSet) continue;
          const r = await openAndFillFloating(rowSet, leg, leg.assetType, warnings, usedModals);
          if (r.ok) { doneIdx.add(i); results.push(r); }
          else warnings.push(r.message);
          await sleep(160);
        }
        if (scrolled) { try { grid.scrollTop = 0; } catch (e) {} }
      }
    };

    if (preferFormFirst) {
      await tryFromStrategyForm();
      if (!formOnly && doneIdx.size < legsReq.length) await tryFromVisibleGrids();
    } else {
      await tryFromVisibleGrids();
      if (doneIdx.size < legsReq.length) await tryFromStrategyForm();
    }

    // ۳) جستجو در تب‌های «موقعیت‌های اختیار» و «پورتفوی» (فقط در حالت درخواست دستی از HUD و اگر ساقی باقی مانده باشد)
    if (!formOnly && doneIdx.size < legsReq.length && document.querySelectorAll(SEL.posTab).length) {
      const tryTabs = [
        { kind: 'O', title: 'موقعیت‌های اختیار', match: (l) => l.assetType !== 'S' },
        { kind: 'S', title: 'پورتفوی', match: (l) => l.assetType === 'S' }
      ];
      for (const grp of tryTabs) {
        const pending = [];
        for (let i = 0; i < legsReq.length; i++) {
          if (!doneIdx.has(i) && grp.match(legsReq[i])) pending.push(i);
        }
        if (!pending.length) continue;
        const sub = await switchPosSubTab(grp.kind);
        if (!sub.ok) continue;
        const grid = sub.grid;
        if (scannedGrids.has(grid)) continue;
        scannedGrids.add(grid);
        for (const i of pending) {
          const leg = legsReq[i];
          const rowSet = await findGridRowBySymbol(grid, leg.symbol);
          if (!rowSet) continue;
          const r = await openAndFillFloating(rowSet, leg, grp.kind, warnings, usedModals);
          if (r.ok) { doneIdx.add(i); results.push(r); }
          else warnings.push(r.message);
          await sleep(160);
        }
        try { grid.scrollTop = 0; } catch (e) {}
      }
    }

    const missing = [];
    for (let i = 0; i < legsReq.length; i++) {
      if (!doneIdx.has(i)) missing.push(legsReq[i].symbol);
    }
    if (!doneIdx.size) {
      return { ok: false, error: 'HUD_ORDER_NOT_FOUND', message: 'نمادها در جدول‌های صفحه یا فرم برآورد پیدا نشدند', opened: 0, total: legsReq.length, results, missing, warnings };
    }
    return { ok: true, opened: doneIdx.size, total: legsReq.length, results, missing, warnings };
  }

  async function openFloatingOrdersFromHud(legsReq) {
    if (OY.st.busy) return fail('BUSY', 'عملیات قبلی هنوز در حال انجام است');
    if (isLogin()) return fail('LOGIN_REQUIRED', 'ابتدا در کارگزاری وارد شوید');
    if (!Array.isArray(legsReq) || !legsReq.length) return fail('NO_LEGS', 'ساقی برای سفارش وجود ندارد');
    OY.st.busy = true;
    OY.st.trace = []; OY.st.t0 = Date.now();
    try {
      return await openFloatingOrdersCore(legsReq, { preferFormFirst: true });
    } catch (e) {
      return fail('HUD_ORDER_FAILED', 'خطا در باز کردن پنجره سفارش: ' + ((e && e.message) || e), { opened: 0, total: legsReq.length, warnings: [] });
    } finally {
      OY.st.busy = false;
    }
  }

  async function offsetPositions(p) {
    if (OY.st.busy) return fail('BUSY', 'عملیات قبلی هنوز در حال انجام است');
    if (isLogin()) return fail('LOGIN_REQUIRED', 'ابتدا در کارگزاری وارد شوید');
    const legs = Array.isArray(p && p.legs) ? p.legs : [];
    if (!legs.length) return fail('NO_LEGS', 'هیچ ساق بازی برای آفست ارسال نشد');
    OY.st.busy = true;
    OY.st.trace = []; OY.st.t0 = Date.now(); T('شروع آفست سریع: ' + legs.length + ' ساق');
    const warnings = [], results = [];
    let opened = 0;
    try {
      const nav = await toStrategy();
      if (!nav.ok) return nav;
      const groups = [
        { kind: 'O', title: 'موقعیت‌های اختیار', items: legs.filter((l) => l.assetType !== 'S') },
        { kind: 'S', title: 'پورتفوی', items: legs.filter((l) => l.assetType === 'S') }
      ];
      for (const grp of groups) {
        if (!grp.items.length) continue;
        const sub = await switchPosSubTab(grp.kind);
        if (!sub.ok) {
          warnings.push(sub.message || ('تب «' + grp.title + '» باز نشد'));
          continue;
        }
        const grid = sub.grid;
        for (const leg of grp.items) {
          const rowSet = await findGridRowBySymbol(grid, leg.symbol);
          if (!rowSet) {
            warnings.push('نماد «' + leg.symbol + '» در تب «' + grp.title + '» کارگزاری پیدا نشد');
            continue;
          }
          const r = await openAndFillFloating(rowSet, leg, grp.kind, warnings);
          if (r.ok) { opened++; results.push(r); }
          else { warnings.push(r.message); }
          await sleep(160);
        }
        try { grid.scrollTop = 0; } catch (e) {}
      }
      if (!opened) {
        return fail('OFFSET_NONE_OPENED', warnings[0] || 'هیچ پنجره‌ی آفستی در کارگزاری باز نشد', { warnings, opened: 0, total: legs.length });
      }
      if (p && p.chartMeta && Array.isArray(p.chartMeta.legs) && p.chartMeta.legs.length) {
        setTimeout(() => { try { OY.hudOpen(p.chartMeta); } catch (e) {} }, 60);
      }
      return { ok: true, opened, total: legs.length, results, warnings };
    } catch (e) {
      return fail('OFFSET_FAILED', 'خطا در باز کردن پنجره‌های آفست: ' + ((e && e.message) || e), { warnings, opened, total: legs.length });
    } finally {
      OY.st.busy = false;
    }
  }


  Object.assign(OY, {
    getRowSetBySymbol, findGridRowBySymbol, switchPosSubTab,
    fillFloatingModal, openAndFillFloating, tryOpenViaStrategyFormButton,
    openFloatingOrdersCore, openFloatingOrdersFromHud, offsetPositions
  });
})();
