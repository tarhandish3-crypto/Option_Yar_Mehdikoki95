// broker-06-batch-engine.js — موتور ارسال مستقیم API، شرط‌سنجی، بافر، سپر دفاعی و تطبیق ماتریس آفست خودکار
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const {
    norm, sleep,
    PUB_API, fa, hudAllQuotes, hudDefaultRates, hudFmtInt,
    instCache, pubFetchBatch, pubSearchInstrument
  } = OY;

  // =========================================================================
  // v1.0.1 — ماتریس ارسال دسته‌ای و آفست خودکار با API مستقیم (تم روشن هماهنگ)
  // =========================================================================
  const BATCH_STORE_KEY = 'oy_batch_matrix_v1';
  const BATCH_PANEL_ID = 'oyBatchPanel';
  const BATCH_STYLE_ID = 'oyBatchStyle';
  const BATCH_TOAST_ID = 'oybToastHost';
  const BATCH_REQ_EVT = '__oy_api_req';
  const BATCH_RES_EVT = '__oy_api_res';

  let oyApiSeq = 0;
  const oyApiWaiters = new Map();
  window.addEventListener(BATCH_RES_EVT, (ev) => {
    try {
      const msg = JSON.parse(ev.detail || '{}');
      if (!msg || !msg.reqId) return;
      const w = oyApiWaiters.get(msg.reqId);
      if (!w) return;
      oyApiWaiters.delete(msg.reqId);
      clearTimeout(w.tm);
      w.resolve(msg.result || { ok: false, error: 'EMPTY_RESPONSE' });
    } catch (_) {}
  });

  function oyApiCall(action, payload, timeoutMs) {
    return new Promise((resolve) => {
      const reqId = 'oy_' + (++oyApiSeq) + '_' + Date.now();
      const tm = setTimeout(() => {
        oyApiWaiters.delete(reqId);
        resolve({ ok: false, error: 'API_TIMEOUT', message: 'پاسخی از پل ارتباطی کارگزاری دریافت نشد (تب را بررسی/رفرش کنید).' });
      }, timeoutMs || 10000);
      oyApiWaiters.set(reqId, { resolve, tm });
      try {
        window.dispatchEvent(new CustomEvent(BATCH_REQ_EVT, {
          detail: JSON.stringify({ reqId, action, payload: payload || {} })
        }));
      } catch (e) {
        clearTimeout(tm);
        oyApiWaiters.delete(reqId);
        resolve({ ok: false, error: 'DISPATCH_ERR', message: String((e && e.message) || e) });
      }
    });
  }

  function batchGcd(a, b) {
    a = Math.abs(Math.round(Number(a) || 0));
    b = Math.abs(Math.round(Number(b) || 0));
    if (!a) return b || 1;
    if (!b) return a || 1;
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
  }

  function batchParseNum(s) {
    const clean = norm(String(s == null ? '' : s)).replace(/[−–—]/g, '-').replace(/[^\d.-]/g, '');
    if (!clean || clean === '-' || clean === '.') return NaN;
    const v = Number(clean);
    return Number.isFinite(v) ? v : NaN;
  }

  function batchTehranClock() {
    try {
      const secEl = document.querySelector('section.c-clock') || document.querySelector('.c-clock');
      if (secEl) {
        const rd = (sel) => { const e = secEl.querySelector(sel); return e ? parseInt(norm(e.textContent), 10) : NaN; };
        const h = rd('.e-hour'), m = rd('.e-minute'), s = rd('.e-second');
        if ([h, m, s].every(Number.isFinite)) return { h, m, s, mins: h * 60 + m, src: 'broker' };
      }
    } catch (_) {}
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Tehran', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
      }).formatToParts(new Date());
      const get = (t) => parseInt((parts.find((p) => p.type === t) || {}).value || '0', 10);
      const h = get('hour') % 24, m = get('minute'), s = get('second');
      return { h, m, s, mins: h * 60 + m, src: 'local' };
    } catch (_) {
      const d = new Date();
      return { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds(), mins: d.getHours() * 60 + d.getMinutes(), src: 'local' };
    }
  }

  function batchTodayYmd() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
    } catch (_) {
      const d = new Date();
      return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    }
  }

  function batchBeep(urgent) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? 'sawtooth' : 'sine';
      osc.frequency.value = urgent ? 880 : 587;
      gain.gain.value = 0.06;
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => { try { osc.stop(); ctx.close(); } catch (_) {} }, urgent ? 420 : 180);
    } catch (_) {}
  }

  function batchShowBrokerToast(tone, title, msg) {
    try {
      let host = document.getElementById(BATCH_TOAST_ID);
      if (!host) {
        host = document.createElement('div');
        host.id = BATCH_TOAST_ID;
        host.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483640;display:flex;flex-direction:column;gap:8px;max-width:min(460px,calc(100vw - 24px));direction:rtl;font-family:Vazirmatn,IRANSans,Tahoma,sans-serif;pointer-events:none';
        document.body.appendChild(host);
      }
      const pal = tone === 'ok'
        ? { bg: '#ecfdf5', bd: '#6ee7b7', fg: '#065f46' }
        : (tone === 'err'
          ? { bg: '#fef2f2', bd: '#fca5a5', fg: '#991b1b' }
          : (tone === 'warn'
            ? { bg: '#fffbeb', bd: '#fcd34d', fg: '#92400e' }
            : { bg: '#f8fafc', bd: '#cbd5e1', fg: '#0f172a' }));
      const card = document.createElement('div');
      card.style.cssText = 'pointer-events:auto;background:' + pal.bg + ';border:1px solid ' + pal.bd + ';color:' + pal.fg + ';border-radius:10px;padding:10px 13px;box-shadow:0 12px 28px rgba(15,23,42,.18);font-size:12px;line-height:1.6;display:flex;align-items:flex-start;justify-content:space-between;gap:10px';
      const bodyDiv = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = title || 'آپشن‌یار';
      const span = document.createElement('div');
      span.style.fontSize = '11.5px';
      span.textContent = msg || '';
      bodyDiv.appendChild(strong);
      bodyDiv.appendChild(span);
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '✕';
      x.style.cssText = 'border:0;background:transparent;color:' + pal.fg + ';cursor:pointer;font-size:13px;padding:0 2px';
      x.addEventListener('click', () => card.remove());
      card.appendChild(bodyDiv);
      card.appendChild(x);
      host.prepend(card);
      setTimeout(() => { try { card.remove(); } catch (_) {} }, tone === 'err' ? 12000 : 8000);
    } catch (_) {}
  }

  function batchNotify(tone, title, msg, posId) {
    if (batchState.notifBroker) {
      batchShowBrokerToast(tone, title, msg);
    }
    if (batchState.notifWin) {
      try {
        chrome.runtime.sendMessage({
          type: 'BROKER_NOTIFY',
          payload: {
            title: String(title || 'آپشن‌یار'),
            message: String(msg || ''),
            contextMessage: 'آپشن‌یار — ماتریس آفست خودکار',
            tag: 'oy-batch-' + (posId || 'evt') + '-' + Date.now(),
            posId: String(posId || '')
          }
        }).catch(() => {});
      } catch (_) {}
    }
  }

  const BATCH_RECT_KEY = 'oy_batch_panel_rect_v1';

  function batchCalcDefaultPriceBuf(legs) {
    let minPx = Infinity;
    (Array.isArray(legs) ? legs : []).forEach((l) => {
      const cand = Number(l && l.limitPx) > 0 ? Number(l.limitPx) : (Number(l && l.sentPrem) > 0 ? Number(l.sentPrem) : 0);
      if (cand > 0 && cand < minPx) minPx = cand;
    });
    if (!Number.isFinite(minPx) || minPx <= 0) return 1;
    return Math.max(1, Math.min(100, Math.round(minPx * 0.001)));
  }

  function batchRowPriceBuf(row) {
    if (row && Number.isFinite(Number(row.priceBuf)) && Number(row.priceBuf) >= 0) {
      return Math.round(Number(row.priceBuf));
    }
    return batchCalcDefaultPriceBuf(row && row.legs);
  }

  function batchParseClockSecs(str) {
    const clean = norm(String(str || '')).trim();
    const m = clean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return null;
    const h = Number(m[1]), mn = Number(m[2]), s = m[3] != null ? Number(m[3]) : 0;
    if (h < 0 || h > 23 || mn < 0 || mn > 59 || s < 0 || s > 59) return null;
    return h * 3600 + mn * 60 + s;
  }

  function batchClockStr(ck) {
    return String(ck.h).padStart(2, '0') + ':' + String(ck.m).padStart(2, '0') + ':' + String(ck.s).padStart(2, '0');
  }

  const BATCH_MIN_STOCK_ORDER_VAL = 5000000; // ۵۰۰ هزار تومان = ۵,۰۰۰,۰۰۰ ریال
  const batchState = {
    open: false,
    minimized: false,
    armed: false,
    confirmArmOpen: false,
    confirmFireRowId: null,
    confirmClearAllOpen: false,
    confirmFire: true, // پیش‌فرض: گرفتن تأییدیه قبل از ارسال فوری
    logOpen: true,
    sortKey: '',
    sortDir: 'desc',
    notifWin: true,
    notifBroker: true,
    cutoffEnabled: true,
    cutoffTime: '12:59:55',
    cutoffCustom: false,
    depthPct: 80,
    cooldownSec: 3,
    shieldPct: 50,
    hasAuth: false,
    pollTimer: null,
    clockTimer: null,
    lastClockShown: '',
    lastResolveAt: 0,
    polling: false,
    banner: { tone: 'info', text: '' },
    ordersDrawer: null,
    ordersDate: '',
    ordersOnlyOk: false,
    ordersSymInfo: new Map(), // instrumentId -> { sym, src }
    logs: [],
    rows: [],
    quotes: new Map(),
    lastPollAt: 0,
    firingIds: new Set(),
    _keyBound: false
  };

  function batchLog(tone, msg) {
    const ck = batchTehranClock();
    const ts = String(ck.h).padStart(2, '0') + ':' + String(ck.m).padStart(2, '0') + ':' + String(ck.s).padStart(2, '0');
    batchState.logs.unshift({ ts, tone, msg });
    if (batchState.logs.length > 40) batchState.logs.length = 40;
  }

  function batchSetBanner(tone, text) {
    batchState.banner = { tone: tone || 'info', text: text || '' };
    const el = document.getElementById('oybBanner');
    if (!el) return;
    el.className = 'oyb-banner ' + batchState.banner.tone;
    el.textContent = batchState.banner.text;
    el.style.display = batchState.banner.text ? 'block' : 'none';
  }

  function batchDisarm(reason, tone) {
    const wasArmed = batchState.armed;
    batchState.armed = false;
    batchState.confirmArmOpen = false;
    batchState.confirmClearAllOpen = false;
    if (reason) batchSetBanner(tone || (wasArmed ? 'warn' : 'info'), reason);
    OY.batchSyncTopUi();
  }

  function batchSave() {
    try {
      const data = {
        confirmFire: batchState.confirmFire !== false,
        notifWin: !!batchState.notifWin,
        notifBroker: !!batchState.notifBroker,
        cutoffEnabled: !!batchState.cutoffEnabled,
        cutoffTime: batchState.cutoffTime || '12:59:55',
        cutoffCustom: !!batchState.cutoffCustom,
        depthPct: batchState.depthPct,
        cooldownSec: batchState.cooldownSec,
        shieldPct: batchState.shieldPct,
        logOpen: batchState.logOpen !== false,
        sortKey: batchState.sortKey || '',
        sortDir: batchState.sortDir === 'asc' ? 'asc' : 'desc',
        rows: batchState.rows.map((r) => ({
          id: r.id,
          stratType: r.stratType || '',
          name: r.name,
          stockName: r.stockName,
          size: r.size,
          enabled: !!r.enabled,
          mode: r.mode === 'price' ? 'price' : 'profit',
          maxSets: r.maxSets,
          remainingSets: r.remainingSets,
          target: r.target,
          linkTargetQty: r.linkTargetQty !== false,
          targetPerSet: Number.isFinite(Number(r.targetPerSet)) ? Number(r.targetPerSet) : 0,
          priceBuf: batchRowPriceBuf(r),
          priceBufCustom: !!r.priceBufCustom,
          realizedPnl: r.realizedPnl,
          feeEntry: r.feeEntry,
          feeEx: r.feeEx,
          rates: r.rates,
          legs: r.legs.map((l) => ({
            symbol: l.symbol,
            instrumentId: l.instrumentId || '',
            assetType: l.assetType,
            type: l.type,
            side: l.side,
            orderSide: l.orderSide,
            ratio: l.ratio,
            origQty: l.origQty,
            entrySignedVal: l.entrySignedVal,
            entryFeeRem: l.entryFeeRem,
            sentPrem: l.sentPrem,
            limitPx: l.limitPx,
            noBookZero: !!l.noBookZero
          }))
        }))
      };
      sessionStorage.setItem(BATCH_STORE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function batchNormalizeRow(raw, idx) {
    const legsRaw = Array.isArray(raw && raw.legs) ? raw.legs : [];
    let g = 0;
    legsRaw.forEach((l) => {
      const q = Math.max(1, Math.round(Number(l.qty || l.origQty || l.ratio) || 1));
      g = g ? batchGcd(g, q) : q;
    });
    const maxSets = Math.max(1, Math.round(Number(raw && raw.maxSets) || g || 1));
    const remSets = Math.max(0, Math.round(Number(raw && raw.remainingSets != null ? raw.remainingSets : maxSets)));
    const sz = Number(raw && raw.size) > 0 ? Number(raw.size) : 1000;
    const legs = legsRaw.map((l) => {
      const origQ = Math.max(1, Math.round(Number(l.origQty || l.qty || l.ratio) || 1));
      const ratio = l.ratio > 0 ? Math.max(1, Math.round(Number(l.ratio))) : Math.max(1, Math.round(origQ / Math.max(1, g)));
      const side = Number(l.side) === -1 ? -1 : 1;
      const orderSide = l.orderSide === 'buy' || l.orderSide === 'sell' ? l.orderSide : (side === 1 ? 'sell' : 'buy');
      const px = Number(l.limitPx != null ? l.limitPx : (l.sentExitPx != null ? l.sentExitPx : 0));
      return {
        symbol: String(l.symbol || '').trim(),
        instrumentId: String(l.instrumentId || '').trim(),
        assetType: l.assetType === 'S' || l.type === 'S' ? 'S' : 'O',
        type: l.type || (l.assetType === 'S' ? 'S' : 'C'),
        side,
        orderSide,
        ratio,
        origQty: origQ,
        entrySignedVal: Number.isFinite(Number(l.entrySignedVal)) ? Number(l.entrySignedVal) : 0,
        entryFeeRem: Number.isFinite(Number(l.entryFeeRem)) ? Number(l.entryFeeRem) : 0,
        sentPrem: Number(l.sentPrem != null ? l.sentPrem : (l.prem || 0)) || 0,
        limitPx: Number.isFinite(px) && px >= 0 ? Math.round(px) : 0,
        noBookZero: !!l.noBookZero,
        sellQueueBlocked: !!l.sellQueueBlocked
      };
    });
    const hasCustomBuf = !!(raw && raw.priceBufCustom) && raw.priceBuf != null && raw.priceBuf !== '' && Number.isFinite(Number(raw.priceBuf)) && Number(raw.priceBuf) >= 0;
    const defBuf = batchCalcDefaultPriceBuf(legs);
    return {
      id: String((raw && raw.id) || ('row_' + Date.now() + '_' + (idx || 0))),
      stratType: String((raw && raw.stratType) || '').trim(),
      name: String((raw && raw.name) || 'موقعیت'),
      stockName: String((raw && raw.stockName) || ''),
      size: sz,
      enabled: raw && raw.enabled !== undefined ? !!raw.enabled : true,
      mode: raw && raw.mode === 'price' ? 'price' : 'profit',
      maxSets,
      remainingSets: remSets,
      target: Number.isFinite(Number(raw && raw.target)) ? Math.round(Number(raw.target)) : 0,
      linkTargetQty: raw && raw.linkTargetQty !== undefined ? !!raw.linkTargetQty : true,
      targetPerSet: (raw && Number.isFinite(Number(raw.targetPerSet)) && Number(raw.targetPerSet) !== 0)
        ? Number(raw.targetPerSet)
        : (remSets > 0 && Number.isFinite(Number(raw && raw.target)) ? (Number(raw.target) / remSets) : 0),
      priceBuf: hasCustomBuf ? Math.round(Number(raw.priceBuf)) : defBuf,
      priceBufCustom: !!(raw && raw.priceBufCustom),
      realizedPnl: Number.isFinite(Number(raw && raw.realizedPnl)) ? Math.round(Number(raw.realizedPnl)) : 0,
      feeEntry: raw && raw.feeEntry !== undefined ? !!raw.feeEntry : true,
      feeEx: raw && raw.feeEx !== undefined ? !!raw.feeEx : true,
      rates: hudDefaultRates(raw && raw.rates),
      legs,
      cooldownUntil: 0,
      status: 'waiting',
      statusText: 'منتظر شرط',
      lastExecSets: 0,
      reconText: '',
      reconOk: null,
      shieldAlert: null,
      alertUntil: 0
    };
  }

  function batchCalcPnlAtPrices(row, priceArr, setsOverride) {
    const sets = Math.max(0, Math.round(setsOverride != null ? setsOverride : row.remainingSets));
    if (!sets) return { net: row.realizedPnl || 0, gross: row.realizedPnl || 0, fe: 0, fx: 0, missing: 0 };
    const R = row.rates || hudDefaultRates();
    const sz = row.size > 0 ? row.size : 1;
    let grossRem = 0, feRem = 0, fxRem = 0, missing = 0;
    for (let i = 0; i < row.legs.length; i++) {
      const l = row.legs[i];
      const qty = sets * l.ratio;
      const isS = l.assetType === 'S';
      const units = isS ? qty : qty * sz;
      const qScale = l.origQty > 0 ? (qty / l.origQty) : 1;
      const feRate = isS ? (l.side === 1 ? R.stBuyFee : R.stSellFee) : (l.side === 1 ? R.optBuyFee : R.optSellFee);
      const fxRate = isS ? (l.side === 1 ? R.stSellFee : R.stBuyFee) : (l.side === 1 ? R.optSellFee : R.optBuyFee);
      const legFe = row.feeEntry ? (Number.isFinite(l.entryFeeRem) && l.entryFeeRem > 0 ? l.entryFeeRem * qScale : (feRate / 100 * (l.sentPrem || 0) * units)) : 0;
      feRem += legFe;
      const px = Number(priceArr[i]);
      const isZeroOk = !isS && l.side === 1 && l.noBookZero && px === 0;
      if (!(px > 0) && !isZeroOk) {
        missing++;
        continue;
      }
      const entryVal = Number.isFinite(l.entrySignedVal) && l.entrySignedVal !== 0 ? (l.entrySignedVal * qScale) : (l.side * (l.sentPrem || 0) * units);
      const legGross = l.side * px * units - entryVal;
      const legFx = row.feeEx ? (fxRate / 100 * px * units) : 0;
      grossRem += legGross;
      fxRem += legFx;
    }
    const netRem = grossRem - feRem - fxRem;
    const totalScale = row.maxSets > 0 ? (sets / row.maxSets) : 1;
    const realizedPortion = (row.realizedPnl || 0) * totalScale;
    return {
      net: Math.round(netRem + realizedPortion),
      gross: Math.round(grossRem + realizedPortion),
      fe: Math.round(feRem),
      fx: Math.round(fxRem),
      missing
    };
  }

  function batchGetLiveQuote(leg) {
    if (leg.instrumentId && batchState.quotes.has(leg.instrumentId)) {
      return batchState.quotes.get(leg.instrumentId);
    }
    if (leg.instrumentId && hudAllQuotes.has(leg.instrumentId)) {
      return hudAllQuotes.get(leg.instrumentId);
    }
    return null;
  }

  function batchCalcExecSets(row) {
    if (!row || !(row.remainingSets > 0)) return { execSets: 0, blocked: 'حجم صفر', perLeg: [] };
    const pct = Math.max(10, Math.min(100, Number(batchState.depthPct) || 80)) / 100;
    let execSets = row.remainingSets;
    let blocked = '';
    const perLeg = [];
    for (let i = 0; i < row.legs.length; i++) {
      const l = row.legs[i];
      if (l.sellQueueBlocked) {
        execSets = 0;
        blocked = 'صف فروش ' + l.symbol;
        perLeg.push({ avail: 0, cushioned: 0, sets: 0 });
        continue;
      }
      const q = batchGetLiveQuote(l);
      if (!q) {
        execSets = 0;
        if (!blocked) blocked = 'نبود مظنه ' + l.symbol;
        perLeg.push({ avail: 0, cushioned: 0, sets: 0 });
        continue;
      }
      const avail = l.orderSide === 'sell' ? (Number(q.bidQty) || 0) : (Number(q.askQty) || 0);
      const px = l.orderSide === 'sell' ? (Number(q.bid) || 0) : (Number(q.ask) || 0);
      const cushioned = Math.floor(avail * pct);
      const maxS = l.ratio > 0 ? Math.floor(cushioned / l.ratio) : 0;
      if (!(px > 0) && !(l.noBookZero && l.assetType !== 'S' && l.side === 1)) {
        execSets = 0;
        if (!blocked) blocked = 'صف خالی ' + l.symbol;
      } else if (maxS <= 0) {
        execSets = 0;
        if (!blocked) blocked = 'عمق کم ' + l.symbol;
      }
      execSets = Math.min(execSets, maxS);
      perLeg.push({ avail, cushioned, sets: maxS, px });
    }
    execSets = Math.max(0, execSets);
    // حداقل ارزش سفارش نماد پایه: ۵۰۰ هزار تومان (۵,۰۰۰,۰۰۰ ریال)
    // مگر اینکه ارزش کل مانده موجود در پرتفو کمتر از ۵۰۰ هزار تومان باشد
    if (execSets > 0) {
      for (let i = 0; i < row.legs.length; i++) {
        const l = row.legs[i];
        if (l.assetType !== 'S') continue;
        const pInfo = perLeg[i] || {};
        const px = Number(pInfo.px) > 0 ? Number(pInfo.px) : (Number(l.limitPx) > 0 ? Number(l.limitPx) : 0);
        if (!(px > 0)) continue;
        const execVal = execSets * l.ratio * px;
        const remTotalVal = row.remainingSets * l.ratio * px;
        if (execVal < BATCH_MIN_STOCK_ORDER_VAL && remTotalVal >= BATCH_MIN_STOCK_ORDER_VAL) {
          const minSets = Math.ceil(BATCH_MIN_STOCK_ORDER_VAL / (l.ratio * px));
          execSets = 0;
          blocked = 'ارزش صف ' + l.symbol + ' زیر ۵۰۰ هزار تومان (حداقل ' + fa(minSets) + ' ست)';
          break;
        }
      }
    }
    return { execSets, blocked, perLeg };
  }

  function batchCheckTrigger(row) {
    if (!row || !(row.remainingSets > 0)) {
      return { fire: false, reason: 'حجم صفر', depth: null, livePxs: [], livePnl: null, effPnl: null, noIdSym: '', noBookSym: '', zeroQty: true };
    }
    const buf = batchRowPriceBuf(row);
    const depth = batchCalcExecSets(row);
    const livePxs = [];
    const effPxs = [];
    let noIdSym = '';
    let noBookSym = '';
    for (let i = 0; i < row.legs.length; i++) {
      const l = row.legs[i];
      if (!l.instrumentId && !noIdSym) noIdSym = l.symbol;
      const q = batchGetLiveQuote(l);
      if (!q) return { fire: false, reason: noIdSym ? ('بی‌شناسه: ' + noIdSym) : 'منتظر مظنه', depth, livePxs: [], livePnl: null, effPnl: null, noIdSym, noBookSym: '' };
      const px = l.orderSide === 'sell' ? (Number(q.bid) || 0) : (Number(q.ask) || 0);
      if (!(px > 0) && !(l.noBookZero && l.assetType !== 'S' && l.side === 1) && !noBookSym) noBookSym = l.symbol;
      livePxs.push(px);
      effPxs.push(l.orderSide === 'sell' ? Math.max(0, px - buf) : (px > 0 ? px + buf : 0));
    }
    const pnlLive = batchCalcPnlAtPrices(row, livePxs, row.remainingSets);
    const pnlEff = buf > 0 ? batchCalcPnlAtPrices(row, effPxs, row.remainingSets) : pnlLive;

    if (!row.enabled) {
      return { fire: false, reason: 'غیرفعال', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
    }
    if (Date.now() < row.cooldownUntil) {
      return { fire: false, reason: 'cooldown', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
    }
    if (depth.execSets <= 0) {
      return { fire: false, reason: depth.blocked || 'صف ناکافی', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
    }
    if (row.mode === 'price') {
      for (let i = 0; i < row.legs.length; i++) {
        const l = row.legs[i];
        const lim = Number(l.limitPx) || 0;
        const px = livePxs[i];
        if (!(lim > 0) && !l.noBookZero) return { fire: false, reason: 'قیمت شرط نامعتبر', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
        if (l.orderSide === 'sell') {
          if (!(px >= lim + buf)) return { fire: false, reason: 'منتظر شرط قیمت', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
        } else {
          if (!(px > 0 && px <= Math.max(1, lim - buf))) return { fire: false, reason: 'منتظر شرط قیمت', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
        }
      }
      return { fire: true, reason: 'شرط قیمت برقرار', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, execSets: depth.execSets, noIdSym, noBookSym };
    }
    if (pnlEff.missing === 0 && pnlEff.net >= row.target) {
      return { fire: true, reason: 'رسیدن به سود تارگت', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, execSets: depth.execSets, noIdSym, noBookSym };
    }
    return { fire: false, reason: 'منتظر تارگت سود', depth, livePxs, livePnl: pnlLive, effPnl: pnlEff, noIdSym, noBookSym };
  }

  function batchCalcShieldPrice(row, filledIdx, filledExecPx, unfilledIdx, setsFired) {
    const shieldRatio = Math.max(10, Math.min(95, Number(batchState.shieldPct) || 50)) / 100;
    const targetForBatch = (row.target || 0) * (row.maxSets > 0 ? (setsFired / row.maxSets) : 1) * shieldRatio;
    const lFill = row.legs[filledIdx];
    const lUnf = row.legs[unfilledIdx];
    if (!lFill || !lUnf || row.legs.length !== 2) return NaN;
    const R = row.rates || hudDefaultRates();
    const sz = row.size > 0 ? row.size : 1;
    const qF = setsFired * lFill.ratio;
    const uF = lFill.assetType === 'S' ? qF : qF * sz;
    const sF = lFill.origQty > 0 ? (qF / lFill.origQty) : 1;
    const feF = row.feeEntry ? (lFill.entryFeeRem > 0 ? lFill.entryFeeRem * sF : ((lFill.assetType === 'S' ? (lFill.side === 1 ? R.stBuyFee : R.stSellFee) : (lFill.side === 1 ? R.optBuyFee : R.optSellFee)) / 100 * lFill.sentPrem * uF)) : 0;
    const fxRateF = lFill.assetType === 'S' ? (lFill.side === 1 ? R.stSellFee : R.stBuyFee) : (lFill.side === 1 ? R.optSellFee : R.optBuyFee);
    const fxF = row.feeEx ? (fxRateF / 100 * filledExecPx * uF) : 0;
    const evF = lFill.entrySignedVal !== 0 ? (lFill.entrySignedVal * sF) : (lFill.side * lFill.sentPrem * uF);
    const netF = lFill.side * filledExecPx * uF - evF - feF - fxF;

    const qU = setsFired * lUnf.ratio;
    const uU = lUnf.assetType === 'S' ? qU : qU * sz;
    const sU = lUnf.origQty > 0 ? (qU / lUnf.origQty) : 1;
    const feU = row.feeEntry ? (lUnf.entryFeeRem > 0 ? lUnf.entryFeeRem * sU : ((lUnf.assetType === 'S' ? (lUnf.side === 1 ? R.stBuyFee : R.stSellFee) : (lUnf.side === 1 ? R.optBuyFee : R.optSellFee)) / 100 * lUnf.sentPrem * uU)) : 0;
    const fxRateU = lUnf.assetType === 'S' ? (lUnf.side === 1 ? R.stSellFee : R.stBuyFee) : (lUnf.side === 1 ? R.optSellFee : R.optBuyFee);
    const fxDecU = row.feeEx ? (fxRateU / 100) : 0;
    const evU = lUnf.entrySignedVal !== 0 ? (lUnf.entrySignedVal * sU) : (lUnf.side * lUnf.sentPrem * uU);
    const realPortion = (row.realizedPnl || 0) * (row.maxSets > 0 ? (setsFired / row.maxSets) : 1);
    const needNetU = targetForBatch - realPortion - netF;
    const denom = uU * (lUnf.side - fxDecU);
    if (!denom || !Number.isFinite(denom)) return NaN;
    const px = (needNetU + evU + feU) / denom;
    if (!Number.isFinite(px) || px < 1) return NaN;
    return lUnf.orderSide === 'sell' ? Math.max(1, Math.floor(px)) : Math.max(1, Math.ceil(px));
  }

  async function batchCheckLeggingAfterFire(row, legOrders, sentAtMs, setsFired) {
    if (!legOrders || legOrders.length < 2) return;
    let filled = [], unfilled = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(attempt === 0 ? 1100 : 1200);
      const ordRes = await oyApiCall('GET_ORDERS', { historyDate: batchTodayYmd() }, 8000);
      if (!ordRes || !ordRes.ok) continue;
      const list = (ordRes.data && ordRes.data.response && Array.isArray(ordRes.data.response.data)) ? ordRes.data.response.data : [];
      filled = []; unfilled = [];
      for (let i = 0; i < legOrders.length; i++) {
        const lo = legOrders[i];
        const match = list.find((o) => {
          if (!o || o.instrumentId !== lo.instrumentId) return false;
          const oSide = String(o.orderSide || '').toLowerCase();
          if (oSide !== lo.orderSide) return false;
          const dt = Date.parse(o.createdDate || '') || 0;
          return dt >= (sentAtMs - 15000) && Math.round(Number(o.totalQuantity) || 0) === lo.qty;
        });
        if (match && Number(match.executedQuantity) > 0 && Number(match.remainingQuantity) === 0) {
          filled.push({ idx: i, leg: lo, order: match, execPx: Number(match.executedPrice) || lo.price });
        } else {
          unfilled.push({ idx: i, leg: lo, order: match || null });
        }
      }
      if (filled.length === legOrders.length) {
        row.status = 'done';
        row.statusText = 'تکمیل واقعی (' + fa(setsFired) + ' ست)';
        row.shieldAlert = null;
        const msg = row.name + ': هر ' + fa(legOrders.length) + ' ساق با موفقیت مچ شدند.';
        batchLog('ok', msg);
        batchNotify('ok', '✅ آفست تکمیل شد', msg, row.id);
        OY.batchRenderRows();
        return;
      }
      if (filled.length > 0 && unfilled.length > 0 && attempt === 2) break;
    }
    if (filled.length > 0 && unfilled.length > 0) {
      let shieldPx = NaN;
      if (legOrders.length === 2) {
        shieldPx = batchCalcShieldPrice(row, filled[0].idx, filled[0].execPx, unfilled[0].idx, setsFired);
      }
      const unfSym = unfilled[0].leg.symbol;
      const pctLabel = fa(Math.round(batchState.shieldPct || 50));
      row.status = 'legging';
      row.alertUntil = Date.now() + 15000;
      row.shieldAlert = {
        unfilledSym: unfSym,
        unfilledIdx: unfilled[0].idx,
        orderId: unfilled[0].order && (unfilled[0].order.orderId || unfilled[0].order.id),
        shieldPx: Number.isFinite(shieldPx) ? shieldPx : 0,
        qty: unfilled[0].leg.qty
      };
      const alertMsg = 'ساق ' + unfSym + ' کامل انجام نشد.' + (Number.isFinite(shieldPx) ? (' قیمت پیشنهادی سپر ' + pctLabel + '٪: ' + hudFmtInt(shieldPx) + ' ریال.') : '');
      row.statusText = '⚠ یک‌ساق شد! ' + unfSym + (Number.isFinite(shieldPx) ? (' | سپر ' + pctLabel + '٪: ' + hudFmtInt(shieldPx)) : '');
      batchLog('err', 'هشدار یک‌ساق شدن در «' + row.name + '»: ' + alertMsg);
      batchNotify('err', '⚠ هشدار یک‌ساق شدن: ' + row.name, alertMsg, row.id);
      batchBeep(true);
      let cancelCfg = null;
      try { cancelCfg = JSON.parse(sessionStorage.getItem('oy_cancel_api_cfg') || 'null'); } catch (_) {}
      if (cancelCfg && row.shieldAlert.orderId && Number.isFinite(shieldPx) && shieldPx > 0) {
        const cr = await oyApiCall('CANCEL_ORDER', { cancelCfg, orderId: row.shieldAlert.orderId }, 7000);
        if (cr && cr.ok) {
          const re = await oyApiCall('ORDER_ENTRY', {
            InstrumentId: unfilled[0].leg.instrumentId,
            ISensOM: unfilled[0].leg.orderSide === 'sell' ? 'Sell' : 'Buy',
            YValiOmNSC: 'Day',
            PLimSaiOM: Math.round(shieldPx),
            QTitTotOM: unfilled[0].leg.qty
          }, 8000);
          batchLog(re && re.ok ? 'warn' : 'err', 'سپر دفاعی ' + pctLabel + '٪ برای ' + unfSym + ': ' + (re && re.ok ? ('لغو و با قیمت ' + hudFmtInt(shieldPx) + ' مجدداً ارسال شد.') : ((re && re.message) || 'ارسال مجدد ناموفق')));
        }
      }
      OY.batchRenderRows();
    }
  }

  async function batchFireRow(row, trig, isManualTest) {
    if (batchState.firingIds.has(row.id)) return;
    const execSets = Math.min(row.remainingSets, trig.execSets || 0);
    if (!(execSets >= 1)) return;
    batchState.firingIds.add(row.id);
    try {
      const legOrders = row.legs.map((l, idx) => {
        const livePx = trig.livePxs && trig.livePxs[idx] > 0 ? trig.livePxs[idx] : 0;
        const orderPx = (row.mode === 'price' && l.limitPx > 0) ? Math.round(l.limitPx) : Math.round(livePx || l.limitPx || 0);
        return {
          symbol: l.symbol,
          instrumentId: l.instrumentId,
          orderSide: l.orderSide,
          qty: execSets * l.ratio,
          price: orderPx
        };
      });
      const badPx = legOrders.find((o) => !(o.price > 0));
      if (badPx) {
        const msg = 'قیمت معتبر سرخط یا شرط برای نماد «' + badPx.symbol + '» یافت نشد؛ ارسال انجام نشد.';
        row.status = 'error';
        row.alertUntil = Date.now() + 15000;
        row.statusText = 'قیمت نامعتبر';
        batchSetBanner('err', msg);
        batchLog('err', msg);
        batchNotify('err', '⚠ خطای قیمت: ' + row.name, msg, row.id);
        OY.batchRenderRows();
        return;
      }
      const summaryTxt = legOrders.map((o) => (o.orderSide === 'buy' ? 'خرید ' : 'فروش ') + fa(o.qty) + ' ' + o.symbol + ' @ ' + hudFmtInt(o.price)).join(' | ');

      if (!batchState.hasAuth) {
        const msg = 'هنوز نشست فعال کارگزاری شناسایی نشده است؛ یک بار صفحه یا یکی از تب‌های گزارش کارگزاری را رفرش کنید.';
        row.status = 'error';
        row.alertUntil = Date.now() + 15000;
        row.statusText = 'خطای نشست';
        batchSetBanner('err', msg);
        batchLog('err', msg);
        batchNotify('err', '⚠ خطای ارسال: ' + row.name, msg, row.id);
        OY.batchRenderRows();
        return;
      }

      const missingId = legOrders.find((o) => !o.instrumentId);
      if (missingId) {
        const msg = 'شناسه کارگزاری نماد «' + missingId.symbol + '» هنوز پیدا نشده است.';
        batchSetBanner('err', msg);
        batchLog('err', msg);
        return;
      }

      // ارسال واقعی موازی (Promise.all) بدون باز کردن پنجره‌های سفارش
      const sentAtMs = Date.now();
      batchSetBanner('info', 'در حال ارسال مستقیم سفارش(ها) برای «' + row.name + '» به کارگزاری…');
      const responses = await Promise.all(legOrders.map((o) => oyApiCall('ORDER_ENTRY', {
        InstrumentId: o.instrumentId,
        ISensOM: o.orderSide === 'sell' ? 'Sell' : 'Buy',
        YValiOmNSC: 'Day',
        PLimSaiOM: o.price,
        QTitTotOM: o.qty
      }, 10000)));

      const okCnt = responses.filter((r) => r && r.ok).length;
      if (okCnt === legOrders.length) {
        row.remainingSets = Math.max(0, row.remainingSets - execSets);
        if (row.linkTargetQty && row.remainingSets > 0 && Number.isFinite(row.targetPerSet) && row.targetPerSet !== 0) {
          row.target = Math.round(row.targetPerSet * row.remainingSets);
        }
        row.lastExecSets = execSets;
        const cdMs = Math.max(1, Math.min(30, Number(batchState.cooldownSec) || 3)) * 1000;
        if (row.remainingSets > 0) { row.cooldownUntil = Date.now() + cdMs; row.enabled = true; }
        else { row.enabled = false; }
        row.status = row.remainingSets > 0 ? 'partial' : 'fired';
        row.statusText = 'ارسال شد: ' + fa(execSets) + ' ست' + (row.remainingSets > 0 ? (' (مانده ' + fa(row.remainingSets) + ')') : ' — بررسی مچ');
        batchLog('ok', '[ارسال] ' + row.name + ' ← ' + summaryTxt);
        batchSetBanner('ok', '✅ سفارش «' + row.name + '» به کارگزاری ارسال شد: ' + summaryTxt);
        batchNotify('ok', '✅ سفارش ارسال شد: ' + row.name, summaryTxt, row.id);
        batchBeep(false);
        batchCheckLeggingAfterFire(row, legOrders, sentAtMs, execSets);
      } else {
        const errs = responses.map((r, i) => (r && r.ok ? null : (legOrders[i].symbol + ': ' + ((r && r.message) || 'خطا') + (r && r.error ? ' [' + r.error + ']' : '')))).filter(Boolean).join('؛ ');
        row.status = okCnt > 0 ? 'legging' : 'error';
        row.alertUntil = Date.now() + 15000;
        row.statusText = (okCnt > 0 ? '⚠ ناقص! ' : 'پاسخ کارگزاری: ') + errs;
        batchLog('err', '[پاسخ کارگزاری] ' + row.name + ' ← ' + errs);
        batchSetBanner('err', 'پاسخ کارگزاری برای «' + row.name + '»: ' + errs);
        batchNotify('err', (okCnt > 0 ? '⚠ ارسال ناقص: ' : '❌ پاسخ کارگزاری: ') + row.name, errs, row.id);
        batchBeep(true);
        if (okCnt > 0) {
          row.remainingSets = Math.max(0, row.remainingSets - execSets);
          batchCheckLeggingAfterFire(row, legOrders, sentAtMs, execSets);
        }
      }
      batchSave();
      OY.batchRenderRows();
    } finally {
      batchState.firingIds.delete(row.id);
    }
  }

  async function batchResolveIds() {
    for (const r of batchState.rows) {
      for (const l of r.legs) {
        if (l.instrumentId) {
          if (l.symbol) batchState.ordersSymInfo.set(l.instrumentId, { sym: l.symbol, src: 'ردیف ماتریس' });
          continue;
        }
        try {
          const hit = await pubSearchInstrument(l.symbol, l.assetType === 'S');
          if (hit && hit.instrumentId) {
            l.instrumentId = hit.instrumentId;
            batchState.ordersSymInfo.set(hit.instrumentId, { sym: hit.lVal18 || l.symbol, src: 'جستجوی کارگزاری' });
          }
        } catch (_) {}
      }
    }
  }

  function batchCheckCutoff(ck) {
    if (!batchState.cutoffEnabled || !batchState.armed) return false;
    const cutSecs = batchParseClockSecs(batchState.cutoffTime);
    if (cutSecs == null) return false;
    const curSecs = ck.h * 3600 + ck.m * 60 + ck.s;
    if (curSecs >= cutSecs) {
      const cutLabel = batchState.cutoffTime;
      batchDisarm('رسیدن به ساعت پایان بازار (' + cutLabel + ') — افزونه به‌صورت خودکار متوقف شد.', 'warn');
      batchLog('warn', 'توقف خودکار در ساعت تنظیمی پایان بازار (' + cutLabel + ').');
      batchNotify('warn', 'پایان ساعت بازار', 'ماتریس آفست در ساعت ' + cutLabel + ' به‌صورت خودکار متوقف شد.');
      OY.batchRenderLog();
      return true;
    }
    return false;
  }

  function batchClockTick() {
    if (!batchState.open) {
      clearInterval(batchState.clockTimer);
      batchState.clockTimer = null;
      return;
    }
    const ck = batchTehranClock();
    const s = batchClockStr(ck);
    if (s !== batchState.lastClockShown) {
      batchState.lastClockShown = s;
      const el = document.getElementById('oybClock');
      if (el) {
        el.textContent = s;
        el.title = ck.src === 'broker' ? 'ساعت هماهنگ با کارگزاری' : 'ساعت تهران (مرورگر)';
      }
    }
    batchCheckCutoff(ck);
  }

  function batchStartClockLoop() {
    if (batchState.clockTimer) clearInterval(batchState.clockTimer);
    batchState.lastClockShown = '';
    batchClockTick();
    batchState.clockTimer = setInterval(batchClockTick, 250);
  }

  async function batchPollTick() {
    if (!batchState.open || batchState.polling) return;
    batchState.polling = true;
    try {
      batchCheckCutoff(batchTehranClock());

      const authSt = await oyApiCall('STATUS', {}, 2000);
      batchState.hasAuth = !!(authSt && authSt.ok && authSt.hasAuth);

      const hasMissingId = batchState.rows.some((r) => r.legs.some((l) => !l.instrumentId));
      if (hasMissingId && Date.now() - (batchState.lastResolveAt || 0) > 6000) {
        batchState.lastResolveAt = Date.now();
        await batchResolveIds();
      }
      const idSet = new Set();
      batchState.rows.forEach((r) => r.legs.forEach((l) => { if (l.instrumentId) idSet.add(String(l.instrumentId).trim()); }));
      const ids = Array.from(idSet);
      if (ids.length) {
        let fetched = null;
        try {
          fetched = await pubFetchBatch(ids);
        } catch (_) {
          try {
            const fb = await oyApiCall('GET_BEST_LIMITS', { instrumentIds: ids }, 5000);
            if (fb && fb.ok && fb.data && fb.data.response && Array.isArray(fb.data.response.data)) {
              const limits = new Map();
              fb.data.response.data.forEach((row) => {
                if (!row || !row.instrumentId) return;
                const arr = Array.isArray(row.data) ? row.data : [];
                const top = arr.find((d) => d && Number(d.index) === 1)
                  || arr.find((d) => d && (Number(d.pMeDem) > 0 || Number(d.pMeOf) > 0))
                  || arr[0] || null;
                if (top) {
                  limits.set(String(row.instrumentId).trim(), {
                    bid: Number(top.pMeDem) || 0,
                    bidQty: Number(top.qTitMeDem) || 0,
                    ask: Number(top.pMeOf) || 0,
                    askQty: Number(top.qTitMeOf) || 0
                  });
                }
              });
              fetched = { limits, trades: new Map() };
            }
          } catch (_) {}
        }
        if (fetched) {
          const now = Date.now();
          ids.forEach((id) => {
            const prev = batchState.quotes.get(id) || {};
            const lm = fetched.limits.has(id) ? fetched.limits.get(id) : null;
            const tr = fetched.trades.has(id) ? fetched.trades.get(id) : null;
            const q = {
              bid: lm ? (Number(lm.bid) || 0) : (Number(prev.bid) || 0),
              bidQty: lm ? (Number(lm.bidQty) || 0) : (Number(prev.bidQty) || 0),
              ask: lm ? (Number(lm.ask) || 0) : (Number(prev.ask) || 0),
              askQty: lm ? (Number(lm.askQty) || 0) : (Number(prev.askQty) || 0),
              last: tr ? (Number(tr.last) || 0) : (Number(prev.last) || 0),
              close: tr ? (Number(tr.close) || 0) : (Number(prev.close) || 0),
              ts: now
            };
            batchState.quotes.set(id, q);
            hudAllQuotes.set(id, q);
          });
          batchState.lastPollAt = now;
        }
      }

      if (batchState.armed) {
        for (const r of batchState.rows) {
          if (!r.enabled || !(r.remainingSets > 0)) continue;
          const trig = batchCheckTrigger(r);
          if (trig.fire) {
            batchFireRow(r, trig, false);
          }
        }
      }
      OY.batchSyncTopUi();
      OY.batchRenderRowsLiveOnly();
    } finally {
      batchState.polling = false;
      if (batchState.open) {
        clearTimeout(batchState.pollTimer);
        batchState.pollTimer = setTimeout(batchPollTick, batchState.armed ? 700 : 1000);
      }
    }
  }

  async function batchReconcileWithBroker() {
    batchSetBanner('info', 'در حال تطبیق مستقیم موقعیت‌های اختیار و سهام با کارگزاری…');
    const [optRes, pfRes] = await Promise.all([
      oyApiCall('GET_OPT_POS', {}, 10000),
      oyApiCall('GET_PORTFOLIO', {}, 10000)
    ]);
    if ((!optRes || !optRes.ok) && (!pfRes || !pfRes.ok)) {
      batchSetBanner('err', ((optRes && optRes.message) || (pfRes && pfRes.message) || 'خطا در خواندن موجودی کارگزاری'));
      return;
    }
    const optMap = new Map();
    const optList = (optRes && optRes.ok && optRes.data && optRes.data.response && Array.isArray(optRes.data.response.data)) ? optRes.data.response.data : [];
    optList.forEach((p) => {
      if (!p || !p.instrumentId) return;
      if (p.instrumentName) batchState.ordersSymInfo.set(p.instrumentId, { sym: p.instrumentName, src: 'موقعیت‌های باز اختیار' });
      const signed = (String(p.orderSide || '').toLowerCase() === 'sell' ? -1 : 1) * (Number(p.count) || 0);
      optMap.set(p.instrumentId, (optMap.get(p.instrumentId) || 0) + signed);
      if (p.instrumentName) optMap.set('N|' + norm(p.instrumentName), (optMap.get('N|' + norm(p.instrumentName)) || 0) + signed);
    });
    const stkMap = new Map();
    const pfItems = (pfRes && pfRes.ok && pfRes.data && pfRes.data.response && pfRes.data.response.data && Array.isArray(pfRes.data.response.data.items)) ? pfRes.data.response.data.items : [];
    pfItems.forEach((it) => {
      if (!it || !it.instrumentId) return;
      const pSym = it.instrumentName || it.lVal18 || it.symbol || '';
      if (pSym) batchState.ordersSymInfo.set(it.instrumentId, { sym: pSym, src: 'پرتفوی سهام' });
      stkMap.set(it.instrumentId, (stkMap.get(it.instrumentId) || 0) + (Number(it.quantity) || 0));
    });

    let okRows = 0, warnRows = 0, reactivated = 0;
    batchState.rows.forEach((r) => {
      const diffs = [];
      let minBrokerSets = Infinity;
      r.legs.forEach((l) => {
        const haveSigned = l.assetType === 'S'
          ? (stkMap.get(l.instrumentId) || 0)
          : (optMap.has(l.instrumentId) ? optMap.get(l.instrumentId) : (optMap.get('N|' + norm(l.symbol)) || 0));
        const signOk = l.assetType === 'S' ? haveSigned >= 0 : (Math.sign(haveSigned) === l.side);
        const legSets = (signOk && l.ratio > 0) ? Math.floor(Math.abs(haveSigned) / l.ratio) : 0;
        minBrokerSets = Math.min(minBrokerSets, legSets);
        const need = l.side * (r.remainingSets * l.ratio);
        if (Math.abs(haveSigned) < Math.abs(need) || (l.assetType !== 'S' && Math.sign(haveSigned) !== Math.sign(need) && need !== 0)) {
          diffs.push(l.symbol + ': نیاز ' + fa(Math.abs(need)) + ' / کارگزاری ' + fa(Math.abs(haveSigned)));
        }
      });
      if (!Number.isFinite(minBrokerSets)) minBrokerSets = 0;
      if (minBrokerSets > 0) {
        const wasOff = !r.enabled || r.remainingSets === 0;
        if (r.remainingSets === 0) {
          r.remainingSets = minBrokerSets;
          if (minBrokerSets > r.maxSets) r.maxSets = minBrokerSets;
          if (r.linkTargetQty && Number.isFinite(r.targetPerSet) && r.targetPerSet !== 0) {
            r.target = Math.round(r.targetPerSet * minBrokerSets);
          }
          r.status = 'waiting';
          r.alertUntil = 0;
          r.statusText = 'فعال شد (' + fa(minBrokerSets) + ' ست در کارگزاری)';
        }
        r.enabled = true;
        r.cooldownUntil = 0;
        if (wasOff) reactivated++;
      }
      if (!diffs.length && minBrokerSets > 0) {
        r.reconOk = true;
        r.reconText = '✓ مطابق کارگزاری (' + fa(minBrokerSets) + ' ست)';
        okRows++;
      } else if (!diffs.length) {
        r.reconOk = true;
        r.reconText = '✓ مطابق کارگزاری';
        okRows++;
      } else {
        r.reconOk = false;
        r.reconText = '⚠ مغایرت: ' + diffs.join('، ');
        warnRows++;
      }
    });
    const reMsg = reactivated ? (' | ' + fa(reactivated) + ' ردیف مجدداً فعال شد.') : '';
    batchLog(warnRows ? 'warn' : 'ok', 'تطبیق انجام شد: ' + fa(okRows) + ' مطابق، ' + fa(warnRows) + ' دارای مغایرت' + reMsg);
    batchSetBanner(warnRows ? 'warn' : 'ok', 'تطبیق با کارگزاری انجام شد — ' + fa(okRows) + ' موقعیت مطابق و ' + fa(warnRows) + ' موقعیت دارای مغایرت است' + reMsg);
    batchSave();
    OY.batchRenderRows();
    OY.batchSyncTopUi();
  }

  async function batchResolveOrderSymbols(orders) {
    // Fresh strict map — only exact instrumentId matches are accepted (never unverified GetInstruments).
    const symMap = new Map();
    const setIfMissing = (id, sym, src) => {
      const cleanId = String(id || '').trim();
      const cleanSym = String(sym || '').trim();
      if (!cleanId || !cleanSym || symMap.has(cleanId)) return;
      symMap.set(cleanId, { sym: cleanSym, src });
    };

    // 1. Direct fields returned inside GetOrders itself (highest trust)
    orders.forEach((o) => {
      if (!o || !o.instrumentId) return;
      const direct = o.instrumentName || o.lVal18 || o.lVal18AFC || o.symbol || o.instrumentTitle || '';
      if (direct) setIfMissing(o.instrumentId, direct, 'پاسخ GetOrders');
    });

    const needIds = () => Array.from(new Set(orders.map((o) => o && String(o.instrumentId || '').trim()).filter((id) => id && !symMap.has(id))));
    if (!needIds().length) { batchState.ordersSymInfo = symMap; return; }

    // 2. Active option positions & stock portfolio (exact instrumentId match)
    try {
      const [optRes, pfRes] = await Promise.all([
        oyApiCall('GET_OPT_POS', {}, 8000),
        oyApiCall('GET_PORTFOLIO', {}, 8000)
      ]);
      const optList = (optRes && optRes.ok && optRes.data && optRes.data.response && Array.isArray(optRes.data.response.data)) ? optRes.data.response.data : [];
      optList.forEach((p) => {
        if (p && p.instrumentId && p.instrumentName) setIfMissing(p.instrumentId, p.instrumentName, 'موقعیت‌های باز اختیار');
      });
      const pfItems = (pfRes && pfRes.ok && pfRes.data && pfRes.data.response && pfRes.data.response.data && Array.isArray(pfRes.data.response.data.items)) ? pfRes.data.response.data.items : [];
      pfItems.forEach((it) => {
        if (!it || !it.instrumentId) return;
        const pSym = it.instrumentName || it.lVal18 || it.symbol || '';
        if (pSym) setIfMissing(it.instrumentId, pSym, 'پرتفوی سهام');
      });
    } catch (_) {}

    // 3. Matrix rows & SearchInstruments cache (exact instrumentId match)
    batchState.rows.forEach((r) => r.legs.forEach((l) => {
      if (l.instrumentId && l.symbol) setIfMissing(l.instrumentId, l.symbol, 'ردیف ماتریس');
    }));
    try {
      instCache.forEach((v) => {
        if (v && v.instrumentId && (v.lVal18 || v.instrumentName)) {
          setIfMissing(v.instrumentId, v.lVal18 || v.instrumentName, 'حافظه SearchInstruments');
        }
      });
    } catch (_) {}

    // 4. Verified fallback: SearchInstruments?filter=<exact instrumentId> (strict exact match on instrumentId)
    const stillMissing = needIds().slice(0, 15);
    if (stillMissing.length) {
      await Promise.allSettled(stillMissing.map(async (id) => {
        try {
          const url = PUB_API + '/SearchInstruments?filter=' + encodeURIComponent(id) +
            '&marketType=Stock&marketType=Option&marketType=OptionEnergy&marketType=Other';
          const res = await fetch(url, { method: 'GET', cache: 'no-store' });
          if (!res.ok) return;
          const j = await res.json().catch(() => null);
          const list = (j && j.response && Array.isArray(j.response.data)) ? j.response.data : [];
          const hit = list.find((x) => x && String(x.instrumentId || '').trim() === id);
          if (hit) {
            const sym = hit.lVal18 || hit.instrumentName || hit.lVal30 || '';
            if (sym) setIfMissing(id, sym, 'SearchInstruments');
          }
        } catch (_) {}
      }));
    }

    batchState.ordersSymInfo = symMap;
  }

  async function batchToggleOrdersDrawer() {
    if (batchState.ordersDrawer) {
      batchState.ordersDrawer = null;
      OY.batchRenderOrdersDrawer();
      return;
    }
    const ymd = batchTodayYmd();
    batchSetBanner('info', 'در حال دریافت معاملات و سفارش‌های امروز…');
    const res = await oyApiCall('GET_ORDERS', { historyDate: ymd }, 10000);
    if (!res || !res.ok) {
      batchSetBanner('err', (res && res.message) || 'خطا در خواندن معاملات امروز');
      return;
    }
    const list = (res.data && res.data.response && Array.isArray(res.data.response.data)) ? res.data.response.data : [];
    const sorted = list.slice().sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')));
    batchState.ordersDate = ymd;
    batchState.ordersDrawer = sorted;
    batchSetBanner('', '');
    OY.batchRenderOrdersDrawer();
    await batchResolveOrderSymbols(sorted);
    OY.batchRenderOrdersDrawer();
  }


  Object.assign(OY, {
    BATCH_STORE_KEY, BATCH_PANEL_ID, BATCH_STYLE_ID, BATCH_TOAST_ID,
    BATCH_REQ_EVT, BATCH_RES_EVT, BATCH_RECT_KEY, BATCH_MIN_STOCK_ORDER_VAL,
    oyApiCall, batchGcd, batchParseNum, batchTehranClock, batchTodayYmd,
    batchBeep, batchShowBrokerToast, batchNotify,
    batchCalcDefaultPriceBuf, batchRowPriceBuf, batchParseClockSecs,
    batchClockStr, batchState, batchLog, batchSetBanner, batchDisarm,
    batchSave, batchNormalizeRow, batchCalcPnlAtPrices, batchGetLiveQuote,
    batchCalcExecSets, batchCheckTrigger, batchCalcShieldPrice,
    batchCheckLeggingAfterFire, batchFireRow, batchResolveIds,
    batchCheckCutoff, batchClockTick, batchStartClockLoop, batchPollTick,
    batchReconcileWithBroker, batchResolveOrderSymbols, batchToggleOrdersDrawer
  });
})();
