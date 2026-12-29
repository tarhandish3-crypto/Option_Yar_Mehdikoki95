// broker-04-hud-calc.js — دریافت مظنه زنده عمومی، متادیتای قراردادها، محاسبات سود/زیان/آفست و گارد عددی
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const { SEL, isStrategy, norm, rows, toNum } = OY;

  // =========================================================================
  // پنجره‌های شناور نمودار زنده سود و زیان در کارگزاری (بدون توکن و بدون وب‌سوکت)
  // =========================================================================
  const PUB_API = 'https://khobregan.tsetab.ir/api/red/api/PublicMessages';
  const HUD_STORE_LIST = 'oy_broker_hud_list_v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const instCache = new Map();
  const HUDS = [];
  const hudAllQuotes = new Map();

  const fa = (v, d) => {
    if (!Number.isFinite(v)) return '—';
    return v.toLocaleString('fa-IR', { maximumFractionDigits: d == null ? 0 : d });
  };
  const money = (v) => {
    if (!Number.isFinite(v)) return '—';
    const r = Math.round(v);
    return r < 0 ? '\u2066−' + fa(Math.abs(r)) + '\u2069' : fa(Math.abs(r));
  };
  const pctStr = (v, d) => {
    if (!Number.isFinite(v)) return '—';
    const dec = d == null ? 2 : d;
    const absV = Math.abs(v);
    const s = fa(absV, dec) + '٪';
    return (v < 0 && absV >= Math.pow(10, -dec) * 0.5) ? '\u2066−' + s + '\u2069' : s;
  };
  const fmtClock = (hEven) => {
    const s = String(hEven || '').replace(/\D/g, '');
    if (s.length < 5) return '';
    const p = s.padStart(6, '0');
    return p.slice(0, 2) + ':' + p.slice(2, 4) + ':' + p.slice(4, 6);
  };
  const escHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  async function pubSearchInstrument(sym, preferStock) {
    const clean = String(sym || '').trim();
    if (!clean) return null;
    const key = (preferStock ? 'S|' : 'A|') + norm(clean);
    if (instCache.has(key)) return instCache.get(key);
    const url = PUB_API + '/SearchInstruments?filter=' + encodeURIComponent(clean) +
      '&marketType=Stock&marketType=Option&marketType=OptionEnergy&marketType=Other';
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP_' + res.status);
    const json = await res.json();
    const list = (json && json.response && Array.isArray(json.response.data)) ? json.response.data : [];
    const target = norm(clean);
    let hit = null;
    if (preferStock) {
      hit = list.find((x) => norm(x.lVal18) === target && (x.marketType === 'Stock' || x.marketType === 'Other'))
        || list.find((x) => norm(x.lVal18) === target)
        || null;
    } else {
      hit = list.find((x) => norm(x.lVal18) === target) || null;
    }
    if (hit && hit.instrumentId) {
      instCache.set(key, hit);
      return hit;
    }
    return null;
  }

  function guessStockNameFromTitle(lVal30) {
    const t = String(lVal30 || '').trim();
    const m = t.match(/^اختیار\s*[خف]\s+([^-–—]+)/);
    return m ? m[1].trim() : '';
  }

  function jalaliToDaysLeft(str) {
    const m = norm(str).match(/(\d{2,4})\/(\d{1,2})\/(\d{1,2})/);
    if (!m) return null;
    let jy = parseInt(m[1], 10);
    if (jy < 100) jy += 1400;
    const jm = parseInt(m[2], 10), jd = parseInt(m[3], 10);
    if (!(jy >= 1390 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31)) return null;
    let gy = jy <= 979 ? 621 : 1600;
    const j = jy <= 979 ? jy : jy - 979;
    let days = (365 * j) + Math.floor(j / 33) * 8 + Math.floor(((j % 33) + 3) / 4) + 78 + jd + (jm < 7 ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy += 400 * Math.floor(days / 146097); days %= 146097;
    if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
    gy += 4 * Math.floor(days / 1461); days %= 1461;
    if (days > 365) {
      gy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let gd = days + 1, gm;
    const sal = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (gm = 1; gm <= 12 && gd > sal[gm]; gm++) gd -= sal[gm];
    const expMs = Date.UTC(gy, gm - 1, gd);
    const now = new Date();
    const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.max(0, Math.round((expMs - todayMs) / 86400000));
  }

  function parseLval30Meta(item, sym) {
    if (!item) return null;
    const lVal30 = String(item.lVal30 || '').trim();
    const isOpt = (item.marketType === 'Option' || item.marketType === 'OptionEnergy') || /^اختیار/.test(lVal30);
    if (!isOpt) {
      return {
        symbol: String(item.lVal18 || sym || '').trim(),
        type: 'S',
        K: null,
        size: 1,
        stockName: String(item.lVal18 || sym || '').trim(),
        days: null
      };
    }
    const m = lVal30.match(/^اختیار\s*([خف])\s+([^-–—]+)[-\s]+([\d,٬۰-۹]+)(?:[-\s]+([\d\/۰-۹]+))?/);
    const type = m ? (m[1] === 'ف' ? 'P' : 'C') : (String(sym || '').startsWith('ط') ? 'P' : 'C');
    const stockName = m ? m[2].trim() : guessStockNameFromTitle(lVal30);
    const K = (m && toNum(m[3])) || Number(item.strikePrice) || 0;
    const size = Number(item.contractSize) > 0 ? Number(item.contractSize) : 1000;
    const days = m && m[4] ? jalaliToDaysLeft(m[4]) : null;
    return {
      symbol: String(item.lVal18 || sym || '').trim(),
      type,
      K,
      size,
      stockName,
      days
    };
  }

  async function lookupIdbContracts(symbols) {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'BROKER_LOOKUP_CONTRACTS', symbols });
      return (res && res.ok && res.map) ? res.map : {};
    } catch (e) { return {}; }
  }

  async function resolveSingleLegMeta(symbol, side, qty, idbMap) {
    const clean = String(symbol || '').trim();
    if (!clean) return null;
    const k = norm(clean);
    const cached = idbMap && idbMap[k];
    if (cached && cached.K > 0) {
      return {
        leg: {
          symbol: cached.symbol || clean,
          type: cached.type === 'P' ? 'P' : 'C',
          side: side === -1 ? -1 : 1,
          K: Number(cached.K),
          prem: 0,
          qty: Math.max(1, Math.round(Number(qty) || 1)),
          days: Number.isFinite(Number(cached.days)) ? Number(cached.days) : null
        },
        size: Number(cached.size) > 0 ? Number(cached.size) : 1000,
        stockName: cached.stockName || ''
      };
    }
    let item = null;
    try { item = await pubSearchInstrument(clean, false); } catch (e) {}
    const parsed = parseLval30Meta(item, clean);
    if (!parsed) return null;
    if (parsed.type !== 'S' && !(parsed.K > 0)) return null;
    return {
      leg: {
        symbol: parsed.symbol || clean,
        type: parsed.type,
        side: side === -1 ? -1 : 1,
        K: parsed.type === 'S' ? null : parsed.K,
        prem: 0,
        qty: Math.max(1, Math.round(Number(qty) || 1)),
        days: parsed.type === 'S' ? null : parsed.days
      },
      size: parsed.size || 1000,
      stockName: parsed.stockName || ''
    };
  }

  async function scrapeStrategyFormMeta() {
    if (!isStrategy()) return null;
    const rowEls = rows().filter((r) => {
      const sp = r.querySelector(SEL.title);
      return sp && sp.textContent.trim();
    });
    if (!rowEls.length) return null;
    const rawLegs = rowEls.map((r) => {
      const sym = r.querySelector(SEL.title).textContent.trim();
      const qInp = r.querySelector(SEL.qty);
      const qty = Math.max(1, Math.round(toNum(qInp ? qInp.value : '1')) || 1);
      const isBuy = !!r.querySelector(SEL.side + ' div.buy.-isActive');
      return { symbol: sym, side: isBuy ? 1 : -1, qty };
    }).filter((x) => x.symbol);
    if (!rawLegs.length) return null;

    const idbMap = await lookupIdbContracts(rawLegs.map((x) => x.symbol));
    const legs = [];
    let size = 1000, stockName = '';
    for (const rl of rawLegs) {
      const resolved = await resolveSingleLegMeta(rl.symbol, rl.side, rl.qty, idbMap);
      if (!resolved) continue;
      legs.push(resolved.leg);
      if (resolved.leg.type !== 'S' && resolved.size > 0) size = resolved.size;
      if (!stockName && resolved.stockName) stockName = resolved.stockName;
    }
    if (!legs.length) return null;
    const hdr = document.querySelector(SEL.headerTitle);
    const title = (hdr && hdr.value && hdr.value.trim()) ? hdr.value.trim() : 'استراتژی کارگزاری';
    return {
      title,
      stockName,
      size,
      ref: 0,
      feeEntry: true,
      feeEx: true,
      exMode: 'all',
      legs
    };
  }

  async function pubFetchBatch(instrumentIds) {
    const ids = Array.from(new Set((instrumentIds || []).map((x) => String(x || '').trim()).filter(Boolean)));
    if (!ids.length) return { limits: new Map(), trades: new Map() };
    const body = JSON.stringify({ instrumentIds: ids });
    const opts = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/plain, */*',
        'ngsw-bypass': ''
      },
      cache: 'no-store',
      body
    };
    const [limSettled, trdSettled] = await Promise.allSettled([
      fetch(PUB_API + '/GetBestLimits', opts),
      fetch(PUB_API + '/InstTrades', opts)
    ]);
    const limits = new Map();
    let limOk = false;
    if (limSettled.status === 'fulfilled' && limSettled.value && limSettled.value.ok) {
      limOk = true;
      const limJson = await limSettled.value.json().catch(() => null);
      const limData = (limJson && limJson.response && Array.isArray(limJson.response.data)) ? limJson.response.data : [];
      limData.forEach((row) => {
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
    }
    const trades = new Map();
    let trdOk = false;
    if (trdSettled.status === 'fulfilled' && trdSettled.value && trdSettled.value.ok) {
      trdOk = true;
      const trdJson = await trdSettled.value.json().catch(() => null);
      const trdData = (trdJson && trdJson.response && Array.isArray(trdJson.response.data)) ? trdJson.response.data : [];
      trdData.forEach((row) => {
        if (!row || !row.instrumentId) return;
        trades.set(String(row.instrumentId).trim(), {
          last: Number(row.pDrCotVal) || 0,
          close: Number(row.pClosing) || 0,
          yesterday: Number(row.yesterdayPrice) || 0,
          hEven: row.hEven || ''
        });
      });
    }
    if (!limOk && !trdOk) {
      const code = limSettled.status === 'fulfilled' && limSettled.value ? ('LIMITS_HTTP_' + limSettled.value.status) : 'FETCH_ERR';
      throw new Error(code);
    }
    return { limits, trades };
  }

  function hudDefaultRates(r) {
    const d = { stBuyFee: 0.3712, stSellFee: 0.88, optBuyFee: 0.1, optSellFee: 0.1, exFee: 0.05, transferFee: 0.5, defFee: 0.1 };
    if (!r || typeof r !== 'object') return d;
    Object.keys(d).forEach((k) => { if (Number.isFinite(Number(r[k]))) d[k] = Number(r[k]); });
    return d;
  }

  const HUD_TAX_EXEMPT_DEF = ['اهرم', 'جوانه.ک', 'دارونو', 'هم تراز', 'اطلس', 'توان', 'کاریس', 'موج', 'طعام', 'شتاب', 'جهش', 'سرو'];
  function hudSymExempt(st) {
    const raw = String((st && st.stockName) || '').trim();
    if (!raw) return false;
    const nk = norm(raw);
    const list = (st && Array.isArray(st.taxExemptSyms)) ? st.taxExemptSyms : HUD_TAX_EXEMPT_DEF;
    return list.some((t) => norm(t) === nk);
  }
  function hudExCost(l, q, R, st) {
    const Kq = (l.K || 0) * q;
    let c = (R.exFee || 0) / 100 * Kq;
    const tr = (st && hudSymExempt(st)) ? 0 : (R.transferFee || 0);
    if ((l.type === 'C' && l.side === -1) || (l.type === 'P' && l.side === 1)) {
      c += tr / 100 * Kq;
    }
    return c;
  }
  function hudIsLegCovered(target, st) {
    if (!target || target.type === 'S' || target.side !== -1 || target.on === false) return false;
    const L = Array.isArray(st && st.legs) ? st.legs : [];
    const cs = (st && st.size > 0) ? st.size : 1;
    if (target.type === 'C') {
      let stockPool = 0;
      const longCalls = [], shortCalls = [];
      L.forEach((x) => {
        if (!x || x.on === false || !(x.qty > 0)) return;
        if (x.type === 'S' && x.side === 1) stockPool += x.qty;
        else if (x.type === 'C' && Number.isFinite(x.K) && x.K > 0) {
          if (x.side === 1) longCalls.push({ K: x.K, rem: x.qty * cs });
          else if (x.side === -1) shortCalls.push({ ref: x, K: x.K, rem: x.qty * cs });
        }
      });
      longCalls.sort((a, b) => a.K - b.K);
      shortCalls.sort((a, b) => a.K - b.K);
      shortCalls.forEach((sc) => {
        for (let i = 0; i < longCalls.length && sc.rem > 1e-6; i++) {
          if (longCalls[i].K <= sc.K && longCalls[i].rem > 1e-6) {
            const take = Math.min(sc.rem, longCalls[i].rem);
            sc.rem -= take; longCalls[i].rem -= take;
          }
        }
        if (sc.rem > 1e-6 && stockPool > 1e-6) {
          const takeS = Math.min(sc.rem, stockPool);
          sc.rem -= takeS; stockPool -= takeS;
        }
      });
      for (let j = 0; j < shortCalls.length; j++) if (shortCalls[j].ref === target) return shortCalls[j].rem <= 1e-6;
      return false;
    }
    if (target.type === 'P') {
      let shortStockPool = 0;
      const longPuts = [], shortPuts = [];
      L.forEach((x) => {
        if (!x || x.on === false || !(x.qty > 0)) return;
        if (x.type === 'S' && x.side === -1) shortStockPool += x.qty;
        else if (x.type === 'P' && Number.isFinite(x.K) && x.K > 0) {
          if (x.side === 1) longPuts.push({ K: x.K, rem: x.qty * cs });
          else if (x.side === -1) shortPuts.push({ ref: x, K: x.K, rem: x.qty * cs });
        }
      });
      longPuts.sort((a, b) => b.K - a.K);
      shortPuts.sort((a, b) => b.K - a.K);
      shortPuts.forEach((sp) => {
        for (let i = 0; i < longPuts.length && sp.rem > 1e-6; i++) {
          if (longPuts[i].K >= sp.K && longPuts[i].rem > 1e-6) {
            const take = Math.min(sp.rem, longPuts[i].rem);
            sp.rem -= take; longPuts[i].rem -= take;
          }
        }
        if (sp.rem > 1e-6 && shortStockPool > 1e-6) {
          const takeS = Math.min(sp.rem, shortStockPool);
          sp.rem -= takeS; shortStockPool -= takeS;
        }
      });
      for (let j = 0; j < shortPuts.length; j++) if (shortPuts[j].ref === target) return shortPuts[j].rem <= 1e-6;
      return false;
    }
    return false;
  }
  function hudSameLegExp(a, b) {
    if (!a || !b) return true;
    const ae = String(a.end || '').trim(), be = String(b.end || '').trim();
    if (ae && be) return ae === be;
    const ad = Number(a.days), bd = Number(b.days);
    if (Number.isFinite(ad) && ad > 0 && Number.isFinite(bd) && bd > 0) return Math.abs(ad - bd) < 0.5;
    return true;
  }
  function hudIsLegCoveredDiffExp(target, st) {
    if (!target || target.type === 'S' || target.side !== -1 || target.on === false) return false;
    const L = Array.isArray(st && st.legs) ? st.legs : [];
    const cs = (st && st.size > 0) ? st.size : 1;
    const longs = [], shorts = [];
    if (target.type === 'C') {
      L.forEach((x) => {
        if (!x || x.on === false || !(x.qty > 0)) return;
        if (x.type === 'C' && Number.isFinite(x.K) && x.K > 0) {
          if (x.side === 1) longs.push({ K: x.K, rem: x.qty * cs, leg: x });
          else if (x.side === -1) shorts.push({ ref: x, K: x.K, rem: x.qty * cs, leg: x, diffExp: false });
        }
      });
      longs.sort((a, b) => a.K - b.K);
      shorts.sort((a, b) => a.K - b.K);
      shorts.forEach((sc) => {
        for (let i = 0; i < longs.length && sc.rem > 1e-6; i++) {
          if (longs[i].K <= sc.K && longs[i].rem > 1e-6) {
            const take = Math.min(sc.rem, longs[i].rem);
            if (take > 1e-6 && !hudSameLegExp(sc.leg, longs[i].leg)) sc.diffExp = true;
            sc.rem -= take; longs[i].rem -= take;
          }
        }
      });
      for (let j = 0; j < shorts.length; j++) if (shorts[j].ref === target) return !!shorts[j].diffExp;
      return false;
    }
    if (target.type === 'P') {
      L.forEach((x) => {
        if (!x || x.on === false || !(x.qty > 0)) return;
        if (x.type === 'P' && Number.isFinite(x.K) && x.K > 0) {
          if (x.side === 1) longs.push({ K: x.K, rem: x.qty * cs, leg: x });
          else if (x.side === -1) shorts.push({ ref: x, K: x.K, rem: x.qty * cs, leg: x, diffExp: false });
        }
      });
      longs.sort((a, b) => b.K - a.K);
      shorts.sort((a, b) => b.K - a.K);
      shorts.forEach((sp) => {
        for (let i = 0; i < longs.length && sp.rem > 1e-6; i++) {
          if (longs[i].K >= sp.K && longs[i].rem > 1e-6) {
            const take = Math.min(sp.rem, longs[i].rem);
            if (take > 1e-6 && !hudSameLegExp(sp.leg, longs[i].leg)) sp.diffExp = true;
            sp.rem -= take; longs[i].rem -= take;
          }
        }
      });
      for (let k = 0; k < shorts.length; k++) if (shorts[k].ref === target) return !!shorts[k].diffExp;
      return false;
    }
    return false;
  }
  function hudLegMarginProfit(st, l) {
    if (!st || !l || l.type === 'S' || l.side !== -1 || !(l.K > 0) || !(l.qty > 0)) return 0;
    const covered = hudIsLegCovered(l, st);
    const marginOn = (l.marginOn !== undefined) ? !!l.marginOn : !covered;
    if (!marginOn) return 0;
    const days = (Number.isFinite(Number(l.days)) && Number(l.days) > 0) ? Number(l.days) : 0;
    const rate = (Number.isFinite(Number(st.marginRate)) && Number(st.marginRate) >= 0) ? Number(st.marginRate) : 30;
    if (!(days > 0) || !(rate > 0)) return 0;
    /* مبالغ marginManual/marginAmt برای تعداد اولیهٔ ارسالی‌اند؛ با ویرایش تعداد در HUD متناسب مقیاس می‌شوند */
    const qScaleM = (Number.isFinite(l.origQty) && l.origQty > 0) ? (l.qty / l.origQty) : 1;
    let mAmt = (l.marginManual > 0) ? Number(l.marginManual) * qScaleM : 0;
    if (!(mAmt > 0) && l.marginAmt > 0) {
      const curS = (Number.isFinite(st.spotRef) && st.spotRef > 0) ? st.spotRef : 0;
      const refS = (Number.isFinite(st.marginRef) && st.marginRef > 0) ? st.marginRef : 0;
      if (!(curS > 0 && refS > 0) || Math.abs(curS - refS) / refS < 0.005) {
        mAmt = Number(l.marginAmt) * qScaleM;
      }
    }
    if (!(mAmt > 0)) {
      const S0 = (Number.isFinite(st.spotRef) && st.spotRef > 0) ? st.spotRef : ((Number.isFinite(st.sentRef) && st.sentRef > 0) ? st.sentRef : 0);
      if (!(S0 > 0)) return 0;
      const mA = Number.isFinite(Number(st.marginA)) ? Number(st.marginA) : 20;
      const mB = Number.isFinite(Number(st.marginB)) ? Number(st.marginB) : 10;
      const mC = Number.isFinite(Number(st.marginC)) && Number(st.marginC) >= 1 ? Number(st.marginC) : 10000;
      const cs = (st.size > 0) ? st.size : 1;
      const otm = l.type === 'C' ? Math.max(0, l.K - S0) : Math.max(0, S0 - l.K);
      const optClose = Number.isFinite(l.livePrem) ? l.livePrem : (Number(l.sentPrem) || 0);
      const f1 = ((mA / 100) * S0 - otm) * cs;
      const f2 = (mB / 100) * l.K * cs;
      const raw = Math.max(f1, f2);
      const initPerC = Math.ceil(Math.max(0, raw) / mC) * mC;
      mAmt = Math.round((optClose * cs + initPerC) * l.qty);
    }
    return mAmt > 0 ? (mAmt * (rate / 100) * (days / 365)) : 0;
  }

  function hudPnlParts(st, S, fe, fx, skipMargin) {
    const R = st.rates, sz = st.size > 0 ? st.size : 1, all = st.exMode !== 'itm';
    return st.legs.map((l) => {
      const s = l.side, prem = Number.isFinite(l.livePrem) ? l.livePrem : (Number(l.sentPrem) || 0);
      let total = 0;
      if (l.type === 'S') {
        const n = l.qty;
        total += s * (S - prem) * n;
        if (fe) total -= (s === 1 ? R.stBuyFee : R.stSellFee) / 100 * prem * n;
        return total;
      }
      const q = l.qty * sz;
      const intr = l.type === 'C' ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0);
      total += s * (intr - prem) * q;
      if (fe) total -= (s === 1 ? R.optBuyFee : R.optSellFee) / 100 * prem * q;
      if (fx && (all || intr > 0)) total -= hudExCost(l, q, R, st);
      if (!skipMargin) total -= hudLegMarginProfit(st, l);
      return total;
    });
  }

  function hudPnl(st, S, fe, fx, skipMargin) {
    let t = 0;
    const arr = hudPnlParts(st, S, fe, fx, skipMargin);
    for (let i = 0; i < arr.length; i++) t += arr[i];
    return t;
  }

  function hudLegCash(st, l, fe) {
    const R = st.rates, isS = l.type === 'S', sz = st.size > 0 ? st.size : 1;
    const q = isS ? l.qty : l.qty * sz;
    const prem = Number.isFinite(l.livePrem) ? l.livePrem : (Number(l.sentPrem) || 0);
    const V = prem * q;
    const rate = isS ? (l.side === 1 ? R.stBuyFee : R.stSellFee) : (l.side === 1 ? R.optBuyFee : R.optSellFee);
    const fee = fe ? V * rate / 100 : 0;
    return -l.side * V - fee;
  }

  function hudCalcStats(st) {
    const L = st.legs, sz = st.size > 0 ? st.size : 1, fe = st.feeEntry, fx = st.feeEx;
    const f = (x) => hudPnl(st, x, fe, fx);
    const g = (x) => hudPnl(st, x, false, false, true);
    let maxK = 1, shares = 0, net = 0;
    L.forEach((l) => {
      const prem = Number.isFinite(l.livePrem) ? l.livePrem : (Number(l.sentPrem) || 0);
      const p = l.type === 'S' ? prem : (l.K || 0);
      if (p > maxK) maxK = p;
      shares += l.type === 'S' ? l.qty : l.qty * sz;
      net += hudLegCash(st, l, fe);
    });
    const H = maxK * 3, eps = H * 1e-9, pts = [0];
    L.forEach((l) => { if (l.type !== 'S' && Number.isFinite(l.K) && l.K > 0 && l.K < H) pts.push(l.K); });
    pts.push(H);
    pts.sort((x, y) => x - y);
    const P = [];
    pts.forEach((x) => { if (!P.length || x - P[P.length - 1] > eps * 4) P.push(x); });
    const smp = [];
    let best = -Infinity, worst = Infinity, gb = -Infinity, gw = Infinity;
    const add = (x, v) => { smp.push([x, v]); if (v > best) best = v; if (v < worst) worst = v; };
    P.forEach((x, k) => {
      const gv = g(x); if (gv > gb) gb = gv; if (gv < gw) gw = gv;
      if (k === 0 || k === P.length - 1) { add(x, f(x)); return; }
      add(x, f(x - eps)); add(x, f(x)); add(x, f(x + eps));
    });
    const slope = f(H * 2) - f(H), thr = 1e-6 * H * Math.max(shares, 1);
    let sc = 1;
    smp.forEach((q) => { sc = Math.max(sc, Math.abs(q[1])); });
    const zt = sc * 1e-9, jt = sc * 1e-6;
    const sg = (v) => Math.abs(v) <= zt ? 0 : (v > 0 ? 1 : -1);
    const bes = [], jumps = [];
    let lastS = 0, lastX = 0, lastV = 0, zeroX = null, px = null, pv = 0;
    smp.forEach((q) => {
      const x = q[0], v = q[1], s0 = sg(v);
      const jump = px != null && Math.abs(x - px) <= eps * 4 && Math.abs(v - pv) > jt;
      px = x; pv = v;
      if (s0 === 0) { if (zeroX == null) zeroX = x; return; }
      if (lastS !== 0) {
        if (zeroX != null) bes.push(zeroX);
        else if (s0 !== lastS) { if (jump) jumps.push(x); else bes.push(lastX + lastV / (lastV - v) * (x - lastX)); }
      }
      lastS = s0; lastX = x; lastV = v; zeroX = null;
    });
    const tS = Math.abs(slope) > thr ? (slope > 0 ? 1 : -1) : 0, per = slope / H;
    if (lastS !== 0 && tS !== 0) {
      if (zeroX != null) bes.push(zeroX);
      else if (tS === -lastS) bes.push(lastX - lastV / per);
    }
    let base = net < 0 ? -net : NaN;
    if (!(base > 0) && !(slope < -thr) && worst < 0) base = -worst;
    if (!(base > 0)) base = NaN;
    let days = NaN;
    L.forEach((l) => { if (l.type !== 'S' && Number.isFinite(l.days) && l.days > 0 && !(days >= l.days)) days = l.days; });
    return { best, worst, unlimitedProfit: slope > thr, unlimitedLoss: slope < -thr, bes, jumps, net, base, days, grossBest: gb, grossWorst: gw };
  }

  function hudParseNum(str) {
    if (str == null) return NaN;
    let s = String(str).trim();
    if (!s) return NaN;
    const faDigits = '۰۱۲۳۴۵۶۷۸۹', arDigits = '٠١٢٣٤٥٦٧٨٩';
    s = s.replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d))).replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)));
    s = s.replace(/[,٬\s\u200c]/g, '').replace(/[−–]/g, '-');
    if (!s || s === '-' || s === '.') return NaN;
    const v = Number(s);
    return Number.isFinite(v) ? v : NaN;
  }

  function hudFmtInt(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '';
    const r = Math.round(n);
    const neg = r < 0;
    const s = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return neg ? '-' + s : s;
  }

  function hudBindNumericGuard(el, allowNeg) {
    if (!el || el._oyNumGuard) return;
    el._oyNumGuard = true;
    el.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key;
      if (!k || k.length > 1) return; // Allow Backspace, Delete, Tab, Enter, Escape, Arrows, Home, End, etc.
      if (/^[0-9۰-۹٠-٩]$/.test(k)) return;
      if (allowNeg && (k === '-' || k === '−')) {
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : 0;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
        const val = String(el.value || '');
        const hasMinus = /^[\-−]/.test(val.trimStart());
        if (start === 0 && (!hasMinus || end > 0)) return;
      }
      ev.preventDefault();
    });
  }

  function hudApplyLiveThousands(el, allowNeg) {
    if (!el) return;
    const oldVal = el.value;
    const selStart = typeof el.selectionStart === 'number' ? el.selectionStart : oldVal.length;
    const faDigits = '۰۱۲۳۴۵۶۷۸۹', arDigits = '٠١٢٣٤٥٦٧٨٩';
    const normMinus = (str) => String(str).replace(/[−–—]/g, '-');
    const normDigits = (str) => normMinus(str)
      .replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)))
      .replace(/[^\d]/g, '');
    const rawTrim = normMinus(oldVal).trimStart();
    const isNeg = !!allowNeg && rawTrim.startsWith('-');
    const digitsBefore = normDigits(oldVal.slice(0, selStart)).length;
    let digits = normDigits(oldVal);
    if (!digits) {
      const onlySign = isNeg ? '-' : '';
      if (oldVal !== onlySign) {
        el.value = onlySign;
        if (onlySign && typeof el.setSelectionRange === 'function') {
          try { el.setSelectionRange(1, 1); } catch (_) {}
        }
      }
      return;
    }
    const stripped = digits.replace(/^0+(?=\d)/, '');
    const droppedLead = digits.length - stripped.length;
    digits = stripped;
    const formatted = (isNeg ? '-' : '') + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (formatted !== oldVal) {
      el.value = formatted;
      if (typeof el.setSelectionRange === 'function') {
        const targetDigits = Math.max(0, digitsBefore - droppedLead);
        let pos = isNeg ? 1 : 0, seen = 0;
        if (targetDigits === 0 && isNeg && selStart === 0) pos = 0;
        else {
          while (pos < formatted.length && seen < targetDigits) {
            if (/\d/.test(formatted[pos])) seen++;
            pos++;
          }
        }
        try { el.setSelectionRange(pos, pos); } catch (_) {}
      }
    }
  }

  function hudCalcOffset(st) {
    const R = st.rates || hudDefaultRates(), sz = st.size > 0 ? st.size : 1;
    const realized = Number.isFinite(st.realizedPnl) ? st.realizedPnl : 0;
    let grossRem = 0, feRem = 0, fxRem = 0, netRem = 0, offCash = 0, missing = 0;
    const legRes = st.legs.map((l) => {
      const isS = l.type === 'S';
      const units = isS ? l.qty : l.qty * sz;
      const entryPx = Number(l.sentPrem) || 0;
      const isZeroOk = !!(!isS && l.side === 1 && (l.noBookZero || (l.locked && Number(l.manualPrem) === 0)));
      const exitPx = Number.isFinite(l.livePrem) && l.livePrem > 0 ? Number(l.livePrem) : 0;
      const feRate = isS ? (l.side === 1 ? R.stBuyFee : R.stSellFee) : (l.side === 1 ? R.optBuyFee : R.optSellFee);
      const fxRate = isS ? (l.side === 1 ? R.stSellFee : R.stBuyFee) : (l.side === 1 ? R.optSellFee : R.optBuyFee);
      const qScale = (Number.isFinite(l.origQty) && l.origQty > 0) ? (l.qty / l.origQty) : 1;
      const legFe = st.feeEntry ? (Number.isFinite(l.entryFeeRem) ? (l.entryFeeRem * qScale) : (feRate / 100 * entryPx * units)) : 0;
      feRem += legFe;
      if (!(exitPx > 0) && !isZeroOk) {
        missing++;
        return { exitPx: 0, gross: 0, fe: legFe, fx: 0, net: 0, cash: 0, ok: false };
      }
      const entryVal = Number.isFinite(l.entrySignedVal) ? (l.entrySignedVal * qScale) : (l.side * entryPx * units);
      const legGross = l.side * exitPx * units - entryVal;
      const legFx = st.feeEx ? (fxRate / 100 * exitPx * units) : 0;
      const legNet = legGross - legFe - legFx;
      const legCash = l.side * exitPx * units - legFx;
      grossRem += legGross;
      fxRem += legFx;
      netRem += legNet;
      offCash += legCash;
      return { exitPx, gross: legGross, fe: legFe, fx: legFx, net: legNet, cash: legCash, ok: true };
    });
    const totalNet = netRem + realized;
    const totalGross = grossRem + realized;
    const feesTotal = feRem + fxRem;
    let base = Number.isFinite(st.basis) && st.basis > 0 ? st.basis : NaN;
    if (!(base > 0)) {
      let sumCost = 0;
      st.legs.forEach((l) => {
        const units = l.type === 'S' ? l.qty : l.qty * sz;
        const qScale = (Number.isFinite(l.origQty) && l.origQty > 0) ? (l.qty / l.origQty) : 1;
        const ev = Number.isFinite(l.entrySignedVal) ? (l.entrySignedVal * qScale) : (l.side * (Number(l.sentPrem) || 0) * units);
        sumCost += Math.abs(ev);
      });
      if (sumCost > 0) base = sumCost;
    }
    let days = NaN;
    st.legs.forEach((l) => { if (l.type !== 'S' && Number.isFinite(l.days) && l.days > 0 && !(days >= l.days)) days = l.days; });
    return {
      mode: 'offset',
      grossRem, feRem, fxRem, netRem, offCash,
      realized, totalNet, totalGross, feesTotal,
      base, days, missing, legRes
    };
  }

  function hudRecordOffsetSample(hud, offObj) {
    if (!hud || !offObj) return;
    if (!Array.isArray(hud.history)) hud.history = [];
    const now = Date.now();
    const pnl = offObj.totalNet;
    const gross = offObj.totalGross;
    const fees = offObj.feesTotal;
    const last = hud.history.length ? hud.history[hud.history.length - 1] : null;
    if (!last || Math.abs(last.pnl - pnl) >= 0.5 || Math.abs(last.gross - gross) >= 0.5 || (now - last.t) >= 3000) {
      hud.history.push({ t: now, pnl, gross, fees });
      if (hud.history.length > 240) hud.history.splice(0, hud.history.length - 240);
    }
  }

  function hudNiceTicks(lo, hi, n) {
    const span = hi - lo;
    if (!(span > 0)) return [lo];
    let step = Math.pow(10, Math.floor(Math.log(span / n) / Math.LN10));
    const err = span / n / step;
    if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) {
      out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    }
    return out;
  }

  function hudSvgEl(name, attrs, parent) {
    const e = document.createElementNS(SVG_NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function hudBasePrice(st) {
    if (Number.isFinite(st.spotRef) && st.spotRef > 0) return st.spotRef;
    const pts = [];
    st.legs.forEach((l) => {
      const p = l.type === 'S' ? (Number.isFinite(l.livePrem) ? l.livePrem : l.sentPrem) : l.K;
      if (Number.isFinite(p) && p > 0) pts.push(p);
    });
    if (!pts.length) return 1000;
    pts.sort((a, b) => a - b);
    return pts[Math.floor(pts.length / 2)];
  }

  function hudFitX(st, statObj) {
    const b = hudBasePrice(st), ks = [];
    st.legs.forEach((l) => {
      const p = l.type === 'S' ? (Number.isFinite(l.livePrem) ? l.livePrem : l.sentPrem) : l.K;
      if (Number.isFinite(p) && p > 0) ks.push(p);
    });
    if (Number.isFinite(st.spotRef) && st.spotRef > 0) ks.push(st.spotRef);
    (statObj.bes || []).forEach((v) => { if (Number.isFinite(v) && v > 0) ks.push(v); });
    if (!ks.length || !(b > 0)) return;
    const mn = Math.min.apply(null, ks), mx = Math.max.apply(null, ks), span = mx - mn, pad = Math.max(span * 0.3, b * 0.08);
    let a = ((mn - pad) / b - 1) * 100, z = ((mx + pad) / b - 1) * 100;
    if (z - a < 12) { const mid = (a + z) / 2; a = mid - 6; z = mid + 6; }
    a = Math.max(-100, Math.min(1000, Math.floor(a)));
    z = Math.max(-100, Math.min(1000, Math.ceil(z)));
    if (z - a < 2) z = Math.min(1000, a + 2);
    st.pLo = a; st.pHi = z;
  }


  Object.assign(OY, {
    PUB_API, HUD_STORE_LIST, SVG_NS, instCache, HUDS, hudAllQuotes,
    fa, money, pctStr, fmtClock, escHtml,
    pubSearchInstrument, guessStockNameFromTitle, jalaliToDaysLeft,
    parseLval30Meta, lookupIdbContracts, resolveSingleLegMeta,
    scrapeStrategyFormMeta, pubFetchBatch, hudDefaultRates, HUD_TAX_EXEMPT_DEF,
    hudSymExempt, hudExCost, hudIsLegCovered, hudSameLegExp,
    hudIsLegCoveredDiffExp, hudLegMarginProfit, hudPnlParts, hudPnl,
    hudLegCash, hudCalcStats, hudParseNum, hudFmtInt,
    hudBindNumericGuard, hudApplyLiveThousands, hudCalcOffset,
    hudRecordOffsetSample, hudNiceTicks, hudSvgEl, hudBasePrice, hudFitX
  });
})();
