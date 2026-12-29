// broker-07-batch-ui.js — رابط کاربری، استایل‌ها، مرتب‌سازی، کشوی معاملات و رویدادهای ماتریس آفست خودکار
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const {
    fail, norm, offsetPositions,
    escHtml, fa, hudApplyLiveThousands, hudBindNumericGuard, hudDefaultRates, hudFmtInt,
    BATCH_PANEL_ID, BATCH_RECT_KEY, BATCH_STORE_KEY, BATCH_STYLE_ID,
    batchCalcDefaultPriceBuf, batchCalcPnlAtPrices, batchCheckCutoff,
    batchCheckTrigger, batchClockStr, batchDisarm, batchFireRow,
    batchGetLiveQuote, batchLog, batchNormalizeRow, batchParseClockSecs,
    batchParseNum, batchPollTick, batchReconcileWithBroker, batchResolveIds,
    batchRowPriceBuf, batchSave, batchSetBanner, batchShowBrokerToast,
    batchStartClockLoop, batchState, batchTehranClock, batchTodayYmd,
    batchToggleOrdersDrawer
  } = OY;

  function batchSaveRect(p) {
    try {
      const rc = p.getBoundingClientRect();
      const rect = {
        left: Math.round(rc.left),
        top: Math.round(rc.top),
        width: Math.round(rc.width),
        height: batchState.minimized ? undefined : Math.round(rc.height)
      };
      const prev = JSON.parse(localStorage.getItem(BATCH_RECT_KEY) || '{}') || {};
      localStorage.setItem(BATCH_RECT_KEY, JSON.stringify({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height != null ? rect.height : prev.height
      }));
    } catch (_) {}
  }

  function batchLoadRect() {
    try {
      const r = JSON.parse(localStorage.getItem(BATCH_RECT_KEY) || 'null');
      return r && typeof r === 'object' ? r : null;
    } catch (_) {
      return null;
    }
  }

  function batchInjectStyle() {
    const old = document.getElementById(BATCH_STYLE_ID);
    if (old) old.remove();
    const st = document.createElement('style');
    st.id = BATCH_STYLE_ID;
    st.textContent = `
      #${BATCH_PANEL_ID}{position:fixed;top:48px;left:20px;width:min(1240px,calc(100vw - 24px));min-width:680px;min-height:280px;max-width:calc(100vw - 12px);max-height:calc(100vh - 16px);display:flex;flex-direction:column;background:#ffffff;color:#1e293b;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 16px 42px rgba(15,23,42,.18);z-index:2147483200;direction:rtl;font-family:Vazirmatn,IRANSans,Tahoma,sans-serif;font-size:12px;overflow:hidden}
      #${BATCH_PANEL_ID}.oyb-min{height:auto!important;min-height:0!important}
      #${BATCH_PANEL_ID}.oyb-min .oyb-body,#${BATCH_PANEL_ID}.oyb-min .oyb-res{display:none}
      #${BATCH_PANEL_ID} .oyb-hdr{flex-shrink:0;display:flex;align-items:center;gap:7px;padding:7px 11px;background:linear-gradient(135deg,#cfd8f3 0%,#dce4f7 55%,#d5e6f7 100%);color:#1e245e;border-bottom:2px solid #5260b8;cursor:move;user-select:none;flex-wrap:nowrap;overflow-x:auto}
      #${BATCH_PANEL_ID} .oyb-title{font-weight:700;font-size:12.5px;color:#1e245e;display:flex;align-items:center;gap:6px;white-space:nowrap}
      #${BATCH_PANEL_ID} .oyb-ver{font-size:10px;background:rgba(255,255,255,.78);border:1px solid #9aa8d9;color:#2c3680;padding:1px 6px;border-radius:99px;font-weight:600}
      #${BATCH_PANEL_ID} .oyb-api{font-size:10.5px;padding:2px 8px;border-radius:99px;display:inline-flex;align-items:center;gap:5px;border:1px solid #9aa8d9;background:rgba(255,255,255,.78);color:#334155;white-space:nowrap;flex-shrink:0}
      #${BATCH_PANEL_ID} .oyb-dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:#f59e0b}
      #${BATCH_PANEL_ID} .oyb-api.ok{background:#ecfdf5;border-color:#6ee7b7;color:#065f46}
      #${BATCH_PANEL_ID} .oyb-api.ok .oyb-dot{background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,.22)}
      #${BATCH_PANEL_ID} .oyb-clock{font-size:11.5px;font-weight:700;color:#1e245e;background:linear-gradient(135deg,#f3f5fc 0%,#eef6fb 100%);border:1.5px solid #8a99cf;border-radius:8px;padding:2px 10px;box-shadow:0 1px 4px rgba(30,36,94,.08),inset 0 1px 0 rgba(255,255,255,.9);direction:ltr;font-variant-numeric:tabular-nums;letter-spacing:.4px;white-space:nowrap;flex-shrink:0;margin-inline-start:12px}
      #${BATCH_PANEL_ID} .oyb-hcut{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:#1e293b;background:#fff;border:1px solid #cbd5e1;border-radius:7px;padding:2px 6px;white-space:nowrap;flex-shrink:0}
      #${BATCH_PANEL_ID} .oyb-hcut input[type="text"]{width:62px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;color:#0f172a;text-align:center;direction:ltr;font-family:inherit;font-size:10.5px;padding:1px 3px;font-variant-numeric:tabular-nums}
      #${BATCH_PANEL_ID} .oyb-hbtns{margin-inline-start:auto;display:flex;align-items:center;gap:6px;flex-shrink:0}
      #${BATCH_PANEL_ID} .oyb-hbtn{background:rgba(255,255,255,.78);color:#1e245e;border:1px solid #9aa8d9;border-radius:6px;padding:2px 8px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-hbtn:hover{background:#ffffff;color:#1e245e;border-color:#4f5bb5}
      #${BATCH_PANEL_ID} .oyb-rbtn{background:#fff;color:#334155;border:1px solid #cbd5e1;border-radius:6px;padding:3px 7px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:400;display:inline-flex;align-items:center;gap:3px}
      #${BATCH_PANEL_ID} .oyb-rbtn:hover{background:#f1f5f9;border-color:#94a3b8}
      #${BATCH_PANEL_ID} .oyb-rbtn.fire{background:#fff7ed;color:#c2410c;border-color:#fdba74;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-rbtn.fire:hover{background:#ffedd5}
      #${BATCH_PANEL_ID} .oyb-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden;background:#fff}
      #${BATCH_PANEL_ID} .oyb-ctrl{flex-shrink:0;display:flex;flex-wrap:nowrap;align-items:center;gap:5px;padding:6px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;overflow-x:auto;overflow-y:hidden;white-space:nowrap}
      #${BATCH_PANEL_ID} .oyb-ctrl>*{flex-shrink:0;white-space:nowrap}
      #${BATCH_PANEL_ID} .oyb-btn{border:1px solid #cbd5e1;background:#fff;color:#1e293b;border-radius:7px;padding:3.5px 8px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:500;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
      #${BATCH_PANEL_ID} .oyb-btn:hover{background:#f1f5f9}
      #${BATCH_PANEL_ID} .oyb-btn.arm{background:#0f766e;border-color:#0d9488;color:#fff}
      #${BATCH_PANEL_ID} .oyb-btn.arm:hover{background:#0d9488}
      #${BATCH_PANEL_ID} .oyb-btn.armed{background:#dc2626;border-color:#b91c1c;color:#fff;animation:oybPulse 1.4s infinite}
      #${BATCH_PANEL_ID} .oyb-btn.kill{background:#fef2f2;border-color:#fca5a5;color:#991b1b}
      #${BATCH_PANEL_ID} .oyb-btn.kill:hover{background:#fee2e2}
      #${BATCH_PANEL_ID} .oyb-btn.mode-dry{background:#eff6ff;border-color:#93c5fd;color:#1e40af}
      #${BATCH_PANEL_ID} .oyb-btn.mode-real{background:#fff7ed;border-color:#fb923c;color:#9a3412}
      #${BATCH_PANEL_ID} .oyb-btn.flt-on{background:#ecfdf5;border-color:#34d399;color:#065f46}
      @keyframes oybPulse{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.45)}50%{box-shadow:0 0 0 6px rgba(220,38,38,0)}}
      #${BATCH_PANEL_ID} .oyb-cfg{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;font-weight:400;color:#334155;background:#fff;border:1px solid #cbd5e1;border-radius:7px;padding:2px 5px}
      #${BATCH_PANEL_ID} .oyb-cfg input[type="text"],#${BATCH_PANEL_ID} .oyb-cfg input:not([type]){width:36px;background:#f8fafc;color:#0f172a;border:1px solid #cbd5e1;border-radius:5px;padding:1.5px 2px;text-align:center;font-size:10.5px;font-family:inherit;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-chk{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:#334155;background:#fff;border:1px solid #cbd5e1;border-radius:7px;padding:2.5px 6px;cursor:pointer;user-select:none;font-weight:400}
      #${BATCH_PANEL_ID} .oyb-confirm{flex-shrink:0;padding:7px 12px;background:#fff7ed;border-bottom:1px solid #fdba74;color:#9a3412;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-banner{flex-shrink:0;padding:5px 12px;font-size:11px;border-bottom:1px solid #e2e8f0;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-banner.ok{background:#ecfdf5;color:#065f46;border-bottom-color:#a7f3d0}
      #${BATCH_PANEL_ID} .oyb-banner.warn{background:#fffbeb;color:#92400e;border-bottom-color:#fde68a}
      #${BATCH_PANEL_ID} .oyb-banner.err{background:#fef2f2;color:#991b1b;border-bottom-color:#fecaca}
      #${BATCH_PANEL_ID} .oyb-banner.info{background:#eff6ff;color:#1e40af;border-bottom-color:#bfdbfe}
      #${BATCH_PANEL_ID} .oyb-tw{overflow:auto;flex:1 1 auto;min-height:110px;background:#fff}
      #${BATCH_PANEL_ID} table{width:100%;min-width:1120px;table-layout:fixed;border-collapse:collapse;font-size:11px;color:#1e293b}
      #${BATCH_PANEL_ID} thead th{position:sticky;top:0;z-index:2;background:#f8fafc;color:#475569;padding:6px 4px;border-bottom:1px solid #cbd5e1;text-align:center;white-space:nowrap;font-weight:500;overflow:hidden;text-overflow:ellipsis}
      #${BATCH_PANEL_ID} tbody td{padding:5px 4px;border-bottom:1px solid #e2e8f0;vertical-align:middle;text-align:center;font-weight:400;overflow-wrap:anywhere;word-break:break-word}
      #${BATCH_PANEL_ID} tbody tr:nth-child(odd){background:#ffffff}
      #${BATCH_PANEL_ID} tbody tr:nth-child(even){background:#f1f5f9}
      #${BATCH_PANEL_ID} tbody tr{transition:background-color .4s ease,opacity .2s ease}
      #${BATCH_PANEL_ID} tbody tr:hover{background:#dbeafe;box-shadow:inset 0 1px 0 #93c5fd,inset 0 -1px 0 #93c5fd}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-off{opacity:.48}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-off td{filter:grayscale(.3)}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-off:hover{opacity:.82;background:#dbeafe}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-alert{background:#fef2f2!important;opacity:1}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-alert:hover{background:#fee2e2!important;box-shadow:inset 0 1px 0 #fca5a5,inset 0 -1px 0 #fca5a5}
      #${BATCH_PANEL_ID} tbody tr.oyb-row-done{opacity:.55}
      #${BATCH_PANEL_ID} .oyb-st-wrap{display:inline-flex;align-items:flex-start;justify-content:center;gap:4px;max-width:100%}
      #${BATCH_PANEL_ID} .oyb-st-x{border:1px solid #cbd5e1;background:#fff;color:#64748b;border-radius:4px;width:15px;height:15px;line-height:13px;font-size:9.5px;padding:0;cursor:pointer;flex-shrink:0;margin-top:1px}
      #${BATCH_PANEL_ID} .oyb-st-x:hover{background:#fee2e2;border-color:#fca5a5;color:#b91c1c}
      #${BATCH_PANEL_ID} .oyb-tgt-wrap{display:inline-flex;align-items:center;gap:4px;justify-content:center}
      #${BATCH_PANEL_ID} .oyb-tgt-lnk{margin:0;cursor:pointer;accent-color:#6d28d9;flex-shrink:0}
      #${BATCH_PANEL_ID} .oyb-inp{background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:6px;padding:2.5px 5px;text-align:center;direction:ltr;font-family:inherit;font-size:11px;font-weight:500;font-variant-numeric:tabular-nums}
      #${BATCH_PANEL_ID} .oyb-inp:focus{outline:none;border-color:#6d28d9;box-shadow:0 0 0 2px rgba(109,40,217,.14)}
      #${BATCH_PANEL_ID} .oyb-inp.tgt{width:84px}
      #${BATCH_PANEL_ID} .oyb-inp.buf{width:54px}
      #${BATCH_PANEL_ID} .oyb-inp.qty{width:52px}
      #${BATCH_PANEL_ID} .oyb-inp.px{width:76px;transition:background-color .18s ease,color .18s ease,border-color .18s ease}
      #${BATCH_PANEL_ID} .oyb-inp.px.is-live{background:#f1f5f9;color:#64748b;border-color:#cbd5e1;border-style:dashed;font-weight:400}
      #${BATCH_PANEL_ID} .oyb-inp.px.is-live:focus{background:#fff;color:#0f172a;border-color:#6d28d9;border-style:solid;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-mode{display:inline-flex;align-items:center;justify-content:center;width:54px;padding:2px 0;border-radius:6px;font-size:10.5px;border:1px solid #cbd5e1;cursor:pointer;font-family:inherit;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-mode.profit{background:#ecfdf5;color:#065f46;border-color:#6ee7b7}
      #${BATCH_PANEL_ID} .oyb-mode.price{background:#eff6ff;color:#1e40af;border-color:#93c5fd}
      #${BATCH_PANEL_ID} .oyb-leg{display:flex;align-items:center;gap:5px;justify-content:space-between;padding:2px 0;white-space:nowrap}
      #${BATCH_PANEL_ID} .oyb-sym{color:#1e293b;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-side{padding:1px 5px;border-radius:4px;font-size:10px;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-side.buy{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}
      #${BATCH_PANEL_ID} .oyb-side.sell{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}
      #${BATCH_PANEL_ID} .oyb-q{color:#64748b;font-size:10px;direction:ltr;font-variant-numeric:tabular-nums}
      #${BATCH_PANEL_ID} .oyb-pos{color:#059669;font-weight:600;font-variant-numeric:tabular-nums}
      #${BATCH_PANEL_ID} .oyb-neg{color:#dc2626;font-weight:600;font-variant-numeric:tabular-nums}
      #${BATCH_PANEL_ID} thead th.oyb-sortable{cursor:pointer;user-select:none;transition:background-color .15s ease,color .15s ease}
      #${BATCH_PANEL_ID} thead th.oyb-sortable:hover{background:#ede9fe;color:#4c1d95}
      #${BATCH_PANEL_ID} thead th.oyb-sorted{background:#f3e8ff;color:#5b21b6;font-weight:600}
      #${BATCH_PANEL_ID} .oyb-sort-ic{display:inline-block;margin-inline-start:3px;font-size:9px;color:#94a3b8;vertical-align:middle;line-height:1}
      #${BATCH_PANEL_ID} thead th.oyb-sorted .oyb-sort-ic{color:#6d28d9;font-size:10px}
      #${BATCH_PANEL_ID} .oyb-th-clr{display:inline-flex;align-items:center;justify-content:center;margin-inline-start:5px;width:16px;height:16px;padding:0;border:1px solid #fca5a5;border-radius:4px;background:#fff;color:#dc2626;font-size:10px;line-height:1;cursor:pointer;vertical-align:middle}
      #${BATCH_PANEL_ID} .oyb-th-clr:hover{background:#fee2e2;border-color:#ef4444;color:#991b1b}
      #${BATCH_PANEL_ID} .oyb-chk-all{cursor:pointer;accent-color:#6d28d9;margin:0;vertical-align:middle}
      #${BATCH_PANEL_ID} .oyb-log-wrap{flex-shrink:0;border-top:1px solid #cbd5e1;background:#f8fafc;display:flex;flex-direction:column}
      #${BATCH_PANEL_ID} .oyb-log-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 12px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:10.5px;color:#334155;cursor:pointer;user-select:none}
      #${BATCH_PANEL_ID} .oyb-log-hdr:hover{background:#e2e8f0}
      #${BATCH_PANEL_ID} .oyb-log-tgl{display:inline-flex;align-items:center;gap:5px;font-weight:600;color:#334155}
      #${BATCH_PANEL_ID} .oyb-log-cnt{font-size:9.5px;background:#e2e8f0;color:#475569;padding:0 6px;border-radius:99px;font-weight:600}
      #${BATCH_PANEL_ID} .oyb-log-clr{border:1px solid #cbd5e1;background:#fff;color:#475569;border-radius:5px;padding:1.5px 7px;font-family:inherit;font-size:10px;cursor:pointer}
      #${BATCH_PANEL_ID} .oyb-log-clr:hover{background:#fee2e2;border-color:#fca5a5;color:#b91c1c}
      #${BATCH_PANEL_ID} .oyb-foot{flex-shrink:0;display:flex;align-items:flex-start;gap:12px;padding:6px 12px;background:#f8fafc;font-size:10.5px;max-height:96px;overflow:auto;color:#334155}
      #${BATCH_PANEL_ID} .oyb-log-wrap.is-closed .oyb-log-hdr{border-bottom:none}
      #${BATCH_PANEL_ID} .oyb-log-wrap.is-closed .oyb-foot{display:none}
      #${BATCH_PANEL_ID} .oyb-drawer{flex-shrink:0;padding:8px 12px;background:#f8fafc;border-top:1px solid #cbd5e1;max-height:220px;overflow:auto}
      #${BATCH_PANEL_ID} .oyb-st-ok{color:#065f46;background:#ecfdf5;border:1px solid #a7f3d0;padding:1px 6px;border-radius:5px;font-size:10px;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-st-err{color:#991b1b;background:#fef2f2;border:1px solid #fecaca;padding:1px 6px;border-radius:5px;font-size:10px;font-weight:500}
      #${BATCH_PANEL_ID} .oyb-st-can{color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;padding:1px 6px;border-radius:5px;font-size:10px;font-weight:400}
      #${BATCH_PANEL_ID} .oyb-res-b{position:absolute;left:16px;right:16px;bottom:0;height:6px;cursor:ns-resize;z-index:20;touch-action:none}
      #${BATCH_PANEL_ID} .oyb-res-r{position:absolute;top:36px;right:0;bottom:14px;width:6px;cursor:ew-resize;z-index:20;touch-action:none}
      #${BATCH_PANEL_ID} .oyb-res-l{position:absolute;top:36px;left:0;bottom:14px;width:6px;cursor:ew-resize;z-index:20;touch-action:none}
      #${BATCH_PANEL_ID} .oyb-res-bl{position:absolute;left:0;bottom:0;width:15px;height:15px;cursor:nesw-resize;z-index:22;touch-action:none}
      #${BATCH_PANEL_ID} .oyb-res-br{position:absolute;right:0;bottom:0;width:15px;height:15px;cursor:nwse-resize;z-index:22;touch-action:none}
      #${BATCH_PANEL_ID} .oyb-res-bl::after{content:'';position:absolute;left:3px;bottom:3px;width:8px;height:8px;border-left:2px solid #94a3b8;border-bottom:2px solid #94a3b8;border-bottom-left-radius:2px}
      #${BATCH_PANEL_ID} .oyb-res-br::after{content:'';position:absolute;right:3px;bottom:3px;width:8px;height:8px;border-right:2px solid #94a3b8;border-bottom:2px solid #94a3b8;border-bottom-right-radius:2px}
    `;
    document.head.appendChild(st);
  }

  function batchEnsurePanel() {
    batchInjectStyle();
    let p = document.getElementById(BATCH_PANEL_ID);
    if (p) return p;
    p = document.createElement('div');
    p.id = BATCH_PANEL_ID;
    const savedRect = batchLoadRect();
    if (savedRect) {
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.max(680, Math.min(vw - 12, Number(savedRect.width) || 1220));
      const h = savedRect.height ? Math.max(280, Math.min(vh - 16, Number(savedRect.height))) : 0;
      const l = Math.max(6, Math.min(vw - 120, Number.isFinite(Number(savedRect.left)) ? Number(savedRect.left) : 20));
      const t = Math.max(6, Math.min(vh - 60, Number.isFinite(Number(savedRect.top)) ? Number(savedRect.top) : 48));
      p.style.left = l + 'px';
      p.style.top = t + 'px';
      p.style.width = w + 'px';
      if (h > 0) p.style.height = h + 'px';
    }
    p.innerHTML = `
      <div class="oyb-hdr" id="oybHdr">
        <div class="oyb-title">⚡ ماتریس آفست خودکار آپشن‌یار <span class="oyb-ver">v1.2.0</span></div>
        <span class="oyb-api" id="oybApiDot"><i class="oyb-dot"></i><span id="oybApiTxt">در حال بررسی نشست…</span></span>
        <span id="oybClock" class="oyb-clock">--:--:--</span>
        <div class="oyb-hbtns">
          <span id="oybSummary" style="font-size:10.5px;color:#1e245e;font-weight:600;white-space:nowrap"></span>
          <button type="button" class="oyb-hbtn" id="oybMinBtn" title="جمع/باز کردن">_</button>
          <button type="button" class="oyb-hbtn" id="oybCloseBtn" title="بستن">✕</button>
        </div>
      </div>
      <div class="oyb-body">
        <div class="oyb-ctrl">
          <button type="button" class="oyb-btn arm" id="oybArmBtn">🔒 مسلح‌سازی</button>
          <button type="button" class="oyb-btn kill" id="oybKillBtn">🛑 توقف فوری</button>
          <span class="oyb-hcut" title="اگر فعال باشد، با رسیدن ساعت به این زمان افزونه به‌صورت خودکار متوقف (غیرمسلح) می‌شود. برای بررسی خارج از ساعت بازار تیک آن را بردارید.">
            <label style="display:inline-flex;align-items:center;gap:3px;cursor:pointer"><input type="checkbox" id="oybCutEn" checked> پایان بازار</label>
            <input type="text" id="oybCutTime" value="12:59:55" placeholder="12:59:55">
          </span>
          <label class="oyb-chk" title="اگر فعال باشد، پیش از شلیک با دکمه ارسال فوری (⚡) هر ردیف ابتدا تأییدیه می‌گیرد؛ با برداشتن تیک، سفارش بلافاصله ارسال می‌شود."><input type="checkbox" id="oybConfirmFire" checked> تأیید ارسال فوری</label>
          <label class="oyb-chk" title="نمایش اعلان سیستمی ویندوز هنگام شلیک/انجام/خطای سفارش"><input type="checkbox" id="oybNotifWin" checked> اعلان ویندوز</label>
          <label class="oyb-chk" title="نمایش اعلان شناور داخل تب کارگزاری هنگام شلیک/انجام/خطای سفارش"><input type="checkbox" id="oybNotifBroker" checked> اعلان تب کارگزاری</label>
          <span class="oyb-cfg" title="حداکثر درصدی از حجم فعلی سرخط صف که مجاز به برداشتن در هر شلیک است تا سفارش ناقص نماند.">عمق(%)<input type="text" inputmode="numeric" id="oybDepth" value="80"></span>
          <span class="oyb-cfg" title="زمان انتظار ایمنی به ثانیه پس از هر شلیک جزئی تا قبل از سفارش بعدی صف بازار دوباره تثبیت شود.">مکث(ث)<input type="text" inputmode="numeric" id="oybCd" value="3"></span>
          <span class="oyb-cfg" title="اگر فقط یک ساق معامله شد، قیمت ساق دیگر طوری بازتنظیم می‌شود که حداقل این درصد از سود تارگت حفظ شود.">سپر(%)<input type="text" inputmode="numeric" id="oybShd" value="50"></span>
          <button type="button" class="oyb-btn" id="oybReconBtn" title="تطبیق موجودی اختیارها و پرتفوی با کارگزاری و فعال‌سازی مجدد ردیف‌های دارای موجودی">🔄 تطبیق</button>
          <button type="button" class="oyb-btn" id="oybOrdBtn" title="نمایش همه سفارش‌ها و معاملات ثبت‌شده امروز در کارگزاری">📊 معاملات امروز</button>
        </div>
        <div class="oyb-confirm" id="oybConfirm" style="display:none">
          <span id="oybConfirmTxt"></span>
          <button type="button" class="oyb-btn arm" id="oybConfirmYes">✅ تأیید</button>
          <button type="button" class="oyb-btn" id="oybConfirmNo">انصراف</button>
        </div>
        <div class="oyb-banner" id="oybBanner" style="display:none"></div>
        <div class="oyb-tw">
          <table>
            <colgroup>
              <col style="width:36px">
              <col>
              <col style="width:68px">
              <col style="width:66px">
              <col style="width:118px">
              <col style="width:76px">
              <col style="width:286px">
              <col style="width:162px">
              <col style="width:152px">
            </colgroup>
            <thead>
              <tr>
                <th title="فعال کردن همه / غیرفعال کردن همه"><input type="checkbox" class="oyb-chk-all" id="oybCheckAll" title="فعال کردن همه / غیرفعال کردن همه"></th>
                <th>استراتژی</th>
                <th class="oyb-sortable" data-sort="remSets" title="برای مرتب‌سازی صعودی/نزولی کلیک کنید">حجم (ست)<span class="oyb-sort-ic">⇅</span></th>
                <th>ماشه</th>
                <th class="oyb-sortable" data-sort="target" title="برای مرتب‌سازی صعودی/نزولی کلیک کنید">سود تارگت (ریال)<span class="oyb-sort-ic">⇅</span></th>
                <th class="oyb-sortable" data-sort="buf" title="حاشیه اطمینان هر موقعیت (پیش‌فرض: ۰٫۱٪ کمترین قیمت ساق‌ها بین ۱ تا ۱۰۰ ریال؛ مقدار دستی آزاد و غیرمنفی) — برای مرتب‌سازی کلیک کنید">بافر (ریال)<span class="oyb-sort-ic">⇅</span></th>
                <th>قیمت شرط ساق‌ها / مظنه زنده</th>
                <th class="oyb-sortable" data-sort="pnl" title="برای مرتب‌سازی صعودی/نزولی کلیک کنید">سود/زیان لحظه‌ای<span class="oyb-sort-ic">⇅</span></th>
                <th>عملیات<button type="button" class="oyb-th-clr" id="oybClearAllBtn" title="پاک کردن تمام موقعیت‌ها از پنجره (با تأییدیه)">✕</button></th>
              </tr>
            </thead>
            <tbody id="oybBody"></tbody>
          </table>
        </div>
        <div class="oyb-drawer" id="oybOrdersDrawer" style="display:none"></div>
        <div class="oyb-log-wrap" id="oybLogWrap">
          <div class="oyb-log-hdr" id="oybLogHdr" title="باز یا بسته کردن بخش گزارش و توضیحات">
            <span class="oyb-log-tgl"><span id="oybLogChev">▾</span> گزارش و توضیحات <span class="oyb-log-cnt" id="oybLogCnt">۰</span></span>
            <button type="button" class="oyb-log-clr" id="oybLogClear" title="پاک کردن همه پیام‌های گزارش">پاک کردن پیام‌ها</button>
          </div>
          <div class="oyb-foot" id="oybLog"></div>
        </div>
      </div>
      <div class="oyb-res oyb-res-b" data-res="b" title="تغییر ارتفاع پنجره"></div>
      <div class="oyb-res oyb-res-r" data-res="r" title="تغییر عرض پنجره"></div>
      <div class="oyb-res oyb-res-l" data-res="l" title="تغییر عرض پنجره"></div>
      <div class="oyb-res oyb-res-bl" data-res="bl" title="تغییر ابعاد پنجره"></div>
      <div class="oyb-res oyb-res-br" data-res="br" title="تغییر ابعاد پنجره"></div>
    `;
    document.body.appendChild(p);

    const hdr = p.querySelector('#oybHdr');
    let drag = null;
    let rsz = null;
    hdr.addEventListener('mousedown', (e) => {
      if (e.target.closest('button,input,label')) return;
      const rc = p.getBoundingClientRect();
      drag = { dx: e.clientX - rc.left, dy: e.clientY - rc.top };
    });
    p.querySelectorAll('.oyb-res').forEach((handle) => {
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const rc = p.getBoundingClientRect();
        rsz = {
          mode: handle.getAttribute('data-res'),
          sx: e.clientX,
          sy: e.clientY,
          left: rc.left,
          top: rc.top,
          width: rc.width,
          height: rc.height
        };
      });
    });
    window.addEventListener('mousemove', (e) => {
      if (drag) {
        p.style.left = Math.max(6, Math.min(window.innerWidth - 120, e.clientX - drag.dx)) + 'px';
        p.style.top = Math.max(6, Math.min(window.innerHeight - 50, e.clientY - drag.dy)) + 'px';
      } else if (rsz) {
        const dx = e.clientX - rsz.sx;
        const dy = e.clientY - rsz.sy;
        const minW = 680, minH = 280;
        const maxW = window.innerWidth - 12, maxH = window.innerHeight - rsz.top - 8;
        if (rsz.mode.includes('r')) {
          p.style.width = Math.max(minW, Math.min(maxW, rsz.width + dx)) + 'px';
        }
        if (rsz.mode.includes('l')) {
          const nw = Math.max(minW, Math.min(rsz.left + rsz.width - 6, rsz.width - dx));
          p.style.left = (rsz.left + rsz.width - nw) + 'px';
          p.style.width = nw + 'px';
        }
        if (rsz.mode.includes('b')) {
          p.style.height = Math.max(minH, Math.min(maxH, rsz.height + dy)) + 'px';
        }
      }
    });
    window.addEventListener('mouseup', () => {
      if (drag || rsz) batchSaveRect(p);
      drag = null;
      rsz = null;
    });

    p.querySelector('#oybMinBtn').addEventListener('click', () => {
      batchState.minimized = !batchState.minimized;
      p.classList.toggle('oyb-min', batchState.minimized);
    });
    p.querySelector('#oybCloseBtn').addEventListener('click', () => {
      batchDisarm('', 'info');
      batchState.open = false;
      clearTimeout(batchState.pollTimer);
      clearInterval(batchState.clockTimer);
      batchState.clockTimer = null;
      p.remove();
    });
    p.querySelector('#oybKillBtn').addEventListener('click', () => {
      batchDisarm('🛑 توقف اضطراری فعال شد — تمام ردیف‌ها غیرمسلح شدند.', 'err');
      batchLog('err', 'توقف اضطراری توسط کاربر زده شد.');
      batchRenderLog();
    });
    p.querySelector('#oybCutEn').addEventListener('change', (e) => {
      batchState.cutoffEnabled = !!e.target.checked;
      batchSave();
      if (batchState.cutoffEnabled) batchCheckCutoff(batchTehranClock());
    });
    const cutTimeEl = p.querySelector('#oybCutTime');
    cutTimeEl.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key;
      if (!k || k.length > 1) return;
      if (/^[0-9۰-۹٠-٩:]$/.test(k)) return;
      ev.preventDefault();
    });
    cutTimeEl.addEventListener('input', () => {
      const cleaned = norm(String(cutTimeEl.value || '')).replace(/[^\d:]/g, '');
      if (cleaned !== cutTimeEl.value) cutTimeEl.value = cleaned;
    });
    cutTimeEl.addEventListener('change', (e) => {
      const secs = batchParseClockSecs(e.target.value);
      if (secs == null) {
        e.target.value = batchState.cutoffTime;
        batchSetBanner('warn', 'فرمت ساعت پایان بازار نامعتبر است (مثال صحیح: 12:59:55).');
        return;
      }
      const h = String(Math.floor(secs / 3600)).padStart(2, '0');
      const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
      const s = String(secs % 60).padStart(2, '0');
      batchState.cutoffTime = h + ':' + m + ':' + s;
      batchState.cutoffCustom = true;
      e.target.value = batchState.cutoffTime;
      batchDisarm('ساعت پایان بازار به ' + batchState.cutoffTime + ' تغییر یافت — ماتریس غیرمسلح شد.', 'info');
      batchSave();
    });
    p.querySelector('#oybNotifWin').addEventListener('change', (e) => {
      batchState.notifWin = !!e.target.checked;
      batchSave();
    });
    p.querySelector('#oybNotifBroker').addEventListener('change', (e) => {
      batchState.notifBroker = !!e.target.checked;
      batchSave();
    });
    p.querySelector('#oybConfirmFire').addEventListener('change', (e) => {
      batchState.confirmFire = !!e.target.checked;
      batchState.confirmFireRowId = null;
      batchSave();
      batchSyncTopUi();
    });
    p.querySelector('#oybArmBtn').addEventListener('click', () => {
      if (batchState.armed) {
        batchDisarm('ماتریس توسط کاربر غیرمسلح شد.', 'info');
        return;
      }
      const activeRows = batchState.rows.filter((r) => r.enabled && r.remainingSets > 0);
      if (!activeRows.length) {
        batchSetBanner('warn', 'هیچ ردیف فعالی با حجم بیشتر از صفر انتخاب نشده است.');
        return;
      }
      if (!batchState.hasAuth) {
        batchSetBanner('err', 'برای ارسال واقعی، ابتدا باید نشست کارگزاری شناسایی شود (یک بار تب گزارش یا صفحه کارگزاری را رفرش کنید).');
        return;
      }
      if (batchState.cutoffEnabled) {
        const cutSecs = batchParseClockSecs(batchState.cutoffTime);
        const ck = batchTehranClock();
        if (cutSecs != null && (ck.h * 3600 + ck.m * 60 + ck.s) >= cutSecs) {
          batchSetBanner('warn', 'ساعت اکنون از زمان پایان بازار (' + batchState.cutoffTime + ') گذشته است. برای بررسی خارج از ساعت بازار، تیک «پایان بازار» را بردارید یا ساعت آن را تغییر دهید.');
          return;
        }
      }
      batchState.confirmFireRowId = null;
      batchState.confirmClearAllOpen = false;
      batchState.confirmArmOpen = true;
      batchSyncTopUi(true);
    });
    p.querySelector('#oybConfirmYes').addEventListener('click', () => {
      if (batchState.confirmClearAllOpen) {
        const removedCount = batchState.rows.length;
        batchState.confirmClearAllOpen = false;
        batchState.confirmArmOpen = false;
        batchState.confirmFireRowId = null;
        batchState.armed = false;
        batchState.rows = [];
        batchSave();
        batchSetBanner('info', 'تمام موقعیت‌ها (' + fa(removedCount) + ' ردیف) از ماتریس پاک شدند.');
        batchLog('info', 'پاک‌سازی کامل ماتریس توسط کاربر انجام شد (' + fa(removedCount) + ' موقعیت).');
        batchRenderRows();
        batchRenderLog();
        batchSyncTopUi();
        return;
      }
      if (batchState.confirmFireRowId) {
        const rid = batchState.confirmFireRowId;
        batchState.confirmFireRowId = null;
        batchSyncTopUi();
        const r = batchState.rows.find((x) => x.id === rid);
        if (r && r.remainingSets > 0) {
          const livePxs = r.legs.map((l) => {
            const q = batchGetLiveQuote(l);
            return q ? (l.orderSide === 'sell' ? (Number(q.bid) || 0) : (Number(q.ask) || 0)) : 0;
          });
          batchFireRow(r, { execSets: r.remainingSets, livePxs }, true);
        }
        return;
      }
      batchState.confirmArmOpen = false;
      batchState.armed = true;
      batchState.rows.forEach((r) => {
        if (r.enabled && r.remainingSets > 0) {
          r.cooldownUntil = 0;
          if (r.status === 'error' || r.status === 'partial' || r.status === 'fired') r.status = 'waiting';
        }
      });
      batchSetBanner('err', '⚡ ماتریس در حالت واقعی مسلح شد — سفارش‌ها در صورت احراز شرط مستقیم به کارگزاری ارسال می‌شوند!');
      batchLog('warn', 'مسلح‌سازی انجام شد (عمق ' + batchState.depthPct + '٪، مکث ' + batchState.cooldownSec + 'ث، سپر ' + batchState.shieldPct + '٪).');
      batchSyncTopUi();
      batchRenderLog();
      clearTimeout(batchState.pollTimer);
      batchPollTick();
    });
    p.querySelector('#oybConfirmNo').addEventListener('click', () => {
      batchState.confirmArmOpen = false;
      batchState.confirmFireRowId = null;
      batchState.confirmClearAllOpen = false;
      batchSyncTopUi();
    });
    const checkAllEl = p.querySelector('#oybCheckAll');
    if (checkAllEl) {
      checkAllEl.addEventListener('change', () => {
        const want = !!checkAllEl.checked;
        batchState.rows.forEach((r) => {
          if (r.remainingSets > 0) r.enabled = want;
        });
        batchSave();
        batchSyncTopUi();
        const tb = p.querySelector('#oybBody');
        if (tb) {
          tb.querySelectorAll('input[data-act="en"]').forEach((cb) => {
            const r = batchState.rows.find((x) => x.id === cb.getAttribute('data-rid'));
            if (r && r.remainingSets > 0) cb.checked = !!r.enabled;
          });
        }
        batchRenderRowsLiveOnly();
      });
    }
    const clrAllBtn = p.querySelector('#oybClearAllBtn');
    if (clrAllBtn) {
      clrAllBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!batchState.rows.length) {
          batchSetBanner('info', 'موقعیتی برای پاک کردن وجود ندارد.');
          return;
        }
        batchState.confirmArmOpen = false;
        batchState.confirmFireRowId = null;
        batchState.confirmClearAllOpen = true;
        batchSyncTopUi(true);
      });
    }
    p.querySelectorAll('thead th.oyb-sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort') || '';
        if (!key) return;
        if (batchState.sortKey === key) {
          batchState.sortDir = batchState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          batchState.sortKey = key;
          batchState.sortDir = 'desc';
        }
        batchSave();
        batchSyncSortHeaders();
        batchRenderRows();
      });
    });
    const logHdr = p.querySelector('#oybLogHdr');
    if (logHdr) {
      logHdr.addEventListener('click', (e) => {
        if (e.target.closest('#oybLogClear')) return;
        batchState.logOpen = batchState.logOpen === false ? true : false;
        batchSave();
        batchRenderLog();
      });
    }
    const logClrBtn = p.querySelector('#oybLogClear');
    if (logClrBtn) {
      logClrBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        batchState.logs = [];
        batchRenderLog();
      });
    }
    if (!batchState._keyBound) {
      batchState._keyBound = true;
      window.addEventListener('keydown', (e) => {
        if (!batchState.open) return;
        const hasCf = batchState.confirmArmOpen || !!batchState.confirmFireRowId || batchState.confirmClearAllOpen;
        if (!hasCf) return;
        const panel = document.getElementById(BATCH_PANEL_ID);
        if (!panel) return;
        if (e.key === 'Enter' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
          const yesBtn = panel.querySelector('#oybConfirmYes');
          if (yesBtn) {
            e.preventDefault();
            e.stopPropagation();
            yesBtn.click();
          }
        } else if (e.key === 'Escape') {
          const noBtn = panel.querySelector('#oybConfirmNo');
          if (noBtn) {
            e.preventDefault();
            e.stopPropagation();
            noBtn.click();
          }
        }
      }, true);
    }
    p.querySelector('#oybReconBtn').addEventListener('click', batchReconcileWithBroker);
    p.querySelector('#oybOrdBtn').addEventListener('click', batchToggleOrdersDrawer);

    const bindCfg = (id, key, min, max) => {
      const el = p.querySelector('#' + id);
      hudBindNumericGuard(el, false);
      el.addEventListener('input', () => {
        hudApplyLiveThousands(el, false);
        const v = batchParseNum(el.value);
        if (Number.isFinite(v)) batchState[key] = Math.max(min, Math.min(max, Math.round(v)));
        batchDisarm('به‌دلیل تغییر تنظیمات ایمنی، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
      });
      el.addEventListener('blur', () => {
        const v = batchParseNum(el.value);
        const clamped = Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : batchState[key];
        batchState[key] = clamped;
        el.value = String(clamped);
        batchSave();
      });
    };
    bindCfg('oybDepth', 'depthPct', 10, 100);
    bindCfg('oybCd', 'cooldownSec', 1, 30);
    bindCfg('oybShd', 'shieldPct', 10, 95);

    return p;
  }

  function batchSyncSortHeaders() {
    const p = document.getElementById(BATCH_PANEL_ID);
    if (!p) return;
    p.querySelectorAll('thead th.oyb-sortable').forEach((th) => {
      const key = th.getAttribute('data-sort') || '';
      const active = key && key === batchState.sortKey;
      th.classList.toggle('oyb-sorted', active);
      const ic = th.querySelector('.oyb-sort-ic');
      if (ic) ic.textContent = active ? (batchState.sortDir === 'asc' ? '▲' : '▼') : '⇅';
    });
  }

  function batchGetSortedRows() {
    const list = batchState.rows.slice();
    const key = batchState.sortKey;
    if (!key) return list;
    const dir = batchState.sortDir === 'asc' ? 1 : -1;
    const getVal = (r) => {
      if (key === 'remSets') return Number(r.remainingSets) || 0;
      if (key === 'target') return Number(r.target) || 0;
      if (key === 'buf') return batchRowPriceBuf(r);
      if (key === 'pnl') {
        const trig = batchCheckTrigger(r);
        if (trig.livePnl && trig.livePnl.missing === 0 && Number.isFinite(trig.livePnl.net)) {
          return trig.livePnl.net;
        }
        return null;
      }
      return 0;
    };
    const cache = new Map();
    list.forEach((r) => cache.set(r.id, getVal(r)));
    list.sort((a, b) => {
      const va = cache.get(a.id);
      const vb = cache.get(b.id);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return (va - vb) * dir;
    });
    return list;
  }

  function batchSyncTopUi(focusConfirm) {
    const p = document.getElementById(BATCH_PANEL_ID);
    if (!p) return;
    const apiDot = p.querySelector('#oybApiDot');
    const apiTxt = p.querySelector('#oybApiTxt');
    apiDot.classList.toggle('ok', batchState.hasAuth);
    apiTxt.textContent = batchState.hasAuth ? 'API آماده (در حافظه)' : 'منتظر نشست کارگزاری';
    const ck = batchTehranClock();
    const clockEl = p.querySelector('#oybClock');
    if (clockEl) {
      clockEl.textContent = batchClockStr(ck);
      clockEl.title = ck.src === 'broker' ? 'ساعت هماهنگ با کارگزاری' : 'ساعت تهران (مرورگر)';
    }
    const ab = p.querySelector('#oybArmBtn');
    ab.className = 'oyb-btn ' + (batchState.armed ? 'armed' : 'arm');
    ab.textContent = batchState.armed ? '🔴 مسلح (فعال) — توقف' : '🔒 مسلح‌سازی';
    const cfChk = p.querySelector('#oybConfirmFire');
    if (cfChk) cfChk.checked = batchState.confirmFire !== false;
    p.querySelector('#oybNotifWin').checked = !!batchState.notifWin;
    p.querySelector('#oybNotifBroker').checked = !!batchState.notifBroker;
    p.querySelector('#oybCutEn').checked = !!batchState.cutoffEnabled;
    const eligibleRows = batchState.rows.filter((r) => r.remainingSets > 0);
    const activeCnt = eligibleRows.filter((r) => r.enabled).length;
    p.querySelector('#oybSummary').textContent = 'فعال: ' + fa(activeCnt) + ' از ' + fa(batchState.rows.length);
    const checkAllEl = p.querySelector('#oybCheckAll');
    if (checkAllEl) {
      checkAllEl.disabled = eligibleRows.length === 0;
      checkAllEl.checked = eligibleRows.length > 0 && activeCnt === eligibleRows.length;
      checkAllEl.title = 'فعال کردن همه / غیرفعال کردن همه';
    }
    batchSyncSortHeaders();

    const cf = p.querySelector('#oybConfirm');
    const showCf = batchState.confirmArmOpen || !!batchState.confirmFireRowId || batchState.confirmClearAllOpen;
    cf.style.display = showCf ? 'flex' : 'none';
    const yesBtn = p.querySelector('#oybConfirmYes');
    if (batchState.confirmClearAllOpen) {
      p.querySelector('#oybConfirmTxt').textContent =
        'آیا از پاک کردن تمام ' + fa(batchState.rows.length) + ' موقعیت از پنجره ماتریس اطمینان دارید؟';
      yesBtn.textContent = '🗑 تأیید پاک کردن همه';
    } else if (batchState.confirmFireRowId) {
      const rr = batchState.rows.find((x) => x.id === batchState.confirmFireRowId);
      p.querySelector('#oybConfirmTxt').textContent =
        'ارسال فوری واقعی به کارگزاری برای «' + (rr ? rr.name : '') + '» (' + (rr ? fa(rr.remainingSets) : '۰') + ' ست) انجام شود؟';
      yesBtn.textContent = '⚡ تأیید ارسال فوری';
    } else if (batchState.confirmArmOpen) {
      p.querySelector('#oybConfirmTxt').textContent =
        'مسلح‌سازی ' + fa(activeCnt) + ' موقعیت برای ارسال واقعی مستقیم به بورس با عمق ' +
        fa(batchState.depthPct) + '٪، بافر اختصاصی هر ردیف و مکث ' + fa(batchState.cooldownSec) + ' ثانیه؟';
      yesBtn.textContent = '✅ تأیید و مسلح‌سازی';
    }
    if (focusConfirm && showCf && yesBtn) {
      setTimeout(() => { try { yesBtn.focus(); } catch (_) {} }, 0);
    }

    const setIfUnfocused = (sel, val) => { const el = p.querySelector(sel); if (el && document.activeElement !== el) el.value = String(val); };
    setIfUnfocused('#oybCutTime', batchState.cutoffTime);
    setIfUnfocused('#oybDepth', batchState.depthPct);
    setIfUnfocused('#oybCd', batchState.cooldownSec);
    setIfUnfocused('#oybShd', batchState.shieldPct);
  }

  function batchIsOrderFilled(o) {
    if (!o) return false;
    const ex = Number(o.executedQuantity) || 0;
    const st = String(o.orderStatus || '').toLowerCase();
    return ex > 0 || st === 'completelysettled' || st === 'partiallysettled' || st === 'settled';
  }

  function batchRenderOrdersDrawer() {
    const el = document.getElementById('oybOrdersDrawer');
    if (!el) return;
    if (!batchState.ordersDrawer) { el.style.display = 'none'; el.innerHTML = ''; return; }
    el.style.display = 'block';
    const all = batchState.ordersDrawer;
    const list = batchState.ordersOnlyOk ? all.filter(batchIsOrderFilled) : all;
    const shown = list.slice(0, 80);
    const reqYmd = batchState.ordersDate || batchTodayYmd();
    const reqDash = reqYmd.length === 8 ? (reqYmd.slice(0, 4) + '-' + reqYmd.slice(4, 6) + '-' + reqYmd.slice(6, 8)) : '';

    const rowsHtml = shown.map((o) => {
      const direct = o.instrumentName || o.lVal18 || o.lVal18AFC || o.symbol || o.instrumentTitle || '';
      const info = batchState.ordersSymInfo.get(String(o.instrumentId || '').trim());
      const sym = direct || (info && info.sym) || '—';
      const symSrc = direct ? 'پاسخ GetOrders' : ((info && info.src) || 'در پاسخ GetOrders/موقعیت‌ها/پرتفوی یافت نشد');
      const side = String(o.orderSide || '').toLowerCase() === 'sell' ? '<span class="oyb-side sell">فروش</span>' : '<span class="oyb-side buy">خرید</span>';
      const rawSt = String(o.orderStatus || '');
      const stCls = batchIsOrderFilled(o) ? 'oyb-st-ok' : (/cancel/i.test(rawSt) ? 'oyb-st-can' : (/err|rej/i.test(rawSt) ? 'oyb-st-err' : 'oyb-st-can'));
      const stFa = rawSt === 'CompletelySettled' ? 'انجام‌شده' : (rawSt === 'PartiallySettled' ? 'جزئی' : (rawSt === 'Cancelled' ? 'لغو‌شده' : rawSt));
      const dtStr = String(o.createdDate || '');
      const datePart = dtStr.slice(0, 10);
      const timePart = dtStr.slice(11, 19);
      const isOtherDay = reqDash && /^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart !== reqDash;
      const shownTime = isOtherDay ? (datePart.slice(5) + ' ' + timePart) : timePart;
      return `<tr>
        <td dir="ltr" style="color:#475569">${escHtml(o.orderId || '')}</td>
        <td title="منبع نام: ${escHtml(symSrc)}"><span class="oyb-sym">${escHtml(sym)}</span></td>
        <td dir="ltr" style="color:#64748b;font-size:10px">${escHtml(o.instrumentId || '')}</td>
        <td>${side}</td>
        <td>${fa(o.executedQuantity || 0)} / ${fa(o.totalQuantity || 0)}</td>
        <td dir="ltr" style="font-variant-numeric:tabular-nums">${hudFmtInt(o.executedPrice || o.orderPrice || 0)}</td>
        <td dir="ltr" style="color:${isOtherDay ? '#b45309' : '#475569'}" title="${escHtml(dtStr)}">${escHtml(shownTime)}</td>
        <td><span class="${stCls}">${escHtml(stFa)}</span></td>
      </tr>`;
    }).join('');

    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
        <span style="color:#1e293b;font-weight:600">سفارش‌ها و معاملات امروز — ${escHtml(reqDash)} (${fa(list.length)} از ${fa(all.length)})</span>
        <button type="button" class="oyb-btn ${batchState.ordersOnlyOk ? 'flt-on' : ''}" id="oybOrdOkBtn">✓ فقط معاملات موفق</button>
        <button type="button" class="oyb-rbtn" id="oybOrdRefBtn">↻ بروزرسانی</button>
        <button type="button" class="oyb-rbtn" id="oybCloseOrdD" style="margin-inline-start:auto">بستن ✕</button>
      </div>
      <div style="font-size:10px;color:#64748b;margin-bottom:5px">منبع لیست: API رسمی GetOrders کارگزاری (شامل سفارش‌های انجام‌شده، لغو‌شده و خطادار تاریخ انتخابی). برای دیدن منبع نام هر نماد، موس را روی آن نگه دارید.</div>
      <table style="width:100%;font-size:10.5px">
        <thead><tr><th>شماره</th><th>نماد</th><th>شناسه</th><th>جهت</th><th>انجام/کل</th><th>قیمت</th><th>زمان</th><th>وضعیت</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="padding:12px;color:#64748b">موردی مطابق فیلتر یافت نشد.</td></tr>'}</tbody>
      </table>`;

    const okBtn = el.querySelector('#oybOrdOkBtn');
    if (okBtn) okBtn.addEventListener('click', () => {
      batchState.ordersOnlyOk = !batchState.ordersOnlyOk;
      batchRenderOrdersDrawer();
    });
    const refBtn = el.querySelector('#oybOrdRefBtn');
    if (refBtn) refBtn.addEventListener('click', () => {
      batchState.ordersDrawer = null;
      batchToggleOrdersDrawer();
    });
    const closeBtn = el.querySelector('#oybCloseOrdD');
    if (closeBtn) closeBtn.addEventListener('click', () => { batchState.ordersDrawer = null; batchRenderOrdersDrawer(); });
  }

  function batchRenderLog() {
    const wrap = document.getElementById('oybLogWrap');
    const chev = document.getElementById('oybLogChev');
    const cntEl = document.getElementById('oybLogCnt');
    const clrBtn = document.getElementById('oybLogClear');
    const isOpen = batchState.logOpen !== false;
    if (wrap) wrap.classList.toggle('is-closed', !isOpen);
    if (chev) chev.textContent = isOpen ? '▾' : '▸';
    if (cntEl) cntEl.textContent = fa(batchState.logs.length);
    if (clrBtn) clrBtn.style.visibility = batchState.logs.length ? 'visible' : 'hidden';
    const el = document.getElementById('oybLog');
    if (!el) return;
    if (!batchState.logs.length) {
      el.innerHTML = '<span style="color:#64748b">گزارش رویدادهای ماتریس اینجا نمایش داده می‌شود.</span>';
      return;
    }
    el.innerHTML = '<div style="width:100%">' + batchState.logs.slice(0, 20).map((x) => {
      const col = x.tone === 'ok' ? '#047857' : (x.tone === 'err' ? '#b91c1c' : (x.tone === 'warn' ? '#b45309' : '#1d4ed8'));
      return `<div style="color:${col};margin-bottom:2px;font-weight:400"><span style="color:#64748b">[${x.ts}]</span> ${escHtml(x.msg)}</div>`;
    }).join('') + '</div>';
  }

  function batchRenderRowsLiveOnly() {
    const tb = document.getElementById('oybBody');
    if (!tb) return;
    batchState.rows.forEach((r) => {
      const tr = tb.querySelector('tr[data-rid="' + r.id + '"]');
      if (!tr) return;
      const trig = batchCheckTrigger(r);
      const pnlEl = tr.querySelector('[data-cell="pnl"]');
      if (pnlEl) {
        const tsTxt = batchState.lastPollAt ? ('به‌روزرسانی: ' + new Date(batchState.lastPollAt).toTimeString().slice(0, 8)) : '';
        if (trig.livePnl && trig.livePnl.missing === 0) {
          const dist = (r.target || 0) - trig.livePnl.net;
          const effNet = (trig.effPnl && trig.effPnl.missing === 0) ? trig.effPnl.net : trig.livePnl.net;
          let subHtml = '';
          if (r.mode === 'price') {
            const condPnl = batchCalcPnlAtPrices(r, r.legs.map((lx) => lx.limitPx), r.remainingSets);
            if (condPnl.missing === 0) {
              const amtHtml = `<span dir="ltr">${hudFmtInt(condPnl.net)}</span> ریال`;
              subHtml = trig.fire
                ? `<span style="color:#059669">✅ سود متناسب قیمت: ${amtHtml}</span>`
                : `سود متناسب قیمت: ${amtHtml}`;
            } else {
              subHtml = trig.fire ? '✅ شرط قیمت برقرار' : 'قیمت شرط کامل نیست';
            }
          } else if (effNet >= (r.target || 0)) {
            subHtml = '✅ تارگت لمس شد (آماده)';
          } else if (dist <= 0) {
            subHtml = '<span style="color:#b45309">بافر مانع (با بافر: ' + hudFmtInt(effNet) + ')</span>';
          } else {
            subHtml = 'فاصله: ' + hudFmtInt(dist);
          }
          pnlEl.title = tsTxt ? ('بر اساس سرخط زنده بازار — ' + tsTxt) : 'بر اساس سرخط زنده بازار';
          pnlEl.innerHTML = `<div class="${trig.livePnl.net >= 0 ? 'oyb-pos' : 'oyb-neg'}" dir="ltr">${hudFmtInt(trig.livePnl.net)}</div><div style="font-size:10px;color:#64748b">${subHtml}</div>`;
        } else if (trig.zeroQty) {
          pnlEl.innerHTML = '<span style="color:#94a3b8;font-size:10px">حجم صفر</span>';
        } else if (trig.noIdSym) {
          pnlEl.innerHTML = `<span style="color:#b45309;font-size:10px">شناسه ${escHtml(trig.noIdSym)} یافت نشد</span>`;
        } else if (trig.noBookSym) {
          pnlEl.innerHTML = `<span style="color:#94a3b8;font-size:10px">صف خالی (${escHtml(trig.noBookSym)})</span>`;
        } else {
          pnlEl.innerHTML = '<span style="color:#94a3b8">در حال دریافت…</span>';
        }
      }
      r.legs.forEach((l, li) => {
        const lqNumEl = tr.querySelector('[data-lqty="' + li + '"]');
        if (lqNumEl) lqNumEl.textContent = '×' + fa(l.ratio * Math.max(1, r.remainingSets));
        const qEl = tr.querySelector('[data-lq="' + li + '"]');
        if (!qEl) return;
        const q = batchGetLiveQuote(l);
        const px = q ? (l.orderSide === 'sell' ? q.bid : q.ask) : 0;
        const qv = q ? (l.orderSide === 'sell' ? q.bidQty : q.askQty) : 0;
        if (q) qEl.textContent = (px > 0 ? hudFmtInt(px) : '0') + ' (' + hudFmtInt(qv) + ')';
        else qEl.textContent = '—';
        const pxInp = tr.querySelector('input[data-act="legPx"][data-li="' + li + '"]');
        if (pxInp) {
          const isLiveMode = r.mode !== 'price';
          pxInp.classList.toggle('is-live', isLiveMode);
          if (isLiveMode) {
            pxInp.title = 'حالت سود فعال است: مطابق مظنه زنده تغییر می‌کند. با ویرایش، ماشه به حالت قیمت منتقل می‌شود.';
            if (q && px > 0 && document.activeElement !== pxInp) {
              const liveFmt = hudFmtInt(px);
              if (pxInp.value !== liveFmt) pxInp.value = liveFmt;
            }
          } else {
            pxInp.title = 'قیمت شرط قفل‌شده در حالت قیمت';
          }
        }
      });
      const stTxtEl = tr.querySelector('[data-cell="statusTxt"]');
      const stXEl = tr.querySelector('[data-act="clrStatus"]');
      const nowMs = Date.now();
      if (stTxtEl) {
        const cdLeft = r.cooldownUntil > nowMs ? Math.ceil((r.cooldownUntil - nowMs) / 1000) : 0;
        let line = r.statusText;
        if (cdLeft > 0) line = 'مکث ایمنی (' + fa(cdLeft) + 'ث) — مانده ' + fa(r.remainingSets);
        else if (r.status === 'waiting' && trig.depth) {
          line = trig.depth.execSets > 0
            ? ('آماده شلیک: ' + fa(trig.depth.execSets) + ' ست')
            : (trig.depth.blocked || 'منتظر شرط');
        }
        stTxtEl.textContent = line;
      }
      const canDismiss = r.status === 'error' || r.status === 'legging' || r.status === 'fired' || r.status === 'partial' || r.status === 'done';
      if (stXEl) stXEl.style.display = canDismiss ? 'inline-block' : 'none';
      const showRedAlert = (r.status === 'legging' || r.status === 'error') && r.alertUntil > nowMs;
      tr.classList.toggle('oyb-row-alert', showRedAlert);
      tr.classList.toggle('oyb-row-off', !r.enabled && r.remainingSets > 0 && !showRedAlert);
      tr.classList.toggle('oyb-row-done', r.remainingSets === 0);
    });
    const checkAllEl = document.getElementById('oybCheckAll');
    if (checkAllEl) {
      const elig = batchState.rows.filter((x) => x.remainingSets > 0);
      const act = elig.filter((x) => x.enabled).length;
      checkAllEl.disabled = elig.length === 0;
      checkAllEl.checked = elig.length > 0 && act === elig.length;
    }
  }

  function batchRenderRows() {
    const tb = document.getElementById('oybBody');
    if (!tb) return;
    if (!batchState.rows.length) {
      tb.innerHTML = '<tr><td colspan="9" style="padding:20px;color:#64748b">هیچ موقعیتی به ماتریس ارسال نشده است. از تب «موقعیت‌های باز» برنامه اصلی دکمه «ارسال دسته‌ای به کارگزاری» را بزنید.</td></tr>';
      batchSyncTopUi();
      return;
    }
    tb.innerHTML = batchGetSortedRows().map((r) => {
      const bufVal = batchRowPriceBuf(r);
      const legsHtml = r.legs.map((l, li) => {
        const isLiveMode = r.mode !== 'price';
        const qInit = isLiveMode ? batchGetLiveQuote(l) : null;
        const liveInitPx = qInit ? (l.orderSide === 'sell' ? (Number(qInit.bid) || 0) : (Number(qInit.ask) || 0)) : 0;
        const showPx = isLiveMode ? (liveInitPx > 0 ? liveInitPx : l.limitPx) : l.limitPx;
        return `
        <div class="oyb-leg">
          <span class="oyb-side ${l.orderSide}">${l.orderSide === 'buy' ? 'خرید' : 'فروش'}</span>
          <span class="oyb-sym">${escHtml(l.symbol)}</span>
          <span data-lqty="${li}" style="color:#64748b;font-size:10px">×${fa(l.ratio * Math.max(1, r.remainingSets))}</span>
          <span class="oyb-q" data-lq="${li}">—</span>
          <input type="text" inputmode="numeric" class="oyb-inp px${isLiveMode ? ' is-live' : ''}" data-act="legPx" data-rid="${escHtml(r.id)}" data-li="${li}" value="${showPx > 0 ? hudFmtInt(showPx) : ''}" placeholder="قیمت">
        </div>
      `;
      }).join('');
      return `
        <tr data-rid="${escHtml(r.id)}" class="${((r.status === 'legging' || r.status === 'error') && r.alertUntil > Date.now()) ? 'oyb-row-alert' : (r.remainingSets === 0 ? 'oyb-row-done' : (!r.enabled ? 'oyb-row-off' : ''))}">
          <td><input type="checkbox" data-act="en" data-rid="${escHtml(r.id)}" ${r.enabled && r.remainingSets > 0 ? 'checked' : ''} ${r.remainingSets === 0 ? 'disabled' : ''}></td>
          <td style="text-align:right">
            <div style="font-weight:500;color:#1e293b">${escHtml(r.name)}</div>
            <div style="font-size:10px;color:#64748b">${escHtml(r.stockName || '')}</div>
            ${r.reconText ? `<div style="font-size:10px;font-weight:400;color:${r.reconOk ? '#059669' : '#b45309'}">${escHtml(r.reconText)}</div>` : ''}
          </td>
          <td>
            <input type="text" inputmode="numeric" class="oyb-inp qty" data-act="remSets" data-rid="${escHtml(r.id)}" value="${hudFmtInt(r.remainingSets)}">
            <div style="font-size:9.5px;color:#64748b">از ${fa(r.maxSets)}</div>
          </td>
          <td><button type="button" class="oyb-mode ${r.mode}" data-act="mode" data-rid="${escHtml(r.id)}">${r.mode === 'price' ? 'قیمت' : 'سود'}</button></td>
          <td>
            <div class="oyb-tgt-wrap">
              <input type="text" inputmode="numeric" class="oyb-inp tgt" data-act="tgt" data-rid="${escHtml(r.id)}" value="${r.target ? hudFmtInt(r.target) : ''}" placeholder="مثلاً 5,000,000 یا -2,000,000">
              <input type="checkbox" class="oyb-tgt-lnk" data-act="linkTgt" data-rid="${escHtml(r.id)}" ${r.linkTargetQty !== false ? 'checked' : ''} title="قفل تناسب سود تارگت با حجم: در صورت تغییر حجم (ست)، سود تارگت به‌صورت خودکار به همان نسبت تغییر می‌کند.">
            </div>
          </td>
          <td><input type="text" inputmode="numeric" class="oyb-inp buf" data-act="rowBuf" data-rid="${escHtml(r.id)}" value="${hudFmtInt(bufVal)}" title="بافر این موقعیت (پیش‌فرض: ۰٫۱٪ کمترین قیمت ساق‌ها بین ۱ تا ۱۰۰ ریال؛ مقدار دستی آزاد و غیرمنفی)"></td>
          <td>${legsHtml}</td>
          <td data-cell="pnl">—</td>
          <td>
            <div class="oyb-st-wrap" data-cell="status" style="font-size:10.5px;color:#475569;margin-bottom:4px;font-weight:400">
              <span data-cell="statusTxt">${escHtml(r.statusText)}</span>
              <button type="button" class="oyb-st-x" data-act="clrStatus" data-rid="${escHtml(r.id)}" title="بستن و پاک‌کردن این پیام" style="display:${(r.status === 'error' || r.status === 'legging' || r.status === 'fired' || r.status === 'partial' || r.status === 'done') ? 'inline-block' : 'none'}">✕</button>
            </div>
            <div style="display:flex;gap:4px;justify-content:center">
              <button type="button" class="oyb-rbtn fire" data-act="fireNow" data-rid="${escHtml(r.id)}" title="ارسال فوری واقعی این موقعیت به کارگزاری (با تیک «تأیید ارسال فوری» قبل از ارسال تأیید می‌گیرد)">⚡</button>
              <button type="button" class="oyb-rbtn" data-act="manual" data-rid="${escHtml(r.id)}" title="باز کردن پنجره‌های سفارش دستی در کارگزاری همراه با پنجره سود/زیان آفست افزونه">🛒</button>
              <button type="button" class="oyb-rbtn" data-act="del" data-rid="${escHtml(r.id)}" title="حذف از ماتریس">×</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tb.querySelectorAll('[data-act="en"]').forEach((el) => {
      el.addEventListener('change', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        r.enabled = !!el.checked;
        batchSave();
        batchSyncTopUi();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="mode"]').forEach((el) => {
      el.addEventListener('click', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        const tr = el.closest('tr');
        if (r.mode !== 'price') {
          // Switching profit -> price: lock each leg at the current live price snapshot
          r.legs.forEach((l, li) => {
            const q = batchGetLiveQuote(l);
            const livePx = q ? (l.orderSide === 'sell' ? (Number(q.bid) || 0) : (Number(q.ask) || 0)) : 0;
            if (livePx > 0) l.limitPx = Math.round(livePx);
            if (tr) {
              const pi = tr.querySelector('input[data-act="legPx"][data-li="' + li + '"]');
              if (pi) {
                pi.classList.remove('is-live');
                pi.value = l.limitPx > 0 ? hudFmtInt(l.limitPx) : '';
              }
            }
          });
          r.mode = 'price';
          if (!r.priceBufCustom) {
            r.priceBuf = batchCalcDefaultPriceBuf(r.legs);
            if (tr) {
              const bi = tr.querySelector('input[data-act="rowBuf"]');
              if (bi) bi.value = hudFmtInt(r.priceBuf);
            }
          }
          el.className = 'oyb-mode price';
          el.textContent = 'قیمت';
        } else {
          // Switching price -> profit: dim inputs and resume following live order book
          r.mode = 'profit';
          el.className = 'oyb-mode profit';
          el.textContent = 'سود';
          if (tr) {
            r.legs.forEach((l, li) => {
              const pi = tr.querySelector('input[data-act="legPx"][data-li="' + li + '"]');
              if (pi) pi.classList.add('is-live');
            });
          }
        }
        batchDisarm('به‌دلیل تغییر حالت ماشه، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="remSets"]').forEach((el) => {
      hudBindNumericGuard(el, false);
      el.addEventListener('input', () => {
        hudApplyLiveThousands(el);
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        const prevSets = r.remainingSets;
        const prevZero = prevSets === 0;
        const v = batchParseNum(el.value);
        r.remainingSets = Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
        if (r.remainingSets > r.maxSets) r.maxSets = r.remainingSets;
        if (r.linkTargetQty !== false && r.remainingSets > 0 && r.remainingSets !== prevSets) {
          if (!Number.isFinite(r.targetPerSet) || r.targetPerSet === 0) {
            if (prevSets > 0 && r.target !== 0) r.targetPerSet = r.target / prevSets;
          }
          if (Number.isFinite(r.targetPerSet) && r.targetPerSet !== 0) {
            r.target = Math.round(r.targetPerSet * r.remainingSets);
            const ti = tb.querySelector('input[data-act="tgt"][data-rid="' + r.id + '"]');
            if (ti) ti.value = r.target ? hudFmtInt(r.target) : '';
          }
        }
        const cb = tb.querySelector('input[data-act="en"][data-rid="' + r.id + '"]');
        if (r.remainingSets > 0) {
          if (prevZero) { r.enabled = true; r.status = 'waiting'; r.cooldownUntil = 0; }
          if (cb) { cb.disabled = false; cb.checked = !!r.enabled; }
        } else {
          r.enabled = false;
          if (cb) { cb.disabled = true; cb.checked = false; }
        }
        batchDisarm('به‌دلیل ویرایش حجم، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
        batchSyncTopUi();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="linkTgt"]').forEach((el) => {
      el.addEventListener('change', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        r.linkTargetQty = !!el.checked;
        if (r.linkTargetQty && r.remainingSets > 0) {
          r.targetPerSet = r.target / r.remainingSets;
        }
        batchSave();
      });
    });
    tb.querySelectorAll('[data-act="clrStatus"]').forEach((el) => {
      el.addEventListener('click', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        r.status = 'waiting';
        r.statusText = 'منتظر شرط';
        r.alertUntil = 0;
        r.shieldAlert = null;
        batchSave();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="tgt"]').forEach((el) => {
      hudBindNumericGuard(el, true);
      el.addEventListener('input', () => {
        hudApplyLiveThousands(el, true);
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        const v = batchParseNum(el.value);
        r.target = Number.isFinite(v) ? Math.round(v) : 0;
        if (r.remainingSets > 0) r.targetPerSet = r.target / r.remainingSets;
        r.mode = 'profit';
        const mb = tb.querySelector('button[data-act="mode"][data-rid="' + r.id + '"]');
        if (mb) { mb.className = 'oyb-mode profit'; mb.textContent = 'سود'; }
        const tr = el.closest('tr');
        if (tr) tr.querySelectorAll('input[data-act="legPx"]').forEach((pi) => pi.classList.add('is-live'));
        batchDisarm('به‌دلیل تغییر سود تارگت، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="rowBuf"]').forEach((el) => {
      hudBindNumericGuard(el, false);
      el.addEventListener('input', () => {
        hudApplyLiveThousands(el, false);
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        const rawTxt = String(el.value || '').trim();
        if (!rawTxt) return;
        const v = batchParseNum(rawTxt);
        if (Number.isFinite(v) && v >= 0) {
          r.priceBuf = Math.round(v);
          r.priceBufCustom = true;
        }
        batchDisarm('به‌دلیل تغییر بافر «' + r.name + '»، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
        batchRenderRowsLiveOnly();
      });
      el.addEventListener('blur', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        const rawTxt = String(el.value || '').trim();
        if (!rawTxt) {
          r.priceBufCustom = false;
          r.priceBuf = batchCalcDefaultPriceBuf(r.legs);
          el.value = hudFmtInt(r.priceBuf);
          batchSave();
          batchRenderRowsLiveOnly();
        }
      });
    });
    tb.querySelectorAll('[data-act="legPx"]').forEach((el) => {
      hudBindNumericGuard(el, false);
      el.addEventListener('input', () => {
        hudApplyLiveThousands(el);
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        const li = Number(el.getAttribute('data-li'));
        if (!r || !r.legs[li]) return;
        const wasLiveMode = r.mode !== 'price';
        const tr = el.closest('tr');
        if (wasLiveMode) {
          r.legs.forEach((lx, idx) => {
            if (idx === li) return;
            const qx = batchGetLiveQuote(lx);
            const livePx = qx ? (lx.orderSide === 'sell' ? (Number(qx.bid) || 0) : (Number(qx.ask) || 0)) : 0;
            if (livePx > 0) lx.limitPx = Math.round(livePx);
          });
        }
        const v = batchParseNum(el.value);
        r.legs[li].limitPx = Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
        r.mode = 'price';
        if (tr) {
          r.legs.forEach((lx, idx) => {
            const pi = tr.querySelector('input[data-act="legPx"][data-li="' + idx + '"]');
            if (pi) {
              pi.classList.remove('is-live');
              if (wasLiveMode && idx !== li) pi.value = lx.limitPx > 0 ? hudFmtInt(lx.limitPx) : '';
            }
          });
        }
        const mb = tb.querySelector('button[data-act="mode"][data-rid="' + r.id + '"]');
        if (mb) { mb.className = 'oyb-mode price'; mb.textContent = 'قیمت'; }
        if (!r.priceBufCustom) {
          r.priceBuf = batchCalcDefaultPriceBuf(r.legs);
          const bi = tb.querySelector('input[data-act="rowBuf"][data-rid="' + r.id + '"]');
          if (bi) bi.value = hudFmtInt(r.priceBuf);
        }
        const resPnl = batchCalcPnlAtPrices(r, r.legs.map((lx) => lx.limitPx), r.remainingSets);
        if (resPnl.missing === 0) {
          r.target = resPnl.net;
          if (r.remainingSets > 0) r.targetPerSet = r.target / r.remainingSets;
          const ti = tb.querySelector('input[data-act="tgt"][data-rid="' + r.id + '"]');
          if (ti) ti.value = hudFmtInt(r.target);
        }
        batchDisarm('به‌دلیل تغییر قیمت شرط ساق، ماتریس غیرمسلح شد.', 'warn');
        batchSave();
        batchRenderRowsLiveOnly();
      });
    });
    tb.querySelectorAll('[data-act="fireNow"]').forEach((el) => {
      el.addEventListener('click', () => {
        const rid = el.getAttribute('data-rid');
        const r = batchState.rows.find((x) => x.id === rid);
        if (!r || !(r.remainingSets > 0)) return;
        if (batchState.confirmFire !== false) {
          batchState.confirmArmOpen = false;
          batchState.confirmClearAllOpen = false;
          batchState.confirmFireRowId = rid;
          batchSyncTopUi(true);
        } else {
          const livePxs = r.legs.map((l) => {
            const q = batchGetLiveQuote(l);
            return q ? (l.orderSide === 'sell' ? (Number(q.bid) || 0) : (Number(q.ask) || 0)) : 0;
          });
          batchFireRow(r, { execSets: r.remainingSets, livePxs }, true);
        }
      });
    });
    tb.querySelectorAll('[data-act="manual"]').forEach((el) => {
      el.addEventListener('click', () => {
        const r = batchState.rows.find((x) => x.id === el.getAttribute('data-rid'));
        if (!r || !(r.remainingSets > 0)) return;
        const legs = r.legs.map((l, idx) => ({
          symbol: l.symbol,
          assetType: l.assetType,
          orderSide: l.orderSide,
          quantity: r.remainingSets * l.ratio,
          price: (r.shieldAlert && r.shieldAlert.unfilledIdx === idx && r.shieldAlert.shieldPx > 0) ? r.shieldAlert.shieldPx : l.limitPx
        }));
        const chartMeta = {
          mode: 'offset',
          title: r.name + ' (آفست)',
          stockName: r.stockName || '',
          size: r.size > 0 ? r.size : 1000,
          ref: null,
          feeEntry: !!r.feeEntry,
          feeEx: !!r.feeEx,
          exMode: 'all',
          priceMode: 'queue',
          rates: r.rates || hudDefaultRates(),
          realizedPnl: Math.round(r.realizedPnl || 0),
          target: Number.isFinite(r.target) ? r.target : null,
          sentAt: Date.now(),
          legs: r.legs.map((l, idx) => {
            const qty = r.remainingSets * l.ratio;
            const qScale = l.origQty > 0 ? (qty / l.origQty) : 1;
            const effPx = (r.shieldAlert && r.shieldAlert.unfilledIdx === idx && r.shieldAlert.shieldPx > 0) ? r.shieldAlert.shieldPx : l.limitPx;
            return {
              symbol: l.symbol,
              assetType: l.assetType,
              type: l.type,
              side: l.side,
              orderSide: l.orderSide,
              qty,
              prem: l.sentPrem || 0,
              sentExitPx: effPx || 0,
              entrySignedVal: Number.isFinite(l.entrySignedVal) ? l.entrySignedVal * qScale : 0,
              entryFeeRem: Number.isFinite(l.entryFeeRem) ? l.entryFeeRem * qScale : 0,
              noBookZero: !!l.noBookZero
            };
          })
        };
        offsetPositions({ title: r.name, legs, chartMeta }).then((res) => {
          if (res && !res.ok) {
            batchShowBrokerToast('warn', 'پنجره سفارش دستی باز نشد', res.message || 'خطا در باز کردن پنجره سفارش');
          }
        });
      });
    });
    tb.querySelectorAll('[data-act="del"]').forEach((el) => {
      el.addEventListener('click', () => {
        const rid = el.getAttribute('data-rid');
        batchState.rows = batchState.rows.filter((x) => x.id !== rid);
        batchDisarm('ردیف حذف شد — ماتریس برای ایمنی غیرمسلح شد.', 'warn');
        batchSave();
        batchRenderRows();
        batchSyncTopUi();
      });
    });

    batchRenderRowsLiveOnly();
    batchRenderLog();
  }

  async function batchOpenFromApp(payload) {
    const incoming = Array.isArray(payload && payload.rows) ? payload.rows : [];
    if (!incoming.length) return fail('NO_BATCH_ROWS', 'هیچ موقعیتی برای ارسال انتخاب نشده است.');
    const isAppend = !!(payload && payload.append);
    let savedRows = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(BATCH_STORE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.confirmFire === 'boolean') batchState.confirmFire = saved.confirmFire;
        if (typeof saved.notifWin === 'boolean') batchState.notifWin = saved.notifWin;
        if (typeof saved.notifBroker === 'boolean') batchState.notifBroker = saved.notifBroker;
        if (typeof saved.logOpen === 'boolean') batchState.logOpen = saved.logOpen;
        if (typeof saved.sortKey === 'string') batchState.sortKey = saved.sortKey;
        if (saved.sortDir === 'asc' || saved.sortDir === 'desc') batchState.sortDir = saved.sortDir;
        if (typeof saved.cutoffEnabled === 'boolean') batchState.cutoffEnabled = saved.cutoffEnabled;
        if (typeof saved.cutoffTime === 'string' && batchParseClockSecs(saved.cutoffTime) != null) {
          if (saved.cutoffTime === '12:29:57' && !saved.cutoffCustom) {
            batchState.cutoffTime = '12:59:55';
            batchState.cutoffCustom = false;
          } else {
            batchState.cutoffTime = saved.cutoffTime;
            batchState.cutoffCustom = !!saved.cutoffCustom;
          }
        }
        if (Array.isArray(saved.rows)) savedRows = saved.rows;
      }
    } catch (_) {}
    batchDisarm('', 'info');
    batchState.confirmFireRowId = null;
    const normIncoming = incoming.map((r, i) => batchNormalizeRow(r, i));
    let added = 0, replaced = 0;
    if (isAppend) {
      if (!batchState.open && !batchState.rows.length && savedRows.length) {
        batchState.rows = savedRows.map((r, i) => batchNormalizeRow(r, i));
      }
      const dupKey = (r) => norm(String((r && r.name) || '')) + '||' + norm(String((r && r.stratType) || ''));
      normIncoming.forEach((nr) => {
        const k = dupKey(nr);
        const idx = batchState.rows.findIndex((x) => dupKey(x) === k);
        if (idx >= 0) {
          batchState.rows[idx] = nr;
          replaced++;
        } else {
          batchState.rows.push(nr);
          added++;
        }
      });
    } else {
      batchState.rows = normIncoming;
      added = normIncoming.length;
    }
    batchState.open = true;
    batchState.minimized = false;
    batchEnsurePanel();
    batchStartClockLoop();
    batchSave();
    const bannerMsg = isAppend
      ? ((added ? fa(added) + ' موقعیت اضافه' : '') + (added && replaced ? ' و ' : '') + (replaced ? fa(replaced) + ' موقعیت تکراری جایگزین' : '') + ' شد (مجموع: ' + fa(batchState.rows.length) + ' — غیرمسلح).')
      : (fa(batchState.rows.length) + ' موقعیت در حالت واقعی و «غیرمسلح» بارگذاری شد.');
    batchSetBanner('info', bannerMsg);
    batchLog('info', isAppend ? ('افزودن/جایگزینی از آپشن‌یار: ' + bannerMsg) : (fa(batchState.rows.length) + ' موقعیت از آپشن‌یار دریافت شد.'));
    batchRenderRows();
    batchSyncTopUi();
    batchResolveIds().then(() => {
      batchSave();
      clearTimeout(batchState.pollTimer);
      batchPollTick();
    });
    return { ok: true, count: batchState.rows.length, added, replaced, append: isAppend };
  }

  Object.assign(OY, {
    batchSaveRect, batchLoadRect, batchInjectStyle, batchEnsurePanel,
    batchSyncSortHeaders, batchGetSortedRows, batchSyncTopUi,
    batchIsOrderFilled, batchRenderOrdersDrawer, batchRenderLog,
    batchRenderRowsLiveOnly, batchRenderRows, batchOpenFromApp
  });
})();
