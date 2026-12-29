// broker-08-entry-engine.js — موتور ماتریس ورود خودکار: محاسبات، شرایط ورود، شلیک
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;

  const ENTRY_STORE_KEY = 'oy_entry_matrix_state';
  const ENTRY_PANEL_ID = 'oyEntryPanel';
  const ENTRY_RECT_KEY = 'oy_entry_panel_rect';

  // ساختار state اصلی
  const entryState = {
    open: false,
    minimized: false,
    armed: false,
    hasAuth: false,
    
    // تنظیمات
    cutoffEnabled: true,
    cutoffTime: '12:59:55',
    cutoffCustom: false,
    priceMode: 'queue',           // 'queue' یا 'last'
    pollIntervalMs: 1000,
    
    // تنظیمات notification
    notifWin: true,
    notifBroker: true,
    
    // داده‌ها
    rows: [],
    quotes: new Map(),            // instrumentId -> {bid, ask, bidQty, askQty, last, at}
    
    // وضعیت
    polling: false,
    pollTimer: null,
    lastResolveAt: 0,
    lastClockShown: '',
    clockTimer: null,
    
    // لاگ
    logs: []
  };

  // تولید ID یکتا
  function entryGenId() {
    return 'entry-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
  }

  // ذخیره state
  function entrySave() {
    try {
      const data = {
        rows: entryState.rows.map(r => ({
          id: r.id,
          name: r.name,
          enabled: r.enabled,
          sets: r.sets,
          targetBreakeven: r.targetBreakeven,
          targetMonthlyReturn: r.targetMonthlyReturn,
          legs: r.legs.map(l => ({
            symbol: l.symbol,
            instrumentId: l.instrumentId,
            side: l.side,
            ratio: l.ratio,
            limitPx: l.limitPx
          })),
          stockSymbol: r.stockSymbol,
          stockPrice: r.stockPrice,
          daysToExpiry: r.daysToExpiry,
          addedAt: r.addedAt
        })),
        cutoffEnabled: entryState.cutoffEnabled,
        cutoffTime: entryState.cutoffTime,
        cutoffCustom: entryState.cutoffCustom,
        priceMode: entryState.priceMode,
        notifWin: entryState.notifWin,
        notifBroker: entryState.notifBroker
      };
      localStorage.setItem(ENTRY_STORE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('خطا در ذخیره‌سازی ماتریس ورود:', e);
    }
  }

  // بارگذاری state
  function entryLoad() {
    try {
      const raw = localStorage.getItem(ENTRY_STORE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      
      entryState.rows = (data.rows || []).map(r => ({
        id: r.id || entryGenId(),
        name: r.name || 'موقعیت',
        enabled: r.enabled !== false,
        sets: Math.max(1, Number(r.sets) || 1),
        targetBreakeven: Number(r.targetBreakeven) || 0,
        targetMonthlyReturn: Number(r.targetMonthlyReturn) || 0,
        legs: (r.legs || []).map(l => ({
          symbol: l.symbol || '',
          instrumentId: l.instrumentId || null,
          side: Number(l.side) || 1,
          ratio: Math.max(1, Number(l.ratio) || 1),
          limitPx: Number(l.limitPx) || 0,
          livePrem: 0,
          lastPrem: 0
        })),
        stockSymbol: r.stockSymbol || '',
        stockPrice: Number(r.stockPrice) || 0,
        daysToExpiry: Math.max(1, Number(r.daysToExpiry) || 1),
        currentBreakeven: 0,
        currentMonthlyReturn: 0,
        status: 'waiting',
        statusText: '',
        addedAt: r.addedAt || Date.now(),
        lastCheckAt: 0,
        firedAt: 0
      }));
      
      entryState.cutoffEnabled = data.cutoffEnabled !== false;
      entryState.cutoffTime = data.cutoffTime || '12:59:55';
      entryState.cutoffCustom = data.cutoffCustom || false;
      entryState.priceMode = data.priceMode || 'queue';
      entryState.notifWin = data.notifWin !== false;
      entryState.notifBroker = data.notifBroker !== false;
    } catch (e) {
      console.error('خطا در بارگذاری ماتریس ورود:', e);
    }
  }

  // لاگ
  function entryLog(tone, msg) {
    entryState.logs.push({
      ts: Date.now(),
      tone: tone || 'info',
      msg: String(msg || '')
    });
    if (entryState.logs.length > 100) entryState.logs.shift();
  }

  // محاسبه سربسری (Break-even)
  function entryCalcBreakeven(legs, stockPrice) {
    let totalCost = 0;
    legs.forEach(leg => {
      const price = leg.livePrem || leg.lastPrem || leg.limitPx || 0;
      totalCost += leg.side * price * leg.ratio;
    });
    return stockPrice + totalCost;
  }

  // محاسبه سود ماهانه (Monthly Return %)
  function entryCalcMonthlyReturn(breakeven, stockPrice, daysToExpiry) {
    if (daysToExpiry <= 0 || stockPrice <= 0) return 0;
    const totalReturn = (breakeven - stockPrice) / stockPrice;
    const annualizedReturn = totalReturn * (365 / daysToExpiry);
    return annualizedReturn * 100; // به درصد
  }

  // بروزرسانی محاسبات یک موقعیت
  function entryUpdateRow(row) {
    const breakeven = entryCalcBreakeven(row.legs, row.stockPrice);
    const monthlyReturn = entryCalcMonthlyReturn(breakeven, row.stockPrice, row.daysToExpiry);
    
    row.currentBreakeven = Math.round(breakeven);
    row.currentMonthlyReturn = Math.round(monthlyReturn * 10) / 10; // یک رقم اعشار
    row.lastCheckAt = Date.now();
  }

  // بررسی شرط ورود
  function entryCheckTrigger(row) {
    const breakEven = row.currentBreakeven >= row.targetBreakeven;
    const monthlyRet = row.currentMonthlyReturn >= row.targetMonthlyReturn;
    
    return {
      fire: breakEven && monthlyRet,
      breakEven,
      monthlyRet,
      breakeven: row.currentBreakeven,
      monthlyReturn: row.currentMonthlyReturn
    };
  }

  // شلیک (ارسال سفارش)
  async function entryFireRow(row) {
    if (!row || !(row.sets > 0)) return;
    
    entryLog('info', 'شروع شلیک: ' + row.name);
    row.status = 'checking';
    row.statusText = 'در حال ارسال...';
    if (OY.entryRenderRows) OY.entryRenderRows();
    
    try {
      // ساخت سفارش‌ها
      const legOrders = row.legs.map((l) => {
        const livePx = l.livePrem > 0 ? Math.round(l.livePrem) : 0;
        const orderPx = livePx || l.limitPx || 0;
        return {
          symbol: l.symbol,
          instrumentId: l.instrumentId,
          orderSide: l.side === 1 ? 'buy' : 'sell',
          qty: row.sets * l.ratio,
          price: orderPx
        };
      });
      
      // بررسی قیمت‌ها
      const badPx = legOrders.find((o) => !(o.price > 0));
      if (badPx) {
        const msg = 'قیمت معتبر برای «' + badPx.symbol + '» یافت نشد';
        row.status = 'error';
        row.statusText = msg;
        entryLog('err', msg);
        if (OY.batchNotify) {
          OY.batchNotify('err', '⚠ خطای قیمت: ' + row.name, msg);
        }
        if (OY.entryRenderRows) OY.entryRenderRows();
        return;
      }
      
      // بررسی نشست
      if (!entryState.hasAuth) {
        const msg = 'نشست کارگزاری فعال نیست';
        row.status = 'error';
        row.statusText = msg;
        entryLog('err', msg);
        if (OY.batchNotify) {
          OY.batchNotify('err', '⚠ خطای نشست: ' + row.name, msg);
        }
        if (OY.entryRenderRows) OY.entryRenderRows();
        return;
      }
      
      // بررسی instrumentId
      const missingId = legOrders.find((o) => !o.instrumentId);
      if (missingId) {
        const msg = 'شناسه «' + missingId.symbol + '» پیدا نشد';
        row.status = 'error';
        row.statusText = msg;
        entryLog('err', msg);
        if (OY.entryRenderRows) OY.entryRenderRows();
        return;
      }
      
      // ارسال سفارش‌ها
      const summaryTxt = legOrders.map((o) => 
        (o.orderSide === 'buy' ? 'خرید ' : 'فروش ') + 
        OY.fa(o.qty) + ' ' + o.symbol + ' @ ' + OY.hudFmtInt(o.price)
      ).join(' | ');
      
      entryLog('info', 'ارسال: ' + summaryTxt);
      
      const responses = await Promise.all(legOrders.map((o) => OY.oyApiCall('ORDER_ENTRY', {
        InstrumentId: o.instrumentId,
        ISensOM: o.orderSide === 'sell' ? 'Sell' : 'Buy',
        YValiOmNSC: 'Day',
        PLimSaiOM: o.price,
        QTitTotOM: o.qty
      }, 10000)));
      
      const okCnt = responses.filter((r) => r && r.ok).length;
      
      if (okCnt === legOrders.length) {
        // موفق
        row.status = 'done';
        row.statusText = '✅ ورود انجام شد';
        row.firedAt = Date.now();
        row.enabled = false;
        
        entryLog('ok', '[ورود موفق] ' + row.name + ' ← ' + summaryTxt);
        if (OY.batchNotify) {
          OY.batchNotify('ok', '✅ ورود موفق: ' + row.name, summaryTxt);
        }
        if (OY.batchBeep) OY.batchBeep(false);
      } else {
        // خطا
        const errs = responses.map((r, i) => 
          (r && r.ok ? null : (legOrders[i].symbol + ': ' + ((r && r.message) || 'خطا') + 
          (r && r.error ? ' [' + r.error + ']' : '')))
        ).filter(Boolean).join('؛ ');
        
        row.status = okCnt > 0 ? 'partial' : 'error';
        row.statusText = (okCnt > 0 ? '⚠ ناقص! ' : '❌ ') + errs;
        
        entryLog('err', '[پاسخ کارگزاری] ' + row.name + ' ← ' + errs);
        if (OY.batchNotify) {
          OY.batchNotify('err', (okCnt > 0 ? '⚠ ورود ناقص: ' : '❌ خطا: ') + row.name, errs);
        }
        if (OY.batchBeep) OY.batchBeep(true);
      }
      
      entrySave();
      if (OY.entryRenderRows) OY.entryRenderRows();
      
    } catch (e) {
      row.status = 'error';
      row.statusText = 'خطای سیستم: ' + ((e && e.message) || e);
      entryLog('err', 'خطا در شلیک ' + row.name + ': ' + ((e && e.message) || e));
      if (OY.entryRenderRows) OY.entryRenderRows();
    }
  }

  // resolve instrumentId ها
  async function entryResolveIds() {
    if (!OY.pubSearchInstrument) return;
    for (const r of entryState.rows) {
      for (const l of r.legs) {
        if (l.instrumentId) continue;
        try {
          const hit = await OY.pubSearchInstrument(l.symbol, false);
          if (hit && hit.instrumentId) {
            l.instrumentId = hit.instrumentId;
          }
        } catch (_) {}
      }
    }
  }

  // polling tick
  async function entryPollTick() {
    if (!entryState.armed || !entryState.open) {
      clearTimeout(entryState.pollTimer);
      entryState.pollTimer = null;
      entryState.polling = false;
      return;
    }
    
    if (entryState.polling) return;
    entryState.polling = true;
    
    try {
      // بررسی cutoff
      if (OY.batchCheckCutoff && entryState.cutoffEnabled) {
        const ck = OY.batchTehranClock ? OY.batchTehranClock() : { h: 12, m: 59, s: 55 };
        if (OY.batchCheckCutoff(ck)) {
          entryDisarm('رسیدن به ساعت پایان بازار', 'warn');
          return;
        }
      }
      
      // بررسی auth
      if (OY.oyApiCall) {
        try {
          const authSt = await OY.oyApiCall('STATUS', {}, 2000);
          entryState.hasAuth = !!(authSt && authSt.ok && authSt.hasAuth);
        } catch (_) {}
      }
      
      // resolve IDs اگر لازم باشد
      const hasMissingId = entryState.rows.some((r) => r.legs.some((l) => !l.instrumentId));
      if (hasMissingId && Date.now() - (entryState.lastResolveAt || 0) > 6000) {
        entryState.lastResolveAt = Date.now();
        await entryResolveIds();
      }
      
      // جمع‌آوری IDs
      const idSet = new Set();
      entryState.rows.forEach((r) => r.legs.forEach((l) => { 
        if (l.instrumentId) idSet.add(String(l.instrumentId).trim()); 
      }));
      const ids = Array.from(idSet);
      
      // دریافت قیمت‌ها
      if (ids.length && OY.pubFetchBatch) {
        try {
          const fetched = await OY.pubFetchBatch(ids);
          if (fetched) {
            const now = Date.now();
            ids.forEach((id) => {
              const lm = fetched.limits.has(id) ? fetched.limits.get(id) : null;
              const tr = fetched.trades.has(id) ? fetched.trades.get(id) : null;
              const q = {
                bid: lm ? (Number(lm.bid) || 0) : 0,
                ask: lm ? (Number(lm.ask) || 0) : 0,
                bidQty: lm ? (Number(lm.bidQty) || 0) : 0,
                askQty: lm ? (Number(lm.askQty) || 0) : 0,
                last: tr ? (Number(tr.last) || 0) : 0,
                at: now
              };
              entryState.quotes.set(id, q);
            });
          }
        } catch (_) {}
      }
      
      // بروزرسانی قیمت‌های leg ها
      entryState.rows.forEach((r) => {
        r.legs.forEach((l) => {
          if (!l.instrumentId) return;
          const q = entryState.quotes.get(String(l.instrumentId).trim());
          if (!q) return;
          
          if (entryState.priceMode === 'last') {
            l.lastPrem = q.last || 0;
            l.livePrem = l.lastPrem;
          } else {
            const side = l.side === 1 ? 'buy' : 'sell';
            l.livePrem = side === 'buy' ? (q.ask || 0) : (q.bid || 0);
            l.lastPrem = q.last || 0;
          }
        });
      });
      
      // بروزرسانی محاسبات و بررسی trigger
      for (const r of entryState.rows) {
        if (!r.enabled || r.status === 'done' || r.status === 'checking') continue;
        
        entryUpdateRow(r);
        const trig = entryCheckTrigger(r);
        
        if (trig.fire) {
          entryLog('ok', 'شرایط ورود برقرار شد: ' + r.name);
          await entryFireRow(r);
        }
      }
      
      if (OY.entryRenderRows) OY.entryRenderRows();
      
    } finally {
      entryState.polling = false;
      if (entryState.armed && entryState.open) {
        clearTimeout(entryState.pollTimer);
        entryState.pollTimer = setTimeout(entryPollTick, entryState.pollIntervalMs);
      }
    }
  }

  // مسلح‌سازی
  function entryArm() {
    entryState.armed = true;
    entryLog('warn', 'مسلح‌سازی انجام شد');
    clearTimeout(entryState.pollTimer);
    entryPollTick();
  }

  // غیرمسلح‌سازی
  function entryDisarm(reason, tone) {
    const wasArmed = entryState.armed;
    entryState.armed = false;
    clearTimeout(entryState.pollTimer);
    entryState.pollTimer = null;
    if (reason) entryLog(tone || (wasArmed ? 'warn' : 'info'), reason);
  }

  // افزودن موقعیت
  function entryAddPosition(config) {
    const row = {
      id: entryGenId(),
      name: config.name || 'موقعیت جدید',
      enabled: true,
      sets: Math.max(1, Number(config.sets) || 1),
      targetBreakeven: Number(config.targetBreakeven) || 0,
      targetMonthlyReturn: Number(config.targetMonthlyReturn) || 0,
      legs: (config.legs || []).map(l => ({
        symbol: l.symbol || '',
        instrumentId: l.instrumentId || null,
        side: Number(l.side) || 1,
        ratio: Math.max(1, Number(l.ratio) || 1),
        limitPx: Number(l.limitPx) || 0,
        livePrem: 0,
        lastPrem: 0
      })),
      stockSymbol: config.stockSymbol || '',
      stockPrice: Number(config.stockPrice) || 0,
      daysToExpiry: Math.max(1, Number(config.daysToExpiry) || 1),
      currentBreakeven: 0,
      currentMonthlyReturn: 0,
      status: 'waiting',
      statusText: '',
      addedAt: Date.now(),
      lastCheckAt: 0,
      firedAt: 0
    };
    
    entryUpdateRow(row);
    entryState.rows.push(row);
    entrySave();
    entryLog('ok', 'موقعیت جدید اضافه شد: ' + row.name);
    
    return row;
  }

  // حذف موقعیت
  function entryRemovePosition(id) {
    const idx = entryState.rows.findIndex(r => r.id === id);
    if (idx < 0) return;
    const name = entryState.rows[idx].name;
    entryState.rows.splice(idx, 1);
    entrySave();
    entryLog('info', 'موقعیت حذف شد: ' + name);
  }

  // Export به OY
  Object.assign(OY, {
    ENTRY_STORE_KEY,
    ENTRY_PANEL_ID,
    ENTRY_RECT_KEY,
    entryState,
    entryGenId,
    entrySave,
    entryLoad,
    entryLog,
    entryCalcBreakeven,
    entryCalcMonthlyReturn,
    entryUpdateRow,
    entryCheckTrigger,
    entryFireRow,
    entryResolveIds,
    entryPollTick,
    entryArm,
    entryDisarm,
    entryAddPosition,
    entryRemovePosition
  });

  // بارگذاری اولیه
  entryLoad();
})();
