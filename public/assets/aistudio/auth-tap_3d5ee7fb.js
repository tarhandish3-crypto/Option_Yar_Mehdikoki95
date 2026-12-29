// auth-tap.js — MAIN world same-origin bridge for OptionYar Extension v1.0.0
// Security: keeps the brokerage's live Authorization header strictly in an in-memory closure.
// Never logs, never persists to storage, and never sends credentials outside khobregan.tsetab.ir.
(function () {
  'use strict';
  if (window.__oyAuthTapReady) return;
  window.__oyAuthTapReady = true;

  const ORIGIN = 'https://khobregan.tsetab.ir';
  const REQ_EVT = '__oy_api_req';
  const RES_EVT = '__oy_api_res';

  let liveAuth = '';
  let authSeenAt = 0;

  function captureAuth(urlStr, val) {
    try {
      if (!val || typeof val !== 'string') return;
      const u = new URL(urlStr, location.href);
      if (u.origin !== ORIGIN) return;
      if (!/^\/api\/(red|delta|signal)\//i.test(u.pathname)) return;
      const v = val.trim();
      if (v.length >= 20) {
        liveAuth = v;
        authSeenAt = Date.now();
      }
    } catch (_) {}
  }

  function extractHeaderFromInit(headers) {
    if (!headers) return '';
    try {
      if (typeof Headers !== 'undefined' && headers instanceof Headers) {
        return headers.get('authorization') || headers.get('Authorization') || '';
      }
      if (Array.isArray(headers)) {
        for (let i = 0; i < headers.length; i++) {
          if (headers[i] && String(headers[i][0]).toLowerCase() === 'authorization') return String(headers[i][1] || '');
        }
        return '';
      }
      if (typeof headers === 'object') {
        const keys = Object.keys(headers);
        for (let i = 0; i < keys.length; i++) {
          if (keys[i].toLowerCase() === 'authorization') return String(headers[keys[i]] || '');
        }
      }
    } catch (_) {}
    return '';
  }

  // Passive capture from fetch()
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      try {
        const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        let h = init && init.headers ? extractHeaderFromInit(init.headers) : '';
        if (!h && input && typeof input === 'object' && input.headers) h = extractHeaderFromInit(input.headers);
        if (h) captureAuth(urlStr, h);
      } catch (_) {}
      return origFetch.apply(this, arguments);
    };
  }

  // Passive capture from XMLHttpRequest
  const origOpen = XMLHttpRequest.prototype.open;
  const origSetHdr = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (method, url) {
    try { this.__oyUrl = String(url || ''); } catch (_) {}
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try {
      if (String(name || '').toLowerCase() === 'authorization') captureAuth(this.__oyUrl || '', value);
    } catch (_) {}
    return origSetHdr.apply(this, arguments);
  };

  function makeUuid() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch (_) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
    });
  }

  function todayYmd() {
    try {
      const d = new Date();
      const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
      return fmt.format(d).replace(/-/g, '');
    } catch (_) {
      const d = new Date();
      return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    }
  }

  function authHeaders(withJson) {
    const h = {
      accept: 'application/json, text/plain, */*',
      'ngsw-bypass': ''
    };
    if (withJson) h['content-type'] = 'application/json; charset=UTF-8';
    if (liveAuth) h.authorization = liveAuth;
    return h;
  }

  async function runApi(action, payload) {
    if (action === 'STATUS') {
      return { ok: true, hasAuth: !!liveAuth, seenAt: authSeenAt };
    }
    if (!liveAuth && action !== 'GET_BEST_LIMITS') {
      return {
        ok: false,
        error: 'NO_AUTH_CAPTURED',
        message: 'هنوز نشست فعال کارگزاری شناسایی نشده است؛ یک بار تب کارگزاری را رفرش یا یکی از تب‌های گزارش را باز کنید.'
      };
    }

    if (action === 'GET_ORDERS') {
      const ymd = /^\d{8}$/.test(String(payload && payload.historyDate || '')) ? String(payload.historyDate) : todayYmd();
      const res = await origFetch(ORIGIN + '/api/red/api/Orders/GetOrders?historyDate=' + ymd, {
        method: 'GET',
        headers: authHeaders(false),
        credentials: 'include',
        mode: 'cors'
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok && !!(data && data.response && data.response.successful !== false), status: res.status, data };
    }

    if (action === 'GET_OPT_POS') {
      const res = await origFetch(ORIGIN + '/api/red/api/optionOpenPositions/get', {
        method: 'GET',
        headers: authHeaders(false),
        credentials: 'include',
        mode: 'cors'
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok && !!(data && data.response && data.response.successful !== false), status: res.status, data };
    }

    if (action === 'GET_PORTFOLIO') {
      const res = await origFetch(ORIGIN + '/api/delta/api/assets/portfolio-info', {
        method: 'GET',
        headers: authHeaders(false),
        credentials: 'include',
        mode: 'cors'
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok && !!(data && data.response && data.response.successful !== false), status: res.status, data };
    }

    if (action === 'GET_BEST_LIMITS') {
      const ids = Array.isArray(payload && payload.instrumentIds)
        ? payload.instrumentIds.filter((x) => typeof x === 'string' && /^[A-Z0-9]{6,20}$/i.test(x)).slice(0, 60)
        : [];
      if (!ids.length) return { ok: true, status: 200, data: { response: { successful: true, data: [] } } };
      const res = await origFetch(ORIGIN + '/api/red/api/PublicMessages/GetBestLimits', {
        method: 'POST',
        headers: authHeaders(true),
        credentials: 'include',
        mode: 'cors',
        body: JSON.stringify({ instrumentIds: ids })
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    }

    if (action === 'ORDER_ENTRY') {
      const p = payload || {};
      const instId = String(p.InstrumentId || '').trim();
      const side = p.ISensOM === 'Sell' ? 'Sell' : (p.ISensOM === 'Buy' ? 'Buy' : '');
      const price = Math.round(Number(p.PLimSaiOM));
      const qty = Math.round(Number(p.QTitTotOM));
      if (!/^[A-Z0-9]{6,20}$/i.test(instId) || !side || !(price > 0) || !(qty >= 1)) {
        return { ok: false, error: 'INVALID_ORDER', message: 'پارامترهای سفارش نامعتبر است.' };
      }
      const bodyObj = {
        PrincipalId: null,
        InstrumentId: instId,
        ISensOM: side,
        YValiOmNSC: p.YValiOmNSC === 'FOK' || p.YValiOmNSC === 'FAK' ? p.YValiOmNSC : 'Day',
        DValiOM: null,
        PLimSaiOM: price,
        QTitTotOM: qty,
        QTitDvlOM: 0,
        extraInfo: JSON.stringify({ ark: makeUuid() }),
        optionStrategyUniqueKey: typeof p.optionStrategyUniqueKey === 'string' && p.optionStrategyUniqueKey ? p.optionStrategyUniqueKey : null
      };
      const res = await origFetch(ORIGIN + '/api/red/api/Orders/OrderEntry', {
        method: 'POST',
        headers: authHeaders(true),
        credentials: 'include',
        mode: 'cors',
        body: JSON.stringify(bodyObj)
      });
      const data = await res.json().catch(() => null);
      const respOk = !!(res.ok && data && data.response && data.response.successful === true);
      const errArr = data && data.response && Array.isArray(data.response.errors) ? data.response.errors : [];
      const errMsg = errArr.map((e) => (e && e.message) || (e && e.code) || '').filter(Boolean).join('؛ ');
      return {
        ok: respOk,
        status: res.status,
        data,
        error: respOk ? null : (errArr[0] && errArr[0].code) || ('HTTP_' + res.status),
        message: respOk ? 'سفارش ثبت شد' : (errMsg || ('خطای ثبت سفارش (' + res.status + ')'))
      };
    }

    if (action === 'CANCEL_ORDER') {
      const cfg = payload && payload.cancelCfg;
      const orderId = payload && payload.orderId;
      if (!cfg || typeof cfg.url !== 'string' || !orderId) {
        return {
          ok: false,
          error: 'CANCEL_API_NOT_CAPTURED',
          message: 'آدرس لغو خودکار سفارش هنوز ثبت نشده است؛ سفارش باز را از تب «سفارشات فعال» لغو کنید.'
        };
      }
      const u = new URL(cfg.url, ORIGIN);
      if (u.origin !== ORIGIN) {
        return { ok: false, error: 'BAD_CANCEL_ORIGIN', message: 'آدرس لغو نامعتبر است.' };
      }
      const method = (cfg.method || 'POST').toUpperCase();
      const targetUrl = u.toString().replace('{orderId}', encodeURIComponent(String(orderId)));
      const fetchOpts = {
        method,
        headers: authHeaders(method !== 'GET' && method !== 'DELETE'),
        credentials: 'include',
        mode: 'cors'
      };
      if (method !== 'GET' && method !== 'DELETE' && cfg.bodyTemplate) {
        fetchOpts.body = JSON.stringify(cfg.bodyTemplate).replace(/"__ORDER_ID__"/g, JSON.stringify(orderId));
      }
      const res = await origFetch(targetUrl, fetchOpts);
      const data = await res.json().catch(() => null);
      const respOk = !!(res.ok && (!data || !data.response || data.response.successful !== false));
      return { ok: respOk, status: res.status, data };
    }

    return { ok: false, error: 'DISALLOWED_ACTION', message: 'عملیات مجاز نیست.' };
  }

  window.addEventListener(REQ_EVT, function (ev) {
    let req = null;
    try { req = JSON.parse(ev.detail || '{}'); } catch (_) { return; }
    if (!req || !req.reqId || !req.action) return;
    runApi(req.action, req.payload || {}).then(
      function (res) {
        try {
          window.dispatchEvent(new CustomEvent(RES_EVT, {
            detail: JSON.stringify({ reqId: req.reqId, result: res })
          }));
        } catch (_) {}
      },
      function (err) {
        try {
          window.dispatchEvent(new CustomEvent(RES_EVT, {
            detail: JSON.stringify({
              reqId: req.reqId,
              result: { ok: false, error: 'FETCH_ERROR', message: String((err && err.message) || err) }
            })
          }));
        } catch (_) {}
      }
    );
  });
})();
