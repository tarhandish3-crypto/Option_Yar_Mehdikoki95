// broker-05-hud-ui.js — رابط کاربری، Shadow DOM، نمودار SVG و تایمر زنده پنجره‌های شناور سود/زیان
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;
  const {
    brkAuditAdd, isLogin, isStrategy, norm, rows, fill,
    openFloatingOrdersFromHud,
    HUD_STORE_LIST, HUDS, hudAllQuotes, escHtml, fa, fmtClock, money, pctStr,
    guessStockNameFromTitle, hudApplyLiveThousands, hudBasePrice,
    hudBindNumericGuard, hudCalcOffset, hudCalcStats, hudDefaultRates,
    hudFitX, hudFmtInt, hudIsLegCovered, hudIsLegCoveredDiffExp,
    hudNiceTicks, hudParseNum, hudPnl, hudRecordOffsetSample, hudSvgEl,
    lookupIdbContracts, pubFetchBatch, pubSearchInstrument,
    resolveSingleLegMeta, scrapeStrategyFormMeta
  } = OY;

  function hudBringToFront(hud) {
    if (!hud || !hud.host) return;
    hud.host.style.zIndex = String(++OY.st.hudZ);
  }

  function hudSaveAll() {
    if (OY.st.hudRestoring) return;
    try {
      const list = HUDS
        .filter((h) => h && h.st && Array.isArray(h.st.legs) && h.st.legs.length)
        .slice(-12)
        .map((h) => {
          const rect = h.host.getBoundingClientRect();
          return {
            meta: h.rawMeta,
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            width: h.customWidth > 0 ? Math.round(h.customWidth) : Math.round(rect.width),
            height: h.customHeight > 0 ? Math.round(h.customHeight) : 0,
            minimized: !!h.minimized,
            wide: !!h.wide,
            paused: !!h.paused,
            priceMode: h.st ? h.st.priceMode : 'queue',
            feeEntry: h.st ? !!h.st.feeEntry : true,
            feeEx: h.st ? !!h.st.feeEx : true,
            target: h.st && Number.isFinite(Number(h.st.target)) && Number(h.st.target) > 0 ? Math.round(Number(h.st.target)) : 0,
            lockedLegs: h.st && Array.isArray(h.st.legs)
              ? h.st.legs.map((l) => ({
                  locked: !!l.locked,
                  manualPrem: l.locked ? (Number.isFinite(Number(l.manualPrem)) ? Number(l.manualPrem) : 0) : 0,
                  qty: Math.max(1, Math.round(Number(l.qty) || 1))
                }))
              : []
          };
        });
      sessionStorage.setItem(HUD_STORE_LIST, JSON.stringify(list));
    } catch (e) {}
  }

  function hudComputePos(opts) {
    const maxL = Math.max(8, window.innerWidth - 260);
    const maxT = Math.max(8, window.innerHeight - 80);
    if (opts && Number.isFinite(opts.left) && Number.isFinite(opts.top)) {
      return {
        left: Math.max(8, Math.min(maxL, Math.round(opts.left))),
        top: Math.max(8, Math.min(maxT, Math.round(opts.top)))
      };
    }
    if (HUDS.length > 0) {
      const prev = HUDS[HUDS.length - 1];
      const pr = prev.host.getBoundingClientRect();
      let nl = Math.round(pr.left) + 28;
      let nt = Math.round(pr.top) + 32;
      if (nl > maxL) nl = 16 + (HUDS.length % 4) * 26;
      if (nt > maxT) nt = 16 + (HUDS.length % 4) * 26;
      return { left: Math.max(8, nl), top: Math.max(8, nt) };
    }
    return { left: 14, top: 14 };
  }

  function hudCreateHost(opts) {
    const id = ++OY.st.hudSeq;
    const pos = hudComputePos(opts);
    const wide = !!(opts && opts.wide);
    const maxVW = Math.max(380, window.innerWidth - 16);
    const maxVH = Math.max(300, window.innerHeight - 16);
    const customWidth = (opts && Number.isFinite(Number(opts.width)) && Number(opts.width) >= 380)
      ? Math.min(maxVW, Math.round(Number(opts.width)))
      : 0;
    const customHeight = (opts && Number.isFinite(Number(opts.height)) && Number(opts.height) >= 300)
      ? Math.min(maxVH, Math.round(Number(opts.height)))
      : 0;
    const initW = customWidth || Math.min(maxVW, wide ? 700 : 530);
    const minimized = !!(opts && opts.minimized);
    const host = document.createElement('div');
    host.className = 'oy-broker-hud';
    host.dataset.oyId = String(id);
    host.style.cssText = 'position:fixed;z-index:' + (++OY.st.hudZ) + ';top:' + pos.top + 'px;left:' + pos.left + 'px;width:' + initW + 'px;' + (customHeight && !minimized ? 'height:' + customHeight + 'px;' : '') + 'max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);font-family:Tahoma,Vazirmatn,Segoe UI,sans-serif;direction:rtl;';
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host{all:initial;font-family:Tahoma,Vazirmatn,Segoe UI,sans-serif;direction:rtl;color:#0f172a}
        *{box-sizing:border-box}
        .card{position:relative;display:flex;flex-direction:column;height:100%;max-height:calc(100vh - 16px);background:#fff;border:1px solid #cbd5e1;border-radius:11px;box-shadow:0 14px 38px rgba(15,23,42,.22);overflow:hidden;font-size:12px;color:#0f172a}
        .hdr{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:linear-gradient(135deg,#cfd8f3 0%,#dce4f7 55%,#d5e6f7 100%);color:#1e245e;border-bottom:2px solid #5260b8;cursor:move;user-select:none}
        .hdr-r{display:flex;align-items:center;gap:6px;min-width:0;flex:1}
        .title{font-weight:700;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#1e245e}
        .badge{display:inline-flex;align-items:center;gap:4px;font-size:10px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.78);border:1px solid #9aa8d9;color:#334155;white-space:nowrap;flex-shrink:0}
        .badge.live{background:#ecfdf5;border-color:#6ee7b7;color:#065f46}
        .badge.err{background:#fef2f2;border-color:#fca5a5;color:#991b1b}
        .dot{width:6px;height:6px;border-radius:50%;background:#64748b}
        .badge.live .dot{background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,.22)}
        .badge.err .dot{background:#dc2626}
        .btns{display:flex;align-items:center;gap:4px;flex-shrink:0}
        .ibtn{border:1px solid #9aa8d9;background:rgba(255,255,255,.78);color:#1e245e;border-radius:6px;padding:2px 7px;font:inherit;font-size:11px;cursor:pointer;line-height:1.35}
        .ibtn:hover{background:#ffffff;color:#1e245e;border-color:#4f5bb5}
        .body{flex:1 1 auto;min-height:0;padding:6px 9px 10px;display:flex;flex-direction:column;gap:5px;overflow-y:auto}
        .bar,.legend,.stats,.legs,.note{flex-shrink:0}
        .bar{display:flex;flex-direction:column;gap:4px;padding:5px 7px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:11px}
        .grp{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:5px 8px;width:100%}
        .grp-l{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px}
        .act-row{display:flex;flex-wrap:nowrap;align-items:center;gap:4px;width:100%;overflow-x:auto}
        label.ctl{display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:#1e293b;user-select:none}
        select.sel{font:inherit;font-size:11px;padding:2px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a}
        button.mini{font:inherit;font-size:10.5px;padding:3px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;cursor:pointer;white-space:nowrap;flex-shrink:0}
        button.mini:hover:not(:disabled){background:#f1f5f9}
        button.mini:disabled{opacity:.5;cursor:not-allowed}
        button.fillbtn{font:inherit;font-size:10.5px;font-weight:600;padding:3px 7px;border:1px solid #1d4ed8;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer;white-space:nowrap;flex-shrink:0}
        button.fillbtn:hover:not(:disabled){background:#1d4ed8}
        button.fillbtn:disabled{opacity:.55;cursor:not-allowed}
        button.appbtn{font:inherit;font-size:10.5px;font-weight:600;padding:3px 7px;border:1px solid #0f766e;border-radius:6px;background:#0d9488;color:#fff;cursor:pointer;white-space:nowrap;flex-shrink:0}
        button.appbtn:hover:not(:disabled){background:#0f766e}
        button.appbtn:disabled{opacity:.55;cursor:not-allowed}
        button.ordbtn{font:inherit;font-size:10.5px;font-weight:600;padding:3px 7px;border:1px solid #6d28d9;border-radius:6px;background:#7c3aed;color:#fff;cursor:pointer;white-space:nowrap;flex-shrink:0}
        button.ordbtn:hover:not(:disabled){background:#6d28d9}
        button.ordbtn:disabled{opacity:.55;cursor:not-allowed}
        .starter{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;font-size:11px;line-height:1.6}
        .starter-btns{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
        .starter-add{display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding-top:6px;border-top:1px solid #e2e8f0}
        .starter-inp{font:inherit;font-size:11px;padding:4px 7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;min-width:130px;flex:1}
        .starter-qty{font:inherit;font-size:11px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;width:62px;text-align:center}
        .starter-msg{font-size:10.5px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:4px 8px}
        .ord-note{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:7px;font-size:10.5px;line-height:1.5;border:1px solid #fde68a;background:#fffbeb;color:#92400e;flex-shrink:0}
        .ord-note.ok{border-color:#a7f3d0;background:#ecfdf5;color:#065f46}
        .ord-note.err{border-color:#fecaca;background:#fef2f2;color:#991b1b}
        .ord-note button{border:none;background:transparent;color:inherit;cursor:pointer;font-size:13px;line-height:1;padding:0 3px;flex-shrink:0}
        .spot{color:#334155;font-weight:600;font-size:11px;white-space:nowrap}
        .spot b{color:#1d4ed8}
        .chart-wrap{position:relative;flex:1 1 auto;min-height:150px;display:flex;flex-direction:column;border:1px solid #e2e8f0;border-radius:8px;background:#fff;overflow:hidden}
        svg#oySvg{display:block;width:100%;height:auto;touch-action:none;user-select:none}
        .card.has-h svg#oySvg{flex:1 1 auto;height:100%}
        svg#oySvg text{font-family:Tahoma,Vazirmatn,sans-serif;font-size:10px;fill:#64748b}
        svg#oySvg line.ax{stroke:#e2e8f0;stroke-width:1}
        svg#oySvg line.zero{stroke:#64748b;stroke-width:1.2;stroke-dasharray:3 3}
        svg#oySvg line.ref{stroke:#2563eb;stroke-width:1.3;stroke-dasharray:4 3}
        svg#oySvg text.ref-lbl{fill:#1d4ed8;font-weight:700;font-size:10px}
        svg#oySvg line.tgt{stroke:#059669;stroke-width:1.5;stroke-dasharray:5 3}
        svg#oySvg text.tgt-lbl{fill:#047857;font-weight:700;font-size:10px}
        svg#oySvg path.gross{fill:none;stroke:#94a3b8;stroke-width:1.4;stroke-dasharray:4 3}
        svg#oySvg path.main{fill:none;stroke:#0f172a;stroke-width:2.1;stroke-linejoin:round}
        svg#oySvg circle.be{fill:#fff;stroke:#0f172a;stroke-width:2}
        svg#oySvg circle.now{fill:#2563eb;stroke:#fff;stroke-width:2}
        svg#oySvg circle.now.gain{fill:#059669}
        svg#oySvg circle.now.loss{fill:#dc2626}
        svg#oySvg circle.snap-on{stroke:#f59e0b;stroke-width:2.5}
        svg#oySvg line.cross{stroke:#475569;stroke-width:1;stroke-dasharray:3 3;pointer-events:none}
        svg#oySvg circle.dot{fill:#0f172a;stroke:#fff;stroke-width:2;pointer-events:none}
        .tip{position:absolute;z-index:10;min-width:185px;max-width:255px;padding:6px 9px;border-radius:8px;background:rgba(15,23,42,.95);color:#f8fafc;font-size:11px;line-height:1.5;pointer-events:none;box-shadow:0 8px 20px rgba(15,23,42,.28)}
        .tip .r{display:flex;justify-content:space-between;align-items:center;gap:10px}
        .tip .r span{color:#cbd5e1}
        .tip .snap-tag{color:#fcd34d;font-weight:700;margin-bottom:2px;font-size:10.5px}
        .tip .snap-tag.red{color:#93c5fd}
        .legend{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:10px;color:#475569;padding:0 2px}
        .legend span{display:inline-flex;align-items:center;gap:4px}
        .lg-line{width:14px;height:0;border-top:2px solid #0f172a;display:inline-block}
        .lg-line.dash{border-top:1.5px dashed #94a3b8}
        .lg-line.ref{border-top:1.5px dashed #2563eb}
        .lg-line.tgt{border-top:1.5px dashed #059669}
        .tgt-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;width:100%;padding-top:3px;border-top:1px dashed #e2e8f0;font-size:10.5px}
        .tgt-inp{width:124px;padding:2px 6px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:10.5px;text-align:center;direction:ltr;background:#fff;color:#0f172a;outline:none;font-variant-numeric:tabular-nums}
        .tgt-inp:focus{border-color:#059669;box-shadow:0 0 0 2px rgba(5,150,105,.15)}
        .tgt-stat{font-size:10px;font-weight:600;color:#475569;margin-inline-start:auto}
        .tgt-stat.hit{color:#059669;font-weight:700}
        .tgt-stat.neg{color:#dc2626}
        .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
        .stat{background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;padding:4px 7px}
        .stat .k{font-size:10px;color:#64748b;margin-bottom:1px}
        .stat .v{font-size:11.5px;font-weight:700;color:#0f172a}
        .stat .v.hero{font-size:13.8px;font-weight:900;letter-spacing:0.1px}
        .stat .v.gain{color:#059669!important}
        .stat .v.loss{color:#dc2626!important}
        .stat .s{font-size:10px;color:#475569;margin-top:1px;line-height:1.3}
        .stat .s.gain{color:#059669;font-weight:600}
        .stat .s.loss{color:#dc2626;font-weight:600}
        .legs{border:1px solid #e2e8f0;border-radius:7px;overflow:hidden}
        .legs table{width:100%;border-collapse:collapse;font-size:10.5px}
        .legs th,.legs td{padding:3px 6px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap}
        .legs th{background:#f8fafc;color:#475569;font-weight:600}
        .legs tr:last-child td{border-bottom:none}
        .legs tr.is-locked td{background:#fffbeb}
        .px-edit{display:inline-flex;align-items:center;gap:3px}
        .px-inp{width:82px;padding:2px 4px;border:1px solid #cbd5e1;border-radius:5px;font:inherit;font-size:10.5px;text-align:center;direction:ltr;background:#fff;color:#0f172a;outline:none;font-variant-numeric:tabular-nums}
        .px-inp:focus{border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.15)}
        .legs tr.is-locked .px-inp{border-color:#f59e0b;background:#fefce8;font-weight:700;color:#92400e}
        .pin-btn{border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:5px;padding:1px 4px;font-size:10px;line-height:1.25;cursor:pointer}
        .pin-btn:hover{background:#e2e8f0}
        .legs tr.is-locked .pin-btn{border-color:#f59e0b;background:#fef3c7;color:#b45309}
        .px-src{font-size:9.5px;color:#64748b;margin-top:1px}
        .legs tr.is-locked .px-src{color:#b45309;font-weight:600}
        .qty-edit{display:inline-flex;align-items:center;gap:4px}
        .qty-inp{width:64px;padding:2px 4px;border:1px solid #cbd5e1;border-radius:5px;font:inherit;font-size:10.5px;text-align:center;direction:ltr;background:#fff;color:#0f172a;outline:none;font-variant-numeric:tabular-nums}
        .qty-inp:focus{border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.15)}
        .qty-inp.is-mod{border-color:#0d9488;background:#f0fdfa;font-weight:700;color:#0f766e}
        .s-buy{color:#059669;font-weight:700}
        .s-sell{color:#dc2626;font-weight:700}
        .diff{font-size:10px;color:#64748b}
        .diff.up,.diff.loss{color:#dc2626!important}
        .diff.dn,.diff.gain{color:#059669!important}
        .note{font-size:10px;color:#64748b;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
        .res-b{position:absolute;left:16px;right:16px;bottom:0;height:6px;cursor:ns-resize;z-index:20;touch-action:none}
        .res-r{position:absolute;top:36px;right:0;bottom:14px;width:6px;cursor:ew-resize;z-index:20;touch-action:none}
        .res-l{position:absolute;top:36px;left:0;bottom:14px;width:6px;cursor:ew-resize;z-index:20;touch-action:none}
        .res-bl{position:absolute;left:0;bottom:0;width:14px;height:14px;cursor:nesw-resize;z-index:22;touch-action:none}
        .res-br{position:absolute;right:0;bottom:0;width:14px;height:14px;cursor:nwse-resize;z-index:22;touch-action:none}
        .res-bl::after{content:'';position:absolute;left:3px;bottom:3px;width:8px;height:8px;border-left:2px solid #94a3b8;border-bottom:2px solid #94a3b8;border-bottom-left-radius:2px}
        .res-br::after{content:'';position:absolute;right:3px;bottom:3px;width:8px;height:8px;border-right:2px solid #94a3b8;border-bottom:2px solid #94a3b8;border-bottom-right-radius:2px}
        .card.is-min .res-b,.card.is-min .res-l,.card.is-min .res-r,.card.is-min .res-bl,.card.is-min .res-br{display:none}
        .hidden{display:none!important}
      </style>
      <div class="card${customHeight && !minimized ? ' has-h' : ''}${minimized ? ' is-min' : ''}" id="oyCard">
        <div class="hdr" id="oyHdr">
          <div class="hdr-r">
            <span class="title" id="oyTitle">نمودار زنده استراتژی</span>
            <span class="badge" id="oyBadge"><span class="dot"></span><span id="oyStatusTxt">آماده</span></span>
          </div>
          <div class="btns">
            <button type="button" class="ibtn" id="oyPause" title="توقف/شروع بروزرسانی زنده">⏸</button>
            <button type="button" class="ibtn" id="oyWide" title="تغییر عرض پنجره">⤢</button>
            <button type="button" class="ibtn" id="oyMin" title="جمع/باز کردن پنجره">—</button>
            <button type="button" class="ibtn" id="oyClose" title="بستن">×</button>
          </div>
        </div>
        <div class="body" id="oyBody">
          <div class="bar">
            <div class="grp">
              <div class="grp-l">
                <label class="ctl">منبع قیمت:
                  <select class="sel" id="oyPxMode">
                    <option value="queue">صف اول (خرید/فروش)</option>
                    <option value="last">آخرین معامله</option>
                  </select>
                </label>
                <label class="ctl" title="اعمال کارمزد ورود در نمودار و سود/زیان"><input type="checkbox" id="oyFeeEntry"> کارمزد ورود</label>
                <label class="ctl" title="اعمال کارمزد اعمال و مالیات نقل و انتقال در سررسید (یا کارمزد خروج در حالت آفست)"><input type="checkbox" id="oyFeeEx"> <span id="oyFeeExLbl">کارمزد اعمال</span></label>
              </div>
              <span class="spot" id="oySpot"></span>
            </div>
            <div class="act-row">
              <button type="button" class="mini" id="oyReset" title="دوبار کلیک روی نمودار هم برازش خودکار انجام می‌دهد">برازش</button>
              <button type="button" class="fillbtn" id="oyFillForm" title="پر کردن فیلدهای صفحه برآورد استراتژی و نام‌گذاری با ساق‌های همین پنجره">📋 پر کردن فرم</button>
              <button type="button" class="appbtn" id="oySendApp" title="پر کردن جدول و نمودار برنامه اختیار یار با قیمت‌های زنده همین پنجره">📈 ارسال به برنامه</button>
              <button type="button" class="ordbtn" id="oyOpenOrders" title="باز کردن پنجره‌های شناور جدید هر نماد در کارگزاری و پر کردن تعداد، قیمت و جهت (آماده زدن دکمه ثبت خرید/فروش توسط شما)">🛒 پنجره‌های سفارش</button>
            </div>
            <div class="tgt-row hidden" id="oyTargetRow">
              <label class="ctl" for="oyTargetInp">🎯 سود تارگت (ریال):</label>
              <input type="text" inputmode="numeric" class="tgt-inp" id="oyTargetInp" placeholder="مثلاً 5,000,000" title="سود هدف را به ریال وارد کنید تا خط تارگت و فاصله روی نمودار نمایش داده شود">
              <button type="button" class="mini" id="oyTargetClr" title="پاک کردن سود تارگت">✕</button>
              <span class="tgt-stat" id="oyTargetStat"></span>
            </div>
          </div>
          <div class="starter hidden" id="oyStarter">
            <div>هنوز استراتژی‌ای در این پنجره بارگذاری نشده است. می‌توانید استراتژی فرم برآورد کارگزاری را بخوانید، یک نماد اضافه کنید یا از برنامه اختیار یار ارسال نمایید:</div>
            <div class="starter-btns">
              <button type="button" class="fillbtn" id="oyStarterRead">📥 خواندن از فرم برآورد کارگزاری</button>
            </div>
            <div class="starter-add">
              <input type="text" class="starter-inp" id="oyAddSym" placeholder="نماد (مثلاً ضخود903 یا خودرو)">
              <select class="sel" id="oyAddSide">
                <option value="1">خرید</option>
                <option value="-1">فروش</option>
              </select>
              <input type="number" class="starter-qty" id="oyAddQty" min="1" value="1" title="تعداد">
              <button type="button" class="appbtn" id="oyAddLegBtn">+ نمایش در پنجره</button>
            </div>
            <div class="starter-msg hidden" id="oyStarterMsg"></div>
          </div>
          <div class="ord-note hidden" id="oyOrdNote"><span id="oyOrdNoteTxt"></span><button type="button" id="oyOrdNoteClose" title="بستن">×</button></div>
          <div class="chart-wrap" id="oyChartBox">
            <svg id="oySvg" viewBox="0 0 510 210"></svg>
            <div class="tip hidden" id="oyTip"></div>
          </div>
          <div class="legend" id="oyLegend">
            <span><i class="lg-line"></i><span id="oyLegMainTxt">سررسید</span></span>
            <span id="oyGrossLeg"><i class="lg-line dash"></i>بدون کارمزد</span>
            <span id="oyRefLeg"><i class="lg-line ref"></i><span id="oyLegRefTxt">قیمت فعلی پایه</span></span>
            <span id="oyTargetLeg" class="hidden"><i class="lg-line tgt"></i>تارگت</span>
            <span id="oyLegMetaTxt">چپ: ریال · راست: درصد کل · هاور: کل و ماهانه</span>
          </div>
          <div class="stats" id="oyStats"></div>
          <div class="legs" id="oyLegsWrap">
            <table>
              <thead><tr><th>ساق</th><th id="oyLegsCol2">جهت / تعداد</th><th id="oyLegsCol3">قیمت زنده (فیکس)</th><th>صف خ/ف</th><th id="oyLegsCol5">ارسال</th></tr></thead>
              <tbody id="oyLegsBody"></tbody>
            </table>
          </div>
          <div class="note">
            <span id="oyHint">درگ روی نمودار: جابه‌جایی · چرخ ماوس/درگ محورها: زوم · گوشه پایین: تغییر اندازه</span>
            <span id="oyClock"></span>
          </div>
        </div>
        <div class="res-b" id="oyResB" title="تغییر ارتفاع پنجره"></div>
        <div class="res-l" id="oyResL" title="تغییر عرض پنجره"></div>
        <div class="res-r" id="oyResR" title="تغییر عرض پنجره"></div>
        <div class="res-bl" id="oyResBL" title="تغییر ابعاد پنجره"></div>
        <div class="res-br" id="oyResBR" title="تغییر ابعاد پنجره"></div>
      </div>
    `;

    const $s = (elId) => shadow.getElementById(elId);
    const hud = {
      id, host, shadow, $s,
      rawMeta: null,
      st: null,
      geom: null,
      lastSt: null,
      history: [],
      yView: null,
      drag: null,
      paused: !!(opts && opts.paused),
      minimized,
      wide,
      customWidth,
      customHeight,
      errStreak: 0,
      stockInstId: null,
      legInstIds: new Map(),
      lastClock: '',
      badgeLockUntil: 0
    };

    // Bring to front on interaction
    $s('oyCard').addEventListener('pointerdown', () => hudBringToFront(hud));

    // Drag panel by header
    let winDrag = null;
    $s('oyHdr').addEventListener('pointerdown', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('button')) return;
      const rect = host.getBoundingClientRect();
      winDrag = { x0: ev.clientX, y0: ev.clientY, left: rect.left, top: rect.top };
      try { $s('oyHdr').setPointerCapture(ev.pointerId); } catch (e) {}
    });
    $s('oyHdr').addEventListener('pointermove', (ev) => {
      if (!winDrag) return;
      const dx = ev.clientX - winDrag.x0, dy = ev.clientY - winDrag.y0;
      const maxL = Math.max(8, window.innerWidth - 220), maxT = Math.max(8, window.innerHeight - 50);
      const nl = Math.max(8, Math.min(maxL, winDrag.left + dx));
      const nt = Math.max(8, Math.min(maxT, winDrag.top + dy));
      host.style.left = nl + 'px'; host.style.top = nt + 'px';
    });
    const endWinDrag = (ev) => {
      if (!winDrag) return;
      winDrag = null;
      try { $s('oyHdr').releasePointerCapture(ev.pointerId); } catch (e) {}
      hudSaveAll();
    };
    $s('oyHdr').addEventListener('pointerup', endWinDrag);
    $s('oyHdr').addEventListener('pointercancel', endWinDrag);

    // Controls
    $s('oyPause').addEventListener('click', () => {
      hud.paused = !hud.paused;
      $s('oyPause').textContent = hud.paused ? '▶' : '⏸';
      hudSetBadge(hud, hud.paused ? 'warn' : 'live', hud.paused ? 'متوقف' : (hud.lastClock || 'زنده'));
      hudSaveAll();
      if (!hud.paused) hudTickAll();
    });
    $s('oyWide').addEventListener('click', () => {
      hud.wide = !hud.wide;
      hud.customWidth = 0;
      host.style.width = (hud.wide ? 700 : 530) + 'px';
      $s('oyWide').textContent = hud.wide ? '⤡' : '⤢';
      hudRender(hud);
      hudSaveAll();
    });
    $s('oyMin').addEventListener('click', () => {
      hud.minimized = !hud.minimized;
      $s('oyBody').classList.toggle('hidden', hud.minimized);
      $s('oyCard').classList.toggle('is-min', hud.minimized);
      if (hud.minimized) {
        host.style.height = '';
        $s('oyCard').classList.remove('has-h');
      } else if (hud.customHeight > 0) {
        host.style.height = hud.customHeight + 'px';
        $s('oyCard').classList.add('has-h');
      }
      $s('oyMin').textContent = hud.minimized ? '▢' : '—';
      hudSaveAll();
      if (!hud.minimized) { hudRender(hud); hudTickAll(); }
    });
    $s('oyClose').addEventListener('click', () => {
      const idx = HUDS.indexOf(hud);
      if (idx >= 0) HUDS.splice(idx, 1);
      host.remove();
      if (!HUDS.length && OY.st.hudPollTimer) { clearInterval(OY.st.hudPollTimer); OY.st.hudPollTimer = null; }
      hudSaveAll();
    });
    $s('oyPxMode').addEventListener('change', (e) => {
      if (!hud.st) return;
      hud.st.priceMode = e.target.value === 'last' ? 'last' : 'queue';
      hudApplyLiveQuotes(hud);
      hudRender(hud);
      hudSaveAll();
    });
    $s('oyFeeEntry').addEventListener('change', (e) => {
      if (!hud.st) return;
      hud.st.feeEntry = !!e.target.checked;
      hudRender(hud);
      hudSaveAll();
    });
    $s('oyFeeEx').addEventListener('change', (e) => {
      if (!hud.st) return;
      hud.st.feeEx = !!e.target.checked;
      hudRender(hud);
      hudSaveAll();
    });
    const tgtInp = $s('oyTargetInp'), tgtClr = $s('oyTargetClr');
    if (tgtInp) {
      hudBindNumericGuard(tgtInp, false);
      tgtInp.addEventListener('input', () => {
        hudApplyLiveThousands(tgtInp);
        if (!hud.st) return;
        const raw = tgtInp.value.trim();
        const v = hudParseNum(raw);
        if (!raw) hud.st.target = 0;
        else if (Number.isFinite(v) && v > 0) hud.st.target = Math.round(v);
        else return;
        hud.yView = null;
        hudSaveAll();
        hudRender(hud);
      });
      tgtInp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); tgtInp.blur(); }
        else if (ev.key === 'Escape') {
          ev.preventDefault();
          if (hud.st) { hud.st.target = 0; hud.yView = null; }
          tgtInp.value = '';
          tgtInp.blur();
          hudSaveAll();
          hudRender(hud);
        }
      });
      tgtInp.addEventListener('blur', () => {
        if (!hud.st) return;
        const v = hudParseNum(tgtInp.value);
        if (Number.isFinite(v) && v > 0) {
          hud.st.target = Math.round(v);
          tgtInp.value = hudFmtInt(hud.st.target);
        } else {
          hud.st.target = 0;
          tgtInp.value = '';
        }
        hud.yView = null;
        hudSaveAll();
        hudRender(hud);
      });
    }
    if (tgtClr) {
      tgtClr.addEventListener('click', () => {
        if (!hud.st) return;
        hud.st.target = 0;
        hud.yView = null;
        if (tgtInp) tgtInp.value = '';
        hudSaveAll();
        hudRender(hud);
      });
    }
    $s('oyReset').addEventListener('click', () => {
      if (!hud.st || !hud.st.legs.length) return;
      hud.st.pAuto = true;
      hud.yView = null;
      hudRender(hud);
    });
    $s('oyStarterRead').addEventListener('click', async () => {
      const btn = $s('oyStarterRead'), msgEl = $s('oyStarterMsg');
      msgEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'در حال خواندن…';
      try {
        const scraped = await scrapeStrategyFormMeta();
        if (scraped && scraped.legs && scraped.legs.length) {
          await hudReloadMetaInPlace(hud, scraped);
        } else {
          msgEl.textContent = isStrategy()
            ? 'در فرم برآورد استراتژی کارگزاری ساقی پیدا نشد؛ ابتدا ساق‌ها را در فرم انتخاب کنید یا از کادر بالا یک نماد وارد نمایید.'
            : 'در این صفحه فرم برآورد استراتژی باز نیست؛ می‌توانید نام نماد را در کادر بالا وارد کنید یا به صفحه برآورد بروید.';
          msgEl.classList.remove('hidden');
        }
      } catch (e) {
        msgEl.textContent = 'خطا در خواندن فرم برآورد کارگزاری.';
        msgEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '📥 خواندن از فرم برآورد کارگزاری';
      }
    });
    $s('oyAddLegBtn').addEventListener('click', async () => {
      const symInp = $s('oyAddSym'), sideSel = $s('oyAddSide'), qtyInp = $s('oyAddQty'), msgEl = $s('oyStarterMsg'), btn = $s('oyAddLegBtn');
      const sym = (symInp.value || '').trim();
      msgEl.classList.add('hidden');
      if (!sym) {
        msgEl.textContent = 'نام نماد را وارد کنید (مثلاً ضخود903 یا خودرو).';
        msgEl.classList.remove('hidden');
        symInp.focus();
        return;
      }
      const side = Number(sideSel.value) === -1 ? -1 : 1;
      const qty = Math.max(1, Math.round(Number(qtyInp.value) || 1));
      btn.disabled = true;
      btn.textContent = 'در حال جستجو…';
      try {
        const idbMap = await lookupIdbContracts([sym]);
        const resolved = await resolveSingleLegMeta(sym, side, qty, idbMap);
        if (!resolved) {
          msgEl.textContent = 'نماد «' + sym + '» در بازار اختیار یا سهم پیدا نشد.';
          msgEl.classList.remove('hidden');
          return;
        }
        await hudReloadMetaInPlace(hud, {
          title: (resolved.leg.side === 1 ? 'خرید ' : 'فروش ') + resolved.leg.symbol,
          stockName: resolved.stockName || '',
          size: resolved.size || 1000,
          ref: 0,
          feeEntry: hud.st ? !!hud.st.feeEntry : true,
          feeEx: hud.st ? !!hud.st.feeEx : true,
          exMode: 'all',
          legs: [resolved.leg]
        });
      } catch (e) {
        msgEl.textContent = 'خطا در شناسایی نماد.';
        msgEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '+ نمایش در پنجره';
      }
    });
    $s('oyAddSym').addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); $s('oyAddLegBtn').click(); }
    });
    let fillArmTimer = null;
    $s('oyFillForm').addEventListener('click', async () => {
      if (!hud.st || !hud.st.legs || !hud.st.legs.length) return;
      if (OY.st.busy) {
        hud.badgeLockUntil = Date.now() + 2500;
        hudSetBadge(hud, 'err', 'کارگزاری مشغول است');
        return;
      }
      const btn = $s('oyFillForm');
      if (btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        btn.textContent = '⚠ جایگزینی فرم؟ (کلیک دوباره)';
        clearTimeout(fillArmTimer);
        fillArmTimer = setTimeout(() => {
          delete btn.dataset.armed;
          if (!btn.disabled) btn.textContent = '📋 پر کردن فرم';
        }, 4000);
        return;
      }
      clearTimeout(fillArmTimer);
      delete btn.dataset.armed;
      btn.disabled = true;
      btn.textContent = 'در حال پر کردن…';
      hud.badgeLockUntil = Date.now() + 15000;
      hudSetBadge(hud, 'warn', 'در حال پر کردن فرم…');
      try {
        const res = await fill({
          title: hud.st.title,
          legs: hud.st.legs.map((l) => ({
            symbol: l.symbol,
            side: l.side === 1 ? 'long' : 'short',
            quantity: l.qty
          })),
          _fromHud: true
        });
        hud.badgeLockUntil = Date.now() + 3000;
        brkAuditAdd('FILL_STRATEGY', 'title=' + (hud.st.title || '') + ' legs=' + hud.st.legs.length + (res && res.ok ? ' ok' : ' err=' + ((res && res.error) || '?')), !!(res && res.ok));
        if (res && res.ok) hudSetBadge(hud, 'live', 'فرم پر شد ✓');
        else hudSetBadge(hud, 'err', (res && res.message) ? res.message.slice(0, 32) : 'خطا در پر کردن فرم');
      } catch (e) {
        brkAuditAdd('FILL_STRATEGY', 'title=' + (hud.st.title || '') + ' exception', false);
        hud.badgeLockUntil = Date.now() + 3000;
        hudSetBadge(hud, 'err', 'خطا در پر کردن فرم');
      } finally {
        btn.disabled = false;
        btn.textContent = '📋 پر کردن فرم';
      }
    });

    $s('oySendApp').addEventListener('click', () => {
      if (!hud.st || !hud.st.legs || !hud.st.legs.length) return;
      const btn = $s('oySendApp');
      btn.disabled = true;
      btn.textContent = 'در حال ارسال…';
      const payload = {
        title: hud.st.title,
        stockName: hud.st.stockName,
        spotRef: Number.isFinite(hud.st.spotRef) && hud.st.spotRef > 0 ? Math.round(hud.st.spotRef) : (Number.isFinite(hud.st.sentRef) ? Math.round(hud.st.sentRef) : 0),
        size: hud.st.size,
        feeEntry: !!hud.st.feeEntry,
        feeEx: !!hud.st.feeEx,
        exMode: hud.st.exMode === 'itm' ? 'itm' : 'all',
        legs: hud.st.legs.map((l) => ({
          symbol: l.symbol,
          type: l.type,
          side: l.side,
          K: l.type === 'S' ? null : l.K,
          prem: hud.st.mode === 'offset'
            ? Math.round(l.sentPrem > 0 ? l.sentPrem : (l.livePrem || 0))
            : (Number.isFinite(l.livePrem) && l.livePrem > 0 ? Math.round(l.livePrem) : Math.round(l.sentPrem || 0)),
          qty: l.qty,
          days: l.type === 'S' ? null : l.days
        }))
      };
      try {
        chrome.runtime.sendMessage({ type: 'BROKER_LOAD_STRATEGY', payload }, (res) => {
          btn.disabled = false;
          btn.textContent = '📈 ارسال به برنامه';
          hud.badgeLockUntil = Date.now() + 3200;
          if (chrome.runtime.lastError || !res || !res.ok) {
            const msg = res && res.error === 'NO_APP_TAB' ? 'تب برنامه باز نیست' : 'خطا در ارسال به برنامه';
            hudSetBadge(hud, 'err', msg);
          } else {
            hudSetBadge(hud, 'live', 'در برنامه پر شد ✓');
          }
        });
      } catch (e) {
        btn.disabled = false;
        btn.textContent = '📈 ارسال به برنامه';
        hud.badgeLockUntil = Date.now() + 3200;
        hudSetBadge(hud, 'err', 'خطا در ارسال به برنامه');
      }
    });

    const showOrdNote = (kind, txt) => {
      const box = $s('oyOrdNote'), sp = $s('oyOrdNoteTxt');
      if (!box || !sp) return;
      box.className = 'ord-note' + (kind === 'ok' ? ' ok' : (kind === 'err' ? ' err' : ''));
      box.dataset.orderNote = '1';
      sp.textContent = txt;
    };
    $s('oyOrdNoteClose').addEventListener('click', () => { const b = $s('oyOrdNote'); b.classList.add('hidden'); delete b.dataset.orderNote; });

    $s('oyOpenOrders').addEventListener('click', async () => {
      if (!hud.st || !hud.st.legs || !hud.st.legs.length) return;
      if (OY.st.busy) {
        hud.badgeLockUntil = Date.now() + 2500;
        hudSetBadge(hud, 'err', 'کارگزاری مشغول است');
        return;
      }
      const btn = $s('oyOpenOrders');
      btn.disabled = true;
      btn.textContent = 'در حال باز کردن…';
      $s('oyOrdNote').classList.add('hidden'); delete $s('oyOrdNote').dataset.orderNote;
      hud.badgeLockUntil = Date.now() + 20000;
      hudSetBadge(hud, 'warn', 'در حال باز کردن سفارش‌ها…');
      const useLast = hud.st.priceMode === 'last';
      const isOff = hud.st.mode === 'offset';
      const preWarns = [];
      const nowTs = Date.now();
      const staleLimitMs = 120000;
      const legsReq = hud.st.legs.map((l) => {
        const qty = Math.max(1, Math.round(Number(l.qty) || 1));
        const live = Number.isFinite(l.livePrem) && l.livePrem > 0 ? Math.round(l.livePrem) : 0;
        const sent = Number(l.sentPrem) > 0 ? Math.round(Number(l.sentPrem)) : 0;
        const lastPx = Number(l.last) > 0 ? Math.round(Number(l.last)) : 0;
        const manual = l.locked && Number.isFinite(l.manualPrem) && l.manualPrem > 0 ? Math.round(l.manualPrem) : 0;
        const noBookZero = !!(isOff && l.noBookZero && !manual && !useLast);
        const chosenPx = manual || (noBookZero ? 0 : (useLast ? (lastPx || live || sent) : (live || sent)));
        const ordSide = isOff ? (l.side === 1 ? 'sell' : 'buy') : (l.side === 1 ? 'buy' : 'sell');
        const availQty = ordSide === 'sell' ? Number(l.bidQty || 0) : Number(l.askQty || 0);
        if (l.quoteAt > 0 && (nowTs - l.quoteAt) > staleLimitMs) {
          preWarns.push('قیمت «' + l.symbol + '» قدیمی است (' + Math.round((nowTs - l.quoteAt) / 1000) + ' ثانیه قبل).');
        }
        if (availQty > 0 && qty > availQty && !noBookZero) {
          preWarns.push('حجم صف «' + l.symbol + '» (' + fa(availQty) + ') کمتر از تعداد درخواستی (' + fa(qty) + ') است.');
        }
        return {
          symbol: l.symbol,
          assetType: l.type === 'S' ? 'S' : 'O',
          orderSide: ordSide,
          quantity: qty,
          bookQty: availQty > 0 ? availQty : null,
          price: chosenPx,
          noBookZero,
          priceLocked: (manual > 0 || useLast) && chosenPx > 0,
          preferExactTrigger: true
        };
      });
      try {
        const res = await openFloatingOrdersFromHud(legsReq);
        hud.badgeLockUntil = Date.now() + 4500;
        brkAuditAdd('OPEN_ORDERS', 'title=' + (hud.st.title || '') + ' legs=' + legsReq.length + (res && res.ok ? ' opened=' + res.opened : ' err=' + ((res && res.error) || '?')) + (preWarns.length ? ' warns=' + preWarns.length : ''), !!(res && res.ok));
        if (res && res.ok) {
          const miss = Array.isArray(res.missing) ? res.missing : [];
          const warn = preWarns.concat(Array.isArray(res.warnings) ? res.warnings : []);
          if (!miss.length && !warn.length) {
            hudSetBadge(hud, 'live', 'پنجره‌های سفارش باز شد ✓');
            showOrdNote('ok', 'پنجره شناور جدید برای ' + fa(res.opened) + ' نماد با جهت، تعداد و قیمت آماده شد. پس از بررسی، دکمه ثبت خرید/فروش را خودتان بزنید.');
          } else {
            hudSetBadge(hud, (miss.length || preWarns.length) ? 'warn' : 'live', fa(res.opened) + ' از ' + fa(res.total) + ' نماد باز شد');
            const parts = [];
            if (miss.length) parts.push('نمادهای بازنشده: «' + miss.join('، ') + '» (در جدول‌های صفحه یا فرم برآورد پیدا نشدند؛ ابتدا «📋 پر کردن فرم» را بزنید یا تب دیده‌بان/زنجیره قراردادها را باز کرده و دوباره این دکمه را بزنید).');
            if (warn.length) parts.push('⚠ ' + warn.join('؛ '));
            showOrdNote((miss.length || preWarns.length) ? 'warn' : 'ok', parts.join(' '));
          }
        } else {
          const miss = res && Array.isArray(res.missing) ? res.missing : [];
          hudSetBadge(hud, 'err', (res && res.error === 'LOGIN_REQUIRED') ? 'ابتدا وارد شوید' : 'نماد در صفحه پیدا نشد');
          showOrdNote('err', (res && res.message ? res.message : 'پنجره سفارش باز نشد') + (miss.length ? ' («' + miss.join('، ') + '»). ابتدا «📋 پر کردن فرم» را بزنید یا تب دیده‌بان/زنجیره قراردادها را باز بگذارید و دوباره این دکمه را بزنید.' : '') + (preWarns.length ? ' | ⚠ ' + preWarns.join('؛ ') : ''));
        }
      } catch (e) {
        brkAuditAdd('OPEN_ORDERS', 'title=' + (hud.st.title || '') + ' exception', false);
        hud.badgeLockUntil = Date.now() + 3500;
        hudSetBadge(hud, 'err', 'خطا در باز کردن سفارش‌ها');
        showOrdNote('err', 'خطا در باز کردن پنجره‌های سفارش کارگزاری.');
      } finally {
        btn.disabled = false;
        btn.textContent = '🛒 پنجره‌های سفارش';
      }
    });

    // Resize window via edges & bottom corners
    let resDrag = null;
    let resRaf = 0;
    const bindResizeHandle = (el, dirX, dirY) => {
      if (!el) return;
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button > 0 || hud.minimized) return;
        ev.preventDefault();
        ev.stopPropagation();
        hudBringToFront(hud);
        const rect = host.getBoundingClientRect();
        resDrag = {
          el, dirX, dirY,
          x0: ev.clientX, y0: ev.clientY,
          left: rect.left, top: rect.top,
          width: rect.width, height: rect.height
        };
        try { el.setPointerCapture(ev.pointerId); } catch (e) {}
      });
      el.addEventListener('pointermove', (ev) => {
        if (!resDrag || resDrag.el !== el) return;
        const dx = ev.clientX - resDrag.x0;
        const dy = ev.clientY - resDrag.y0;
        const maxVW = Math.max(380, window.innerWidth - 16);
        const maxVH = Math.max(300, window.innerHeight - 16);
        if (resDrag.dirX === 1) {
          const nw = Math.max(380, Math.min(maxVW - Math.max(0, resDrag.left - 8), resDrag.width + dx));
          hud.customWidth = Math.round(nw);
          host.style.width = hud.customWidth + 'px';
          hud.wide = hud.customWidth >= 615;
          $s('oyWide').textContent = hud.wide ? '⤡' : '⤢';
        } else if (resDrag.dirX === -1) {
          const rightEdge = resDrag.left + resDrag.width;
          const minL = 8;
          const maxW = Math.min(maxVW, rightEdge - minL);
          const nw = Math.max(380, Math.min(maxW, resDrag.width - dx));
          const nl = Math.max(minL, rightEdge - nw);
          hud.customWidth = Math.round(nw);
          host.style.left = Math.round(nl) + 'px';
          host.style.width = hud.customWidth + 'px';
          hud.wide = hud.customWidth >= 615;
          $s('oyWide').textContent = hud.wide ? '⤡' : '⤢';
        }
        if (resDrag.dirY === 1) {
          const maxH = Math.min(maxVH, window.innerHeight - resDrag.top - 8);
          const nh = Math.max(300, Math.min(Math.max(300, maxH), resDrag.height + dy));
          hud.customHeight = Math.round(nh);
          host.style.height = hud.customHeight + 'px';
          $s('oyCard').classList.add('has-h');
        }
        if (!resRaf) {
          resRaf = requestAnimationFrame(() => {
            resRaf = 0;
            hudRender(hud);
          });
        }
      });
      const endRes = (ev) => {
        if (!resDrag || resDrag.el !== el) return;
        resDrag = null;
        try { el.releasePointerCapture(ev.pointerId); } catch (e) {}
        if (resRaf) { cancelAnimationFrame(resRaf); resRaf = 0; }
        hudRender(hud);
        hudSaveAll();
      };
      el.addEventListener('pointerup', endRes);
      el.addEventListener('pointercancel', endRes);
    };
    bindResizeHandle($s('oyResB'), 0, 1);
    bindResizeHandle($s('oyResL'), -1, 0);
    bindResizeHandle($s('oyResR'), 1, 0);
    bindResizeHandle($s('oyResBL'), -1, 1);
    bindResizeHandle($s('oyResBR'), 1, 1);

    hudBindChartEvents(hud);
    HUDS.push(hud);
    return hud;
  }

  function hudSetBadge(hud, kind, text, force) {
    if (!hud || !hud.shadow) return;
    if (!force && hud.badgeLockUntil && Date.now() < hud.badgeLockUntil && kind === 'live') return;
    const b = hud.$s('oyBadge');
    b.className = 'badge' + (kind === 'live' ? ' live' : (kind === 'err' ? ' err' : ''));
    hud.$s('oyStatusTxt').textContent = text;
  }

  function hudZoneOf(hud, ev) {
    const g = hud.geom; if (!g) return '';
    const rect = hud.$s('oySvg').getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return '';
    const x = (ev.clientX - rect.left) * g.W / rect.width;
    const y = (ev.clientY - rect.top) * g.Ht / rect.height;
    const m = g.m;
    const inX = x >= m.l && x <= m.l + g.pw;
    const inY = y >= m.t && y <= m.t + g.ph;
    if (inX && inY) return 'plot';
    if (inY && (x < m.l || x > m.l + g.pw)) return 'yaxis';
    if (y > m.t + g.ph && x >= m.l - 4 && x <= m.l + g.pw + 4) return 'xaxis';
    return '';
  }

  function hudHideTip(hud) {
    const tip = hud.$s('oyTip');
    if (tip) tip.classList.add('hidden');
    const c = hud.shadow.getElementById('oyCross'), d = hud.shadow.getElementById('oyDotMain');
    if (c) c.setAttribute('visibility', 'hidden');
    if (d) d.setAttribute('visibility', 'hidden');
    if (hud.geom && hud.geom.snaps) {
      hud.geom.snaps.forEach((pt) => { pt.el.setAttribute('r', pt.baseR); pt.el.classList.remove('snap-on'); });
    }
  }

  function hudPcTip(st, S) {
    const rf = st.spotRef;
    if (!(Number.isFinite(rf) && rf > 0)) return '';
    const pc = (S - rf) / rf * 100;
    if (Math.abs(pc) < 0.05) return ' <bdi dir="ltr">(۰٪)</bdi>';
    const clr = pc > 0 ? '#34d399' : '#f87171';
    return ' <bdi dir="ltr" style="color:' + clr + '">(' + (pc > 0 ? '+' : '−') + fa(Math.abs(pc), 1) + '٪)</bdi>';
  }

  function hudFmtTime(ts) {
    try {
      const d = new Date(ts);
      const pad = (n) => String(n).padStart(2, '0');
      return fa(Number(pad(d.getHours()))) + ':' + String(d.getMinutes()).padStart(2, '0').replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[c]) + ':' + String(d.getSeconds()).padStart(2, '0').replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[c]);
    } catch (e) { return ''; }
  }

  function hudOnMove(hud, ev) {
    const g = hud.geom, st = hud.st, lastSt = hud.lastSt;
    if (!g || !st) return;
    const svg = hud.$s('oySvg'), rect = svg.getBoundingClientRect();
    const scaleX = g.W / rect.width, scaleY = g.Ht / rect.height;
    const px = (ev.clientX - rect.left) * scaleX, py = (ev.clientY - rect.top) * scaleY;

    if (g.mode === 'offset') {
      const pts = g.pts || [];
      if (!pts.length) return;
      let bestIdx = 0, bestDx = Infinity;
      pts.forEach((p, idx) => {
        const d = Math.abs(px - p.x);
        if (d < bestDx) { bestDx = d; bestIdx = idx; }
      });
      const pt = pts[bestIdx];
      svg.style.cursor = 'crosshair';
      const c = hud.shadow.getElementById('oyCross'), d = hud.shadow.getElementById('oyDotMain');
      if (c) { c.setAttribute('x1', pt.x); c.setAttribute('x2', pt.x); c.setAttribute('visibility', 'visible'); }
      if (d) { d.setAttribute('cx', pt.x); d.setAttribute('cy', pt.y); d.setAttribute('visibility', 'visible'); }

      const tip = hud.$s('oyTip');
      const showFee = st.feeEntry || st.feeEx;
      const clrV = pt.pnl > 0 ? '#34d399' : (pt.pnl < 0 ? '#f87171' : '#e2e8f0');
      let html = '';
      html += '<div class="r"><span>زمان</span><b>' + hudFmtTime(pt.t) + '</b></div>';
      html += '<div class="r"><span>سود/زیان خالص آفست</span><b style="color:' + clrV + '">' + money(pt.pnl) + '</b></div>';
      if (lastSt && Number.isFinite(lastSt.base)) {
        html += '<div class="r"><span>درصد مبنا</span><b>' + pctStr(pt.pnl / lastSt.base * 100, 2) + '</b></div>';
      }
      if (showFee) {
        html += '<div class="r"><span>بدون کارمزد</span><b>' + money(pt.gross) + '</b></div>';
        html += '<div class="r"><span>کل کارمزدها</span><b>' + money(-pt.fees) + '</b></div>';
      }
      tip.innerHTML = html;
      tip.classList.remove('hidden');
      const box = hud.$s('oyChartBox').getBoundingClientRect();
      const tw = tip.offsetWidth || 190, th = tip.offsetHeight || 85;
      let left = (ev.clientX - box.left) + 12;
      if (left + tw > box.width - 4) left = (ev.clientX - box.left) - tw - 12;
      let top = (ev.clientY - box.top) - Math.round(th * 0.65);
      top = Math.max(4, Math.min(Math.max(4, box.height - th - 4), top));
      tip.style.left = Math.max(4, left) + 'px';
      tip.style.top = top + 'px';
      return;
    }

    let S = g.lo + (px - g.m.l) / g.pw * (g.hi - g.lo);
    S = Math.max(g.lo, Math.min(g.hi, S));

    if (g.snaps) g.snaps.forEach((pt) => { pt.el.setAttribute('r', pt.baseR); pt.el.classList.remove('snap-on'); });
    let snapped = null, bestScore = Infinity;
    if (g.snaps && g.snaps.length) {
      g.snaps.forEach((pt) => {
        const dx = Math.abs(px - pt.cx), dy = Math.abs(py - pt.cy), d2 = Math.hypot(dx, dy);
        if (d2 <= 10 || dx <= 3.5) {
          const sc = d2 <= 10 ? d2 : 10 + dx;
          if (sc < bestScore) { bestScore = sc; snapped = pt; }
        }
      });
    }
    let snapText = '', snapBlue = false;
    if (snapped) {
      S = snapped.S;
      g.snaps.forEach((pt) => {
        if (Math.abs(pt.cx - snapped.cx) < 1.5 || Math.abs(pt.S - snapped.S) <= (g.hi - g.lo) * 1e-4) {
          pt.el.setAttribute('r', pt.hoverR);
          pt.el.classList.add('snap-on');
          if (pt.kind === 'now') snapBlue = true;
        }
      });
      snapText = snapped.label;
    }
    svg.style.cursor = snapped ? 'pointer' : 'grab';

    const v = hudPnl(st, S, st.feeEntry, st.feeEx);
    const v0 = hudPnl(st, S, false, false);
    const x = g.X(S);
    const c = hud.shadow.getElementById('oyCross'), d = hud.shadow.getElementById('oyDotMain');
    if (c) { c.setAttribute('x1', x); c.setAttribute('x2', x); c.setAttribute('visibility', 'visible'); }
    if (d) {
      if (snapped) d.setAttribute('visibility', 'hidden');
      else { d.setAttribute('cx', x); d.setAttribute('cy', g.Y(v)); d.setAttribute('visibility', 'visible'); }
    }

    const tip = hud.$s('oyTip');
    const showFee = st.feeEntry || st.feeEx;
    const clrV = v > 0 ? '#34d399' : (v < 0 ? '#f87171' : '#e2e8f0');
    let html = '';
    if (snapText) html += '<div class="snap-tag' + (snapBlue ? ' red' : '') + '">● ' + escHtml(snapText) + '</div>';
    html += '<div class="r"><span>قیمت پایه</span><b>' + fa(Math.round(S)) + hudPcTip(st, S) + '</b></div>';
    html += '<div class="r"><span>سود و زیان سررسید</span><b style="color:' + clrV + '">' + money(v) + '</b></div>';
    if (lastSt && Number.isFinite(lastSt.base)) {
      const pTot = v / lastSt.base * 100;
      html += '<div class="r"><span>درصد سود/زیان</span><b>' + pctStr(pTot, 2) + '</b></div>';
      if (Number.isFinite(lastSt.days) && lastSt.days > 0) {
        html += '<div class="r"><span>درصد ماهانه</span><b>' + pctStr(pTot / lastSt.days * 30, 2) + '</b></div>';
      }
    }
    if (showFee) {
      html += '<div class="r"><span>بدون کارمزد</span><b>' + money(v0) + '</b></div>';
      html += '<div class="r"><span>کارمزدها</span><b>' + money(v - v0) + '</b></div>';
    }
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const box = hud.$s('oyChartBox').getBoundingClientRect();
    const tw = tip.offsetWidth || 190, th = tip.offsetHeight || 95;
    let left = (ev.clientX - box.left) + 12;
    if (left + tw > box.width - 4) left = (ev.clientX - box.left) - tw - 12;
    let top = (ev.clientY - box.top) - Math.round(th * 0.65);
    top = Math.max(4, Math.min(Math.max(4, box.height - th - 4), top));
    tip.style.left = Math.max(4, left) + 'px';
    tip.style.top = top + 'px';
  }

  function hudSetX(st, a, b) {
    let w = Math.min(1100, Math.max(2, b - a));
    if (a < -100) a = -100;
    if (a + w > 1000) a = 1000 - w;
    if (a < -100) { a = -100; w = 1100; }
    st.pLo = Math.round(a * 10) / 10;
    st.pHi = Math.round((a + w) * 10) / 10;
    st.pAuto = false;
  }

  function hudBindChartEvents(hud) {
    const svg = hud.$s('oySvg');
    svg.addEventListener('mousedown', (ev) => ev.preventDefault());
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0 || !hud.geom || !hud.st) return;
      const z = hudZoneOf(hud, ev); if (!z) return;
      if (z === 'plot') hudOnMove(hud, ev);
      if (hud.st.mode === 'offset' && z === 'xaxis') return;
      const v = hud.yView ? hud.yView.slice() : [hud.geom.yMin, hud.geom.yMax];
      hud.drag = { z, x0: ev.clientX, y0: ev.clientY, lo: hud.st.pLo, hi: hud.st.pHi, v, W: hud.geom.W, Ht: hud.geom.Ht, pw: hud.geom.pw, ph: hud.geom.ph, moved: false };
      try { svg.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!hud.geom || !hud.st) return;
      const isOff = hud.st.mode === 'offset';
      if (!hud.drag) {
        const z = hudZoneOf(hud, ev);
        svg.style.cursor = isOff
          ? (z === 'plot' ? 'crosshair' : z === 'yaxis' ? 'ns-resize' : '')
          : (z === 'plot' ? 'grab' : z === 'yaxis' ? 'ns-resize' : z === 'xaxis' ? 'ew-resize' : '');
        if (z === 'plot') hudOnMove(hud, ev); else hudHideTip(hud);
        return;
      }
      const rect = svg.getBoundingClientRect(), sx = hud.drag.W / rect.width, sy = hud.drag.Ht / rect.height;
      const dx = (ev.clientX - hud.drag.x0) * sx, dy = (ev.clientY - hud.drag.y0) * sy;
      if (!hud.drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      hud.drag.moved = true;
      hudHideTip(hud);
      const span = hud.drag.hi - hud.drag.lo, vs = hud.drag.v[1] - hud.drag.v[0];
      if (hud.drag.z === 'plot') {
        svg.style.cursor = 'grabbing';
        if (!isOff) {
          const d = -dx / hud.drag.pw * span;
          hudSetX(hud.st, hud.drag.lo + d, hud.drag.hi + d);
        }
        const dv = dy / hud.drag.ph * vs;
        hud.yView = [hud.drag.v[0] + dv, hud.drag.v[1] + dv];
      } else if (hud.drag.z === 'yaxis') {
        const c = (hud.drag.v[0] + hud.drag.v[1]) / 2, h = Math.max(0.5, vs / 2 * Math.exp(dy / 180));
        hud.yView = [c - h, c + h];
      } else if (!isOff) {
        const mid = (hud.drag.lo + hud.drag.hi) / 2, w = span * Math.exp(-dx / 180);
        hudSetX(hud.st, mid - w / 2, mid + w / 2);
      }
      hudRender(hud);
    });
    const endDrag = (ev) => {
      if (!hud.drag) return;
      const moved = hud.drag.moved;
      hud.drag = null;
      try { svg.releasePointerCapture(ev.pointerId); } catch (e) {}
      svg.style.cursor = '';
      if (moved) hudRender(hud);
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('pointerleave', () => { if (!hud.drag) hudHideTip(hud); });
    svg.addEventListener('dblclick', () => {
      if (!hud.st) return;
      hud.st.pAuto = true;
      hud.yView = null;
      hudRender(hud);
    });
    svg.addEventListener('wheel', (ev) => {
      if (!hud.geom || !hud.st) return;
      const z = hudZoneOf(hud, ev);
      if (!z) return;
      if (hud.st.mode === 'offset' && z !== 'yaxis') return;
      ev.preventDefault();
      const k = ev.deltaY < 0 ? 0.85 : 1 / 0.85;
      if (z === 'yaxis') {
        const v = hud.yView ? hud.yView.slice() : [hud.geom.yMin, hud.geom.yMax];
        const c = (v[0] + v[1]) / 2, h = (v[1] - v[0]) / 2 * k;
        if (h >= 0.5) { hud.yView = [c - h, c + h]; hudRender(hud); }
        return;
      }
      const rect = svg.getBoundingClientRect(), px = (ev.clientX - rect.left) * hud.geom.W / rect.width;
      let fr = (px - hud.geom.m.l) / hud.geom.pw;
      if (fr < 0 || fr > 1) fr = 0.5;
      const p0 = hud.st.pLo + fr * (hud.st.pHi - hud.st.pLo);
      const a = p0 - (p0 - hud.st.pLo) * k, b = p0 + (hud.st.pHi - p0) * k;
      if (b - a >= 2) { hudSetX(hud.st, a, b); hudRender(hud); }
    }, { passive: false });
  }

  function hudRenderOffsetChart(hud, offObj) {
    const st = hud.st;
    const svg = hud.$s('oySvg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const box = hud.$s('oyChartBox');
    const cw = box.clientWidth || hud.customWidth || (hud.wide ? 680 : 510);
    const W = Math.max(340, Math.round(cw));
    const ch = box.clientHeight || 0;
    const Ht = (hud.customHeight > 0 && ch > 120)
      ? Math.max(150, Math.min(720, Math.round(ch)))
      : Math.max(170, Math.min(240, Math.round(W * 0.36)));
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Ht);

    const hist = (hud.history && hud.history.length)
      ? hud.history
      : [{ t: Date.now(), pnl: offObj.totalNet, gross: offObj.totalGross, fees: offObj.feesTotal }];
    const showFee = st.feeEntry || st.feeEx;
    hud.$s('oyGrossLeg').classList.toggle('hidden', !showFee);

    const tgt = Number.isFinite(Number(st.target)) && Number(st.target) > 0 ? Math.round(Number(st.target)) : 0;
    let yMin = 0, yMax = tgt > 0 ? tgt : 0;
    hist.forEach((p) => {
      yMin = Math.min(yMin, p.pnl, showFee ? p.gross : p.pnl);
      yMax = Math.max(yMax, p.pnl, showFee ? p.gross : p.pnl);
    });
    if (yMax === yMin) {
      const pad = Math.max(100000, Math.abs(yMax) * 0.2);
      yMax += pad; yMin -= pad;
    } else {
      const yp = (yMax - yMin) * 0.14;
      yMin -= yp; yMax += yp;
    }
    if (hud.yView) { yMin = hud.yView[0]; yMax = hud.yView[1]; }

    const m = { l: 58, r: Number.isFinite(offObj.base) ? 66 : 16, t: 13, b: 26 };
    const ph = Ht - m.t - m.b;
    const yTicks = hudNiceTicks(yMin, yMax, Math.max(4, Math.round(ph / 46)));
    let maxLen = 1;
    yTicks.forEach((t) => { maxLen = Math.max(maxLen, money(t).length); });
    m.l = Math.max(46, Math.round(14 + maxLen * 6.8));
    const pw = W - m.l - m.r;
    const Y = (v) => m.t + (yMax - v) / (yMax - yMin) * ph;
    const t0 = hist[0].t, t1 = hist[hist.length - 1].t;
    const spanT = Math.max(1, t1 - t0);
    const pts = hist.map((p, idx) => {
      const x = hist.length === 1
        ? (m.l + pw)
        : (t1 > t0 ? (m.l + (p.t - t0) / spanT * pw) : (m.l + idx / (hist.length - 1) * pw));
      return { t: p.t, pnl: p.pnl, gross: p.gross, fees: p.fees, x, y: Y(p.pnl), yg: Y(p.gross) };
    });
    hud.geom = { mode: 'offset', m, pw, ph, W, Ht, Y, yMin, yMax, pts, snaps: [] };

    const y0c = Math.min(Math.max(Y(0), m.t), m.t + ph);
    const pfx = 'oy' + hud.id + '_off_';
    const defs = hudSvgEl('defs', {}, svg);
    const cp = hudSvgEl('clipPath', { id: pfx + 'Pos' }, defs);
    hudSvgEl('rect', { x: m.l, y: m.t, width: pw, height: Math.max(0, y0c - m.t) }, cp);
    const cn = hudSvgEl('clipPath', { id: pfx + 'Neg' }, defs);
    hudSvgEl('rect', { x: m.l, y: y0c, width: pw, height: Math.max(0, m.t + ph - y0c) }, cn);
    const cb = hudSvgEl('clipPath', { id: pfx + 'Box' }, defs);
    hudSvgEl('rect', { x: m.l, y: m.t, width: pw, height: ph }, cb);

    yTicks.forEach((t) => {
      hudSvgEl('line', { x1: m.l, x2: m.l + pw, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : 'ax' }, svg);
      const tx = hudSvgEl('text', { x: m.l - 6, y: Y(t) + 3.5, 'text-anchor': 'end' }, svg);
      tx.textContent = money(t);
      if (Number.isFinite(offObj.base)) {
        const rt = hudSvgEl('text', { x: m.l + pw + 6, y: Y(t) + 3.5, 'text-anchor': 'start' }, svg);
        rt.textContent = pctStr(t / offObj.base * 100, 2);
      }
    });

    const xTicks = hist.length === 1
      ? [pts[0]]
      : (hist.length <= 4 ? pts : [pts[0], pts[Math.floor((pts.length - 1) / 2)], pts[pts.length - 1]]);
    xTicks.forEach((p, idx) => {
      hudSvgEl('line', { x1: p.x, x2: p.x, y1: m.t, y2: m.t + ph, class: 'ax' }, svg);
      const anchor = (hist.length > 1 && idx === xTicks.length - 1) ? 'end' : (hist.length > 1 && idx === 0 ? 'start' : 'middle');
      const tx = hudSvgEl('text', { x: p.x, y: Ht - 8, 'text-anchor': anchor }, svg);
      tx.textContent = hudFmtTime(p.t);
    });

    const drawPts = pts.length === 1 ? [{ x: m.l, y: pts[0].y, yg: pts[0].yg }, pts[0]] : pts;
    const line = drawPts.map((p, k) => (k ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
    const area = line + ' L' + drawPts[drawPts.length - 1].x.toFixed(1) + ' ' + Y(0).toFixed(1) + ' L' + drawPts[0].x.toFixed(1) + ' ' + Y(0).toFixed(1) + ' Z';
    hudSvgEl('path', { d: area, fill: 'rgba(16,185,129,.16)', 'clip-path': 'url(#' + pfx + 'Pos)' }, svg);
    hudSvgEl('path', { d: area, fill: 'rgba(239,68,68,.15)', 'clip-path': 'url(#' + pfx + 'Neg)' }, svg);

    if (tgt > 0) {
      const yt = Y(tgt);
      if (yt >= m.t && yt <= m.t + ph) {
        hudSvgEl('line', { x1: m.l, x2: m.l + pw, y1: yt, y2: yt, class: 'tgt' }, svg);
        const tl = hudSvgEl('text', { x: m.l + 5, y: yt > m.t + 14 ? yt - 4 : yt + 11, 'text-anchor': 'start', class: 'tgt-lbl' }, svg);
        tl.textContent = (offObj.totalNet >= tgt ? '✓ ' : '') + 'تارگت: ' + money(tgt);
      }
    }

    if (showFee) {
      const gLine = drawPts.map((p, k) => (k ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.yg.toFixed(1)).join(' ');
      hudSvgEl('path', { d: gLine, class: 'gross', 'clip-path': 'url(#' + pfx + 'Box)' }, svg);
    }

    hudSvgEl('path', { d: line, class: 'main', 'clip-path': 'url(#' + pfx + 'Box)' }, svg);
    const lastPt = pts[pts.length - 1];
    if (lastPt.y >= m.t && lastPt.y <= m.t + ph) {
      const netR = Math.round(offObj.totalNet);
      const dotCls = 'now' + (netR > 0 ? ' gain' : (netR < 0 ? ' loss' : ''));
      const dotFill = netR > 0 ? '#059669' : (netR < 0 ? '#dc2626' : '#2563eb');
      hudSvgEl('circle', { cx: lastPt.x, cy: lastPt.y, r: 5.5, class: dotCls, fill: dotFill }, svg);
    }

    hudSvgEl('line', { id: 'oyCross', x1: 0, x2: 0, y1: m.t, y2: m.t + ph, class: 'cross', visibility: 'hidden' }, svg);
    hudSvgEl('circle', { id: 'oyDotMain', r: 4.5, class: 'dot', visibility: 'hidden' }, svg);
  }

  function hudRenderLegsTable(hud, isOff, offObj) {
    const st = hud.st;
    const tbody = hud.$s('oyLegsBody');
    const col2 = hud.$s('oyLegsCol2'), col3 = hud.$s('oyLegsCol3'), col5 = hud.$s('oyLegsCol5');
    if (col2) col2.textContent = isOff ? 'موقعیت / تعداد' : 'جهت / تعداد';
    if (col3) col3.textContent = isOff ? 'قیمت آفست (فیکس)' : 'قیمت زنده (فیکس)';
    if (col5) col5.textContent = isOff ? 'ورود / سود آفست' : 'ارسال';

    const sig = (isOff ? 'O:' : 'P:') + st.legs.map((l) => l.symbol + '|' + l.side).join(',');
    if (tbody.dataset.sig !== sig) {
      tbody.textContent = '';
      tbody.dataset.sig = sig;
      st.legs.forEach((l, idx) => {
        const tr = document.createElement('tr');
        const tdSym = document.createElement('td'); tdSym.textContent = l.symbol;
        const tdSide = document.createElement('td');
        const qWrap = document.createElement('div'); qWrap.className = 'qty-edit';
        const spSide = document.createElement('span');
        spSide.className = l.side === 1 ? 's-buy' : 's-sell';
        spSide.textContent = (l.side === 1 ? 'خرید' : 'فروش') + ' ×';
        const qInp = document.createElement('input');
        qInp.type = 'text';
        qInp.inputMode = 'numeric';
        qInp.className = 'qty-inp';
        qInp.title = 'تعداد ساق را تغییر دهید (Enter ثبت · Esc بازگشت به مقدار اولیه)';
        qInp.value = hudFmtInt(Math.max(1, Math.round(Number(l.qty) || 1)));
        qWrap.appendChild(spSide);
        qWrap.appendChild(qInp);
        tdSide.appendChild(qWrap);

        hudBindNumericGuard(qInp, false);
        qInp.addEventListener('input', () => {
          hudApplyLiveThousands(qInp);
          const v = hudParseNum(qInp.value);
          if (Number.isFinite(v) && v >= 1) {
            l.qty = Math.round(v);
            qInp.classList.toggle('is-mod', Number.isFinite(l.origQty) && l.origQty > 0 && l.qty !== l.origQty);
            hudSaveAll();
            hudRender(hud);
          }
        });
        qInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            qInp.blur();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            l.qty = Math.max(1, Math.round(Number(l.origQty) || 1));
            qInp.value = hudFmtInt(l.qty);
            qInp.blur();
            hudRender(hud);
            hudSaveAll();
          }
        });
        qInp.addEventListener('blur', () => {
          const v = hudParseNum(qInp.value);
          l.qty = (Number.isFinite(v) && v >= 1) ? Math.round(v) : Math.max(1, Math.round(Number(l.origQty) || 1));
          qInp.value = hudFmtInt(l.qty);
          hudRender(hud);
          hudSaveAll();
        });

        const tdPx = document.createElement('td');
        const wrap = document.createElement('div'); wrap.className = 'px-edit';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.inputMode = 'numeric';
        inp.className = 'px-inp';
        inp.title = 'قیمت دلخواه ساق را وارد کنید تا فیکس شود (یا قفل را بزنید)';
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'pin-btn';
        pin.title = 'فیکس/آزاد کردن قیمت این ساق';
        const src = document.createElement('div');
        src.className = 'px-src';
        wrap.appendChild(inp);
        wrap.appendChild(pin);
        tdPx.appendChild(wrap);
        tdPx.appendChild(src);

        const tdQ = document.createElement('td');
        const tdSent = document.createElement('td');

        const canZero = isOff && l.type !== 'S' && l.side === 1;
        hudBindNumericGuard(inp, false);
        inp.addEventListener('input', () => {
          hudApplyLiveThousands(inp);
          const v = hudParseNum(inp.value);
          if (Number.isFinite(v) && (v > 0 || (canZero && v === 0))) {
            l.locked = true;
            l.manualPrem = v;
            l.livePrem = v;
            l.pxTag = 'فیکس';
            hudSaveAll();
            hudRender(hud);
          }
        });
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            inp.blur();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            l.locked = false;
            l.manualPrem = 0;
            hudApplyLiveQuotes(hud);
            inp.value = (l.noBookZero && l.livePrem === 0) ? '0' : hudFmtInt(Number.isFinite(l.livePrem) ? l.livePrem : (l.sentPrem || 0));
            inp.blur();
            hudRender(hud);
            hudSaveAll();
          }
        });
        inp.addEventListener('blur', () => {
          const v = hudParseNum(inp.value);
          if (Number.isFinite(v) && (v > 0 || (canZero && v === 0))) {
            l.locked = true;
            l.manualPrem = Math.round(v);
            l.livePrem = l.manualPrem;
            l.pxTag = 'فیکس';
            inp.value = hudFmtInt(l.manualPrem);
          } else {
            l.locked = false;
            l.manualPrem = 0;
            hudApplyLiveQuotes(hud);
            inp.value = (l.noBookZero && l.livePrem === 0) ? '0' : hudFmtInt(Number.isFinite(l.livePrem) ? l.livePrem : (l.sentPrem || 0));
          }
          hudRender(hud);
          hudSaveAll();
        });
        pin.addEventListener('click', () => {
          if (l.locked) {
            l.locked = false;
            l.manualPrem = 0;
            hudApplyLiveQuotes(hud);
            inp.value = (l.noBookZero && l.livePrem === 0) ? '0' : hudFmtInt(Number.isFinite(l.livePrem) ? l.livePrem : (l.sentPrem || 0));
          } else {
            const v = hudParseNum(inp.value);
            const baseV = (Number.isFinite(v) && (v > 0 || (canZero && v === 0)))
              ? v
              : ((l.noBookZero && l.livePrem === 0) ? 0 : (Number.isFinite(l.livePrem) && l.livePrem > 0 ? l.livePrem : l.sentPrem));
            if (Number.isFinite(baseV) && (baseV > 0 || (canZero && baseV === 0))) {
              l.locked = true;
              l.manualPrem = Math.round(baseV);
              l.livePrem = l.manualPrem;
              l.pxTag = 'فیکس';
              inp.value = hudFmtInt(l.manualPrem);
            }
          }
          hudRender(hud);
          hudSaveAll();
        });

        tr.appendChild(tdSym); tr.appendChild(tdSide); tr.appendChild(tdPx); tr.appendChild(tdQ); tr.appendChild(tdSent);
        tbody.appendChild(tr);
      });
    }

    const rows = tbody.children;
    const focused = hud.shadow.activeElement || document.activeElement;
    st.legs.forEach((l, idx) => {
      const tr = rows[idx];
      if (!tr) return;
      tr.classList.toggle('is-locked', !!l.locked);
      const tdSide = tr.children[1], tdPx = tr.children[2], tdQ = tr.children[3], tdSent = tr.children[4];
      const qInp = tdSide.querySelector('.qty-inp');
      if (qInp) {
        const curQty = Math.max(1, Math.round(Number(l.qty) || 1));
        if (focused !== qInp) {
          const nextQ = hudFmtInt(curQty);
          if (qInp.value !== nextQ) qInp.value = nextQ;
        }
        qInp.classList.toggle('is-mod', Number.isFinite(l.origQty) && l.origQty > 0 && curQty !== l.origQty);
      }
      const inp = tdPx.querySelector('.px-inp');
      const pin = tdPx.querySelector('.pin-btn');
      const src = tdPx.querySelector('.px-src');
      const live = Number.isFinite(l.livePrem) ? l.livePrem : (l.sentPrem || 0);
      if (inp && !l.locked && focused !== inp) {
        const nextVal = (live > 0 || (l.noBookZero && live === 0)) ? hudFmtInt(live) : '';
        if (inp.value !== nextVal) inp.value = nextVal;
      } else if (inp && l.locked && focused !== inp && !inp.value) {
        inp.value = hudFmtInt(Number.isFinite(l.manualPrem) ? l.manualPrem : live);
      }
      if (pin) pin.textContent = l.locked ? '🔒' : '🔓';
      if (src) src.textContent = l.locked ? 'فیکس (دستی)' : (l.pxTag || '—');

      tdQ.textContent = (l.bid > 0 ? fa(l.bid) : '—') + ' / ' + (l.ask > 0 ? fa(l.ask) : '—');

      if (isOff && offObj && offObj.legRes && offObj.legRes[idx]) {
        const lr = offObj.legRes[idx];
        const entTxt = fa(Math.round(l.sentPrem || 0));
        if (lr.ok) {
          const lrR = Math.round(lr.net);
          tdSent.textContent = entTxt + ' (' + money(lr.net) + ')';
          tdSent.className = 'diff ' + (lrR > 0 ? 'gain' : (lrR < 0 ? 'loss' : ''));
          tdSent.style.color = lrR > 0 ? '#059669' : (lrR < 0 ? '#dc2626' : '');
        } else {
          tdSent.textContent = entTxt + ' (—)';
          tdSent.className = 'diff';
          tdSent.style.color = '';
        }
      } else {
        const diff = live - (l.sentPrem || 0);
        tdSent.textContent = fa(Math.round(l.sentPrem || 0)) + (l.sentPrem > 0 && diff !== 0 ? ' (' + (diff > 0 ? '+' : '−') + fa(Math.abs(Math.round(diff))) + ')' : '');
        if (l.sentPrem > 0 && diff !== 0) {
          const unfavorable = (l.side === 1 && diff > 0) || (l.side === -1 && diff < 0);
          tdSent.className = 'diff ' + (unfavorable ? 'up' : 'dn');
        } else {
          tdSent.className = 'diff';
        }
      }
    });
  }

  function hudRender(hud) {
    if (!hud || !hud.st || hud.minimized) return;
    const st = hud.st;
    const empty = !Array.isArray(st.legs) || !st.legs.length;
    hud.$s('oyStarter').classList.toggle('hidden', !empty);
    hud.$s('oyChartBox').classList.toggle('hidden', empty);
    hud.$s('oyLegend').classList.toggle('hidden', empty);
    hud.$s('oyStats').classList.toggle('hidden', empty);
    hud.$s('oyLegsWrap').classList.toggle('hidden', empty);
    hud.$s('oyReset').disabled = empty;
    hud.$s('oyFillForm').disabled = empty;
    hud.$s('oySendApp').disabled = empty;
    hud.$s('oyOpenOrders').disabled = empty;
    if (empty) {
      const spotBox = hud.$s('oySpot');
      if (spotBox) spotBox.textContent = 'پایه: —';
      hud.$s('oyClock').textContent = '';
      hudSetBadge(hud, 'warn', 'آماده', true);
      return;
    }

    const isOff = st.mode === 'offset';
    const tgtRowEl = hud.$s('oyTargetRow');
    const tgtInpEl = hud.$s('oyTargetInp');
    const tgtLegEl = hud.$s('oyTargetLeg');
    const tgtVal = isOff && Number.isFinite(Number(st.target)) && Number(st.target) > 0 ? Math.round(Number(st.target)) : 0;
    if (tgtRowEl) tgtRowEl.classList.toggle('hidden', !isOff);
    if (tgtLegEl) tgtLegEl.classList.toggle('hidden', !(isOff && tgtVal > 0));
    if (tgtInpEl && (hud.shadow.activeElement || document.activeElement) !== tgtInpEl) {
      const nextT = tgtVal > 0 ? hudFmtInt(tgtVal) : '';
      if (tgtInpEl.value !== nextT) tgtInpEl.value = nextT;
    }
    if (!isOff) {
      const diffExpLegs = st.legs.filter((l) => hudIsLegCovered(l, st) && hudIsLegCoveredDiffExp(l, st));
      const noteBox = hud.$s('oyOrdNote'), noteTxt = hud.$s('oyOrdNoteTxt');
      if (diffExpLegs.length && noteBox && noteTxt && !noteBox.dataset.orderNote) {
        noteBox.classList.remove('hidden');
        noteTxt.textContent = '⚠ هشدار پوشش سررسید متفاوت (' + diffExpLegs.map((x) => x.symbol || 'اختیار').join('، ') + '): کارگزار ممکن است وجه تضمین مطالبه کند.';
      } else if (!diffExpLegs.length && noteBox && noteTxt && !noteBox.dataset.orderNote && noteTxt.textContent.indexOf('پوشش سررسید متفاوت') >= 0) {
        noteBox.classList.add('hidden');
        noteTxt.textContent = '';
      }
    }
    const feeExLbl = hud.$s('oyFeeExLbl');
    if (feeExLbl) feeExLbl.textContent = isOff ? 'کارمزد خروج' : 'کارمزد اعمال';
    const legMain = hud.$s('oyLegMainTxt'), legRef = hud.$s('oyLegRefTxt'), legMeta = hud.$s('oyLegMetaTxt'), refLeg = hud.$s('oyRefLeg'), hintEl = hud.$s('oyHint');
    if (legMain) legMain.textContent = isOff ? 'سود/زیان خالص آفست' : 'سررسید';
    if (refLeg) refLeg.classList.toggle('hidden', isOff);
    if (legRef) legRef.textContent = 'قیمت فعلی پایه';
    if (legMeta) legMeta.textContent = isOff ? 'چپ: ریال · راست: درصد مبنا · هاور: جزئیات لحظه' : 'چپ: ریال · راست: درصد کل · هاور: کل و ماهانه';
    if (hintEl) hintEl.textContent = isOff
      ? 'سود تارگت و قیمت هر ساق را تنظیم و فیکس کنید تا تاثیر آن را روی سود/زیان لحظه‌ای ببینید'
      : 'درگ روی نمودار: جابه‌جایی · چرخ ماوس/درگ محورها: زوم · قیمت ساق قابل ویرایش و فیکس است';

    // Spot label
    const spotBox = hud.$s('oySpot');
    spotBox.textContent = '';
    const spotLbl = document.createTextNode((st.stockName ? st.stockName + ': ' : 'پایه: '));
    const spotBold = document.createElement('b');
    spotBold.textContent = Number.isFinite(st.spotRef) && st.spotRef > 0 ? fa(Math.round(st.spotRef)) + ' ریال' : '—';
    spotBox.appendChild(spotLbl);
    spotBox.appendChild(spotBold);

    if (isOff) {
      const sqLegs = st.legs.filter((l) => l.sellQueue);
      const nbox = hud.$s('oyOrdNote'), ntxt = hud.$s('oyOrdNoteTxt');
      if (sqLegs.length) {
        hud.lastSt = null;
        hud.$s('oyChartBox').classList.add('hidden'); hud.$s('oyLegend').classList.add('hidden'); hud.$s('oyLegsWrap').classList.add('hidden');
        hud.$s('oyOpenOrders').disabled = true;
        const statsEl0 = hud.$s('oyStats'); statsEl0.textContent = '';
        const bx = document.createElement('div'); bx.className = 'stat';
        const kk = document.createElement('div'); kk.className = 'k'; kk.textContent = 'آفست';
        const vv = document.createElement('div'); vv.className = 'v loss'; vv.textContent = 'ممکن نیست';
        const ss = document.createElement('div'); ss.className = 's'; ss.textContent = sqLegs.map((x) => x.symbol || 'سهم').join('، ') + ' در صف فروش است';
        bx.appendChild(kk); bx.appendChild(vv); bx.appendChild(ss); statsEl0.appendChild(bx);
        if (nbox && ntxt) { nbox.classList.remove('hidden'); ntxt.textContent = '⛔ سهم «' + sqLegs.map((x) => x.symbol || 'سهم').join('، ') + '» خریدار ندارد (صف فروش)؛ فروش و آفست این استراتژی ممکن نیست و سود و زیان آن محاسبه نمی‌شود. با خروج از صف فروش دوباره بررسی می‌شود.'; nbox.dataset.sellQueue = '1'; }
        hudSetBadge(hud, 'warn', 'صف فروش', true);
        return;
      } else if (nbox && nbox.dataset.sellQueue) {
        delete nbox.dataset.sellQueue; nbox.classList.add('hidden'); if (ntxt) ntxt.textContent = '';
      }
      const offObj = hudCalcOffset(st);
      hud.lastSt = offObj;
      hudRecordOffsetSample(hud, offObj);
      hudRenderOffsetChart(hud, offObj);

      const netR = Math.round(offObj.totalNet);
      const cashR = Math.round(offObj.offCash);
      const tgtStatEl = hud.$s('oyTargetStat');
      let tgtNote = '';
      if (tgtVal > 0) {
        const diffT = offObj.totalNet - tgtVal;
        const pctT = Math.round(offObj.totalNet / tgtVal * 100);
        if (diffT >= 0) {
          tgtNote = '✓ تارگت محقق شد (' + (diffT > 0 ? '+' : '') + money(diffT) + ')';
          if (tgtStatEl) { tgtStatEl.textContent = tgtNote; tgtStatEl.className = 'tgt-stat hit'; }
        } else {
          tgtNote = 'فاصله تا تارگت: ' + money(Math.abs(diffT)) + ' (' + fa(pctT) + '٪)';
          if (tgtStatEl) { tgtStatEl.textContent = tgtNote; tgtStatEl.className = 'tgt-stat' + (netR < 0 ? ' neg' : ''); }
        }
      } else if (tgtStatEl) {
        tgtStatEl.textContent = '';
        tgtStatEl.className = 'tgt-stat';
      }
      const pctSub = Number.isFinite(offObj.base)
        ? (pctStr(offObj.totalNet / offObj.base * 100, 2) + (Number.isFinite(offObj.days) && offObj.days > 0 ? ' · ماهانه ' + pctStr((offObj.totalNet / offObj.base * 100) / offObj.days * 30, 2) : ''))
        : '';
      const lockedCnt = st.legs.filter((l) => l.locked).length;
      const sub1Parts = [];
      if (pctSub) sub1Parts.push(pctSub);
      else if (offObj.realized) sub1Parts.push('شامل بسته‌شده: ' + money(offObj.realized));
      const tiles = [
        {
          k: 'سود/زیان لحظه‌ای آفست',
          v: money(offObj.totalNet),
          hero: true,
          cls: netR > 0 ? 'gain' : (netR < 0 ? 'loss' : ''),
          sub: sub1Parts.join(' · '),
          subCls: tgtVal > 0 && offObj.totalNet >= tgtVal ? 'gain' : (netR < 0 ? 'loss' : '')
        },
        {
          k: cashR < 0 ? 'مبلغ پرداختی آفست' : 'مبلغ واریزی آفست',
          v: money(offObj.offCash),
          cls: cashR > 0 ? 'gain' : (cashR < 0 ? 'loss' : ''),
          sub: (offObj.realized ? 'بسته‌شده: ' + money(offObj.realized) : ('ناخالص: ' + money(offObj.totalGross))),
          subCls: ''
        },
        {
          k: 'کارمزدها / وضعیت',
          v: (st.feeEntry || st.feeEx) ? money(-offObj.feesTotal) : 'بدون کارمزد',
          cls: '',
          sub: 'ورود ' + money(-offObj.feRem) + ' · خروج ' + money(-offObj.fxRem) + (lockedCnt ? ' · ' + fa(lockedCnt) + ' فیکس' : ''),
          subCls: ''
        }
      ];
      const statsEl = hud.$s('oyStats');
      statsEl.textContent = '';
      tiles.forEach((t) => {
        const box = document.createElement('div'); box.className = 'stat';
        const k = document.createElement('div'); k.className = 'k'; k.textContent = t.k;
        const v = document.createElement('div');
        v.className = 'v' + (t.hero ? ' hero' : '') + (t.cls ? ' ' + t.cls : '');
        v.style.color = t.cls === 'gain' ? '#059669' : (t.cls === 'loss' ? '#dc2626' : '#0f172a');
        if (t.hero) v.style.fontWeight = '900';
        v.textContent = t.v;
        box.appendChild(k); box.appendChild(v);
        if (t.sub) {
          const s = document.createElement('div');
          s.className = 's' + (t.subCls ? ' ' + t.subCls : '');
          if (t.subCls) s.style.color = t.subCls === 'gain' ? '#059669' : '#dc2626';
          s.textContent = t.sub;
          box.appendChild(s);
        }
        statsEl.appendChild(box);
      });

      hudRenderLegsTable(hud, true, offObj);
      return;
    }

    const svg = hud.$s('oySvg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const statObj = hudCalcStats(st);
    hud.lastSt = statObj;
    if (st.pAuto !== false) hudFitX(st, statObj);

    const box = hud.$s('oyChartBox');
    const cw = box.clientWidth || hud.customWidth || (hud.wide ? 680 : 510);
    const W = Math.max(340, Math.round(cw));
    const ch = box.clientHeight || 0;
    const Ht = (hud.customHeight > 0 && ch > 120)
      ? Math.max(150, Math.min(720, Math.round(ch)))
      : Math.max(185, Math.min(250, Math.round(W * 0.39)));
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Ht);

    const base = hudBasePrice(st);
    let lo = Math.max(0, base * (1 + st.pLo / 100));
    let hi = base * (1 + st.pHi / 100);
    if (hi <= lo) hi = lo + 1;

    const xs = [], N = 400;
    for (let i = 0; i <= N; i++) xs.push(lo + (hi - lo) * i / N);
    const ce = (hi - lo) * 1e-6;
    st.legs.forEach((l) => { if (l.type !== 'S' && l.K > lo && l.K < hi) xs.push(l.K - ce, l.K, l.K + ce); });
    xs.sort((a, b) => a - b);

    const ys = xs.map((x) => hudPnl(st, x, st.feeEntry, st.feeEx));
    const gs = xs.map((x) => hudPnl(st, x, false, false));

    let yMin = Math.min(0, Math.min.apply(null, ys), Math.min.apply(null, gs));
    let yMax = Math.max(0, Math.max.apply(null, ys), Math.max.apply(null, gs));
    if (yMax === yMin) { yMax += 1; yMin -= 1; }
    const yp = (yMax - yMin) * 0.1; yMin -= yp; yMax += yp;
    if (hud.yView) { yMin = hud.yView[0]; yMax = hud.yView[1]; }

    const m = { l: 58, r: Number.isFinite(statObj.base) ? 66 : 16, t: 13, b: 26 };
    const ph = Ht - m.t - m.b;
    const yTicks = hudNiceTicks(yMin, yMax, Math.max(4, Math.round(ph / 46)));
    let maxLen = 1;
    yTicks.forEach((t) => { maxLen = Math.max(maxLen, money(t).length); });
    m.l = Math.max(46, Math.round(14 + maxLen * 6.8));
    const pw = W - m.l - m.r;
    const X = (v) => m.l + (v - lo) / (hi - lo) * pw;
    const Y = (v) => m.t + (yMax - v) / (yMax - yMin) * ph;
    const snaps = [];
    hud.geom = { mode: 'payoff', m, pw, ph, W, Ht, lo, hi, X, Y, yMin, yMax, snaps };

    const y0c = Math.min(Math.max(Y(0), m.t), m.t + ph);
    const zeroIn = Y(0) >= m.t && Y(0) <= m.t + ph;

    const pfx = 'oy' + hud.id + '_';
    const defs = hudSvgEl('defs', {}, svg);
    const cp = hudSvgEl('clipPath', { id: pfx + 'Pos' }, defs);
    hudSvgEl('rect', { x: m.l, y: m.t, width: pw, height: Math.max(0, y0c - m.t) }, cp);
    const cn = hudSvgEl('clipPath', { id: pfx + 'Neg' }, defs);
    hudSvgEl('rect', { x: m.l, y: y0c, width: pw, height: Math.max(0, m.t + ph - y0c) }, cn);
    const cb = hudSvgEl('clipPath', { id: pfx + 'Box' }, defs);
    hudSvgEl('rect', { x: m.l, y: m.t, width: pw, height: ph }, cb);

    yTicks.forEach((t) => {
      hudSvgEl('line', { x1: m.l, x2: m.l + pw, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : 'ax' }, svg);
      const tx = hudSvgEl('text', { x: m.l - 6, y: Y(t) + 3.5, 'text-anchor': 'end' }, svg);
      tx.textContent = money(t);
      if (Number.isFinite(statObj.base)) {
        const rt = hudSvgEl('text', { x: m.l + pw + 6, y: Y(t) + 3.5, 'text-anchor': 'start' }, svg);
        rt.textContent = pctStr(t / statObj.base * 100, 2);
      }
    });
    hudNiceTicks(lo, hi, Math.max(4, Math.round(pw / 95))).forEach((t) => {
      hudSvgEl('line', { x1: X(t), x2: X(t), y1: m.t, y2: m.t + ph, class: 'ax' }, svg);
      const tx = hudSvgEl('text', { x: X(t), y: Ht - 8, 'text-anchor': 'middle' }, svg);
      tx.textContent = fa(t);
    });

    const line = xs.map((x, k) => (k ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(ys[k]).toFixed(1)).join(' ');
    const area = line + ' L' + X(xs[xs.length - 1]).toFixed(1) + ' ' + Y(0).toFixed(1) + ' L' + X(xs[0]).toFixed(1) + ' ' + Y(0).toFixed(1) + ' Z';
    hudSvgEl('path', { d: area, fill: 'rgba(16,185,129,.16)', 'clip-path': 'url(#' + pfx + 'Pos)' }, svg);
    hudSvgEl('path', { d: area, fill: 'rgba(239,68,68,.15)', 'clip-path': 'url(#' + pfx + 'Neg)' }, svg);

    const showFee = st.feeEntry || st.feeEx;
    hud.$s('oyGrossLeg').classList.toggle('hidden', !showFee);
    if (showFee) {
      const gLine = xs.map((x, k) => (k ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(gs[k]).toFixed(1)).join(' ');
      hudSvgEl('path', { d: gLine, class: 'gross', 'clip-path': 'url(#' + pfx + 'Box)' }, svg);
    }

    const ref = st.spotRef, refOk = Number.isFinite(ref) && ref > lo && ref < hi;
    if (refOk) {
      hudSvgEl('line', { x1: X(ref), x2: X(ref), y1: m.t, y2: m.t + ph, class: 'ref' }, svg);
      const rt = hudSvgEl('text', { x: X(ref), y: m.t + 10, 'text-anchor': 'middle', class: 'ref-lbl' }, svg);
      rt.textContent = 'قیمت فعلی';
    }

    hudSvgEl('path', { d: line, class: 'main', 'clip-path': 'url(#' + pfx + 'Box)' }, svg);

    statObj.bes.forEach((b) => {
      if (b > lo && b < hi && zeroIn) {
        const bc = hudSvgEl('circle', { cx: X(b), cy: Y(0), r: 4.5, class: 'be' }, svg);
        snaps.push({ el: bc, S: b, cx: X(b), cy: Y(0), baseR: 4.5, hoverR: 7, kind: 'be', label: 'نقطه سر به سر' });
        const tx = hudSvgEl('text', { x: X(b), y: Y(0) - 8, 'text-anchor': 'middle' }, svg);
        tx.textContent = fa(b, 0);
      }
    });

    if (refOk) {
      const rV = hudPnl(st, ref, st.feeEntry, st.feeEx);
      if (Y(rV) >= m.t && Y(rV) <= m.t + ph) {
        const rc = hudSvgEl('circle', { cx: X(ref), cy: Y(rV), r: 6, class: 'now' }, svg);
        snaps.push({ el: rc, S: ref, cx: X(ref), cy: Y(rV), baseR: 6, hoverR: 8.5, kind: 'now', label: 'قیمت فعلی سهم پایه' });
      }
    }

    hudSvgEl('line', { id: 'oyCross', x1: 0, x2: 0, y1: m.t, y2: m.t + ph, class: 'cross', visibility: 'hidden' }, svg);
    hudSvgEl('circle', { id: 'oyDotMain', r: 4.5, class: 'dot', visibility: 'hidden' }, svg);

    // 3 Compact Summary Stats
    const pctPair = (v) => {
      if (!Number.isFinite(statObj.base)) return '';
      const p = v / statObj.base * 100;
      let s = pctStr(p);
      if (Number.isFinite(statObj.days) && statObj.days > 0) s += ' · ماهانه ' + pctStr(p / statObj.days * 30);
      return s;
    };
    const bestR = Math.round(statObj.best);
    const worstR = Math.round(statObj.worst);
    const tiles = [
      { k: 'بیشترین سود', v: statObj.unlimitedProfit ? 'نامحدود' : money(statObj.best), cls: statObj.unlimitedProfit ? 'gain' : (bestR > 0 ? 'gain' : (bestR < 0 ? 'loss' : '')), sub: statObj.unlimitedProfit ? '' : pctPair(statObj.best) },
      { k: 'بیشترین زیان', v: statObj.unlimitedLoss ? 'نامحدود' : money(statObj.worst), cls: statObj.unlimitedLoss ? 'loss' : (worstR > 0 ? 'gain' : (worstR < 0 ? 'loss' : '')), sub: statObj.unlimitedLoss ? '' : pctPair(statObj.worst) },
      { k: 'نقطه سر به سر', v: statObj.bes.length ? statObj.bes.map((b) => fa(b, 0)).join('، ') : 'ندارد', cls: '', sub: statObj.jumps && statObj.jumps.length ? 'جهش کارمزد: ' + statObj.jumps.map((b) => fa(b, 0)).join('، ') : (showFee ? 'با کارمزد' : 'بدون کارمزد') }
    ];
    const statsEl = hud.$s('oyStats');
    statsEl.textContent = '';
    tiles.forEach((t) => {
      const box = document.createElement('div'); box.className = 'stat';
      const k = document.createElement('div'); k.className = 'k'; k.textContent = t.k;
      const v = document.createElement('div');
      v.className = 'v' + (t.cls ? ' ' + t.cls : '');
      v.style.color = t.cls === 'gain' ? '#059669' : (t.cls === 'loss' ? '#dc2626' : '#0f172a');
      v.textContent = t.v;
      box.appendChild(k); box.appendChild(v);
      if (t.sub) { const s = document.createElement('div'); s.className = 's'; s.textContent = t.sub; box.appendChild(s); }
      statsEl.appendChild(box);
    });

    hudRenderLegsTable(hud, false, null);
  }

  function hudApplyLiveQuotes(hud) {
    if (!hud || !hud.st) return;
    const st = hud.st, mode = st.priceMode === 'last' ? 'last' : 'queue';
    const isOff = st.mode === 'offset';
    let latestClock = '';
    st.legs.forEach((l) => {
      const id = hud.legInstIds.get(norm(l.symbol));
      const q = id ? hudAllQuotes.get(id) : null;
      if (q) {
        l.bid = q.bid || 0;
        l.ask = q.ask || 0;
        l.bidQty = q.bidQty || 0;
        l.askQty = q.askQty || 0;
        l.last = q.last || 0;
        l.quoteAt = q.at || 0;
        if (q.hEven) {
          const cl = fmtClock(q.hEven);
          if (cl && cl > latestClock) latestClock = cl;
        }
      }
      /* آفست ساق سهم (فروش): اگر هیچ خریداری نیست (صف فروش)، فروش ممکن نیست و نباید با «آخرین قیمت» سود مجازی نشان داد */
      /* خرید زیر کف مجاز روز (خاکستری) خریدار واقعی نیست؛ کف از برنامه (pmin) یا، در نبودش، حدود ۵٪ زیر قیمت دیروز */
      const bandMin = (Number(l.pmin) > 0) ? Number(l.pmin) : ((q && q.yest > 0) ? q.yest * 0.945 : 0);
      const bidValid = l.bid > 0 && !(bandMin > 0 && l.bid < bandMin);
      const canZeroLock = isOff && l.type !== 'S' && l.side === 1;
      l.sellQueue = !!(isOff && q && l.type === 'S' && l.side === 1 && !bidValid && !(l.locked && Number.isFinite(l.manualPrem) && l.manualPrem > 0));
      if (l.locked && Number.isFinite(l.manualPrem) && (l.manualPrem > 0 || (canZeroLock && l.manualPrem === 0))) {
        l.livePrem = l.manualPrem;
        l.pxTag = 'فیکس';
        l.noBookZero = false;
        return;
      }
      l.noBookZero = false;
      const fallbackPx = isOff && l.sentExitPx > 0 ? l.sentExitPx : l.sentPrem;
      if (!q) { l.livePrem = fallbackPx; l.pxTag = 'ارسال'; return; }
      if (mode === 'queue') {
        const buySide = isOff ? (l.side === -1) : (l.side === 1);
        const qPx = buySide ? q.ask : q.bid;
        if (qPx > 0) { l.livePrem = qPx; l.pxTag = buySide ? 'صف ف' : 'صف خ'; }
        else if (isOff && l.type !== 'S' && !buySide && !(q.bid > 0) && !(q.ask > 0)) {
          l.livePrem = 0; l.pxTag = 'بدون صف (۰)'; l.noBookZero = true;
        }
        else if (q.last > 0) { l.livePrem = q.last; l.pxTag = 'آخرین'; }
        else if (q.close > 0) { l.livePrem = q.close; l.pxTag = 'پایانی'; }
        else { l.livePrem = fallbackPx; l.pxTag = 'ارسال'; }
      } else {
        if (q.last > 0) { l.livePrem = q.last; l.pxTag = 'آخرین'; }
        else if (q.close > 0) { l.livePrem = q.close; l.pxTag = 'پایانی'; }
        else { l.livePrem = fallbackPx; l.pxTag = 'ارسال'; }
      }
    });
    if (hud.stockInstId) {
      const sq = hudAllQuotes.get(hud.stockInstId);
      if (sq) {
        if (sq.hEven) {
          const cl = fmtClock(sq.hEven);
          if (cl && cl > latestClock) latestClock = cl;
        }
        const sp = sq.last > 0 ? sq.last : (sq.close > 0 ? sq.close : st.sentRef);
        if (Number.isFinite(sp) && sp > 0) st.spotRef = sp;
      }
    }
    if (latestClock) {
      hud.lastClock = latestClock;
      hud.$s('oyClock').textContent = 'آخرین معامله: ' + latestClock;
    }
  }

  async function hudResolveIds(hud) {
    const st = hud.st;
    hud.legInstIds.clear();
    hud.stockInstId = null;
    let firstOptLval30 = '';
    for (const l of st.legs) {
      try {
        const item = await pubSearchInstrument(l.symbol, l.type === 'S');
        if (item && item.instrumentId) {
          hud.legInstIds.set(norm(l.symbol), item.instrumentId);
          if (l.type === 'S' && !hud.stockInstId) hud.stockInstId = item.instrumentId;
          if (!firstOptLval30 && item.lVal30) firstOptLval30 = item.lVal30;
        }
      } catch (e) {}
    }
    if (!hud.stockInstId) {
      const baseSym = st.stockName || guessStockNameFromTitle(firstOptLval30);
      if (baseSym) {
        if (!st.stockName) st.stockName = baseSym;
        try {
          const sItem = await pubSearchInstrument(baseSym, true);
          if (sItem && sItem.instrumentId) hud.stockInstId = sItem.instrumentId;
        } catch (e) {}
      }
    }
  }

  async function hudTickAll() {
    if (OY.st.hudInFlight || document.hidden || !HUDS.length) return;
    const active = HUDS.filter((h) => h && h.st && Array.isArray(h.st.legs) && h.st.legs.length && !h.paused && !h.minimized);
    if (!active.length) return;
    const idSet = new Set();
    active.forEach((h) => {
      h.legInstIds.forEach((id) => { if (id) idSet.add(id); });
      if (h.stockInstId) idSet.add(h.stockInstId);
    });
    const ids = Array.from(idSet);
    if (!ids.length) {
      active.forEach((h) => hudSetBadge(h, 'err', 'نماد شناسایی نشد'));
      return;
    }
    OY.st.hudInFlight = true;
    try {
      const { limits, trades } = await pubFetchBatch(ids);
      ids.forEach((id) => {
        const lim = limits.get(id) || {};
        const trd = trades.get(id) || {};
        hudAllQuotes.set(id, {
          bid: lim.bid || 0, bidQty: lim.bidQty || 0,
          ask: lim.ask || 0, askQty: lim.askQty || 0,
          last: trd.last || 0, close: trd.close || 0, yest: trd.yesterday || 0,
          hEven: trd.hEven || '',
          at: Date.now()
        });
      });
      active.forEach((h) => {
        if (!HUDS.includes(h)) return;
        h.errStreak = 0;
        hudApplyLiveQuotes(h);
        hudRender(h);
        hudSetBadge(h, 'live', h.lastClock ? 'زنده · ' + h.lastClock : 'زنده');
      });
    } catch (e) {
      active.forEach((h) => {
        h.errStreak++;
        hudSetBadge(h, 'err', 'خطای دریافت (' + h.errStreak + ')');
      });
    } finally {
      OY.st.hudInFlight = false;
    }
  }

  function hudEnsurePoller() {
    if (!OY.st.hudPollTimer) {
      OY.st.hudPollTimer = setInterval(hudTickAll, 1500);
    }
  }

  function hudBuildStateFromMeta(meta, opts) {
    const isOff = meta.mode === 'offset';
    const optLocks = opts && Array.isArray(opts.lockedLegs) ? opts.lockedLegs : null;
    return {
      mode: isOff ? 'offset' : 'payoff',
      title: String(meta.title || meta.stratName || (isOff ? 'سود/زیان لحظه‌ای آفست' : 'نمودار زنده استراتژی')),
      stockName: String(meta.stockName || '').trim(),
      size: Number(meta.size) > 0 ? Number(meta.size) : 1000,
      sentRef: Number(meta.ref) > 0 ? Number(meta.ref) : NaN,
      spotRef: Number(meta.ref) > 0 ? Number(meta.ref) : NaN,
      feeEntry: opts && opts.feeEntry !== undefined ? !!opts.feeEntry : meta.feeEntry !== false,
      feeEx: opts && opts.feeEx !== undefined ? !!opts.feeEx : meta.feeEx !== false,
      exMode: meta.exMode === 'itm' ? 'itm' : 'all',
      rates: hudDefaultRates(meta.rates),
      taxExemptSyms: Array.isArray(meta.taxExemptSyms) ? meta.taxExemptSyms.slice() : null,
      marginA: Number.isFinite(Number(meta.marginA)) ? Number(meta.marginA) : 20,
      marginB: Number.isFinite(Number(meta.marginB)) ? Number(meta.marginB) : 10,
      marginC: Number.isFinite(Number(meta.marginC)) && Number(meta.marginC) >= 1 ? Number(meta.marginC) : 10000,
      marginRate: Number.isFinite(Number(meta.marginRate)) ? Number(meta.marginRate) : 30,
      marginRef: Number.isFinite(Number(meta.marginRef)) && Number(meta.marginRef) > 0 ? Number(meta.marginRef) : NaN,
      basis: Number.isFinite(Number(meta.basis)) && Number(meta.basis) > 0 ? Number(meta.basis) : NaN,
      realizedPnl: Number.isFinite(Number(meta.realizedPnl)) ? Number(meta.realizedPnl) : 0,
      target: (opts && opts.target !== undefined && Number.isFinite(Number(opts.target)))
        ? (Number(opts.target) > 0 ? Math.round(Number(opts.target)) : 0)
        : (Number.isFinite(Number(meta.target)) && Number(meta.target) > 0 ? Math.round(Number(meta.target)) : 0),
      pLo: Number.isFinite(Number(meta.pLo)) ? Number(meta.pLo) : -30,
      pHi: Number.isFinite(Number(meta.pHi)) ? Number(meta.pHi) : 30,
      pAuto: meta.pAuto !== false,
      priceMode: (opts && opts.priceMode ? opts.priceMode : meta.priceMode) === 'last' ? 'last' : 'queue',
      legs: (Array.isArray(meta.legs) ? meta.legs : []).map((l, idx) => {
        const lk = optLocks && optLocks[idx] ? optLocks[idx] : null;
        const canZero = isOff && l.type !== 'S' && Number(l.side) !== -1;
        const lkPrem = lk ? Number(lk.manualPrem) : Number(l.lockedPx);
        const locked = lk ? (!!lk.locked && Number.isFinite(lkPrem) && (lkPrem > 0 || (canZero && lkPrem === 0))) : (Number(l.lockedPx) > 0);
        const manualPrem = locked ? lkPrem : 0;
        const noBookZero = !!(isOff && canZero && l.noBookZero && !locked);
        const sentExitPx = Number(l.sentExitPx) > 0 ? Number(l.sentExitPx) : 0;
        const sentPrem = Number(l.prem) || 0;
        const initLive = locked ? manualPrem : (noBookZero ? 0 : (isOff ? (sentExitPx > 0 ? sentExitPx : sentPrem) : sentPrem));
        const origQty = Math.max(1, Number(l.qty) || 1);
        const qty = lk && Number(lk.qty) > 0 ? Math.max(1, Math.round(Number(lk.qty))) : origQty;
        return {
          symbol: String(l.symbol || '').trim(),
          type: l.type === 'S' ? 'S' : (l.type === 'P' ? 'P' : 'C'),
          side: Number(l.side) === -1 ? -1 : 1,
          K: l.type === 'S' ? null : Number(l.K),
          sentPrem,
          sentExitPx,
          entrySignedVal: Number.isFinite(Number(l.entrySignedVal)) ? Number(l.entrySignedVal) : null,
          entryFeeRem: Number.isFinite(Number(l.entryFeeRem)) ? Number(l.entryFeeRem) : null,
          livePrem: initLive,
          noBookZero,
          locked,
          manualPrem,
          qty,
          origQty,
          days: l.type === 'S' ? null : (Number.isFinite(Number(l.days)) ? Number(l.days) : null),
          end: l.type === 'S' ? null : (l.end || null),
          marginOn: l.marginOn !== undefined ? !!l.marginOn : undefined,
          marginManual: Number.isFinite(Number(l.marginManual)) && Number(l.marginManual) > 0 ? Number(l.marginManual) : 0,
          marginAmt: Number.isFinite(Number(l.marginAmt)) && Number(l.marginAmt) > 0 ? Number(l.marginAmt) : 0,
          pmin: Number.isFinite(Number(l.pmin)) && Number(l.pmin) > 0 ? Number(l.pmin) : 0,
          bid: 0, ask: 0, last: 0, pxTag: locked ? 'فیکس' : (noBookZero ? 'بدون صف (۰)' : 'ارسال')
        };
      })
    };
  }

  function hudPersistLastMeta(meta) {
    if (!meta || !Array.isArray(meta.legs) || !meta.legs.length) return;
    try { chrome.runtime.sendMessage({ type: 'BROKER_SAVE_LAST_HUD', payload: meta }).catch(() => {}); } catch (e) {}
  }

  async function hudReloadMetaInPlace(hud, meta) {
    if (!hud || !meta || !Array.isArray(meta.legs) || !meta.legs.length) return;
    hud.rawMeta = meta;
    hud.history = [];
    hud.yView = null;
    hud.geom = null;
    hud.lastSt = null;
    const tb = hud.$s('oyLegsBody');
    if (tb && tb.dataset) tb.dataset.sig = '';
    hud.st = hudBuildStateFromMeta(meta, {
      feeEntry: hud.st ? hud.st.feeEntry : true,
      feeEx: hud.st ? hud.st.feeEx : true,
      priceMode: hud.st ? hud.st.priceMode : 'queue',
      target: meta.target !== undefined ? meta.target : (hud.st ? hud.st.target : 0)
    });
    hud.$s('oyTitle').textContent = hud.st.title;
    hud.$s('oyPxMode').value = hud.st.priceMode;
    hud.$s('oyFeeEntry').checked = hud.st.feeEntry;
    hud.$s('oyFeeEx').checked = hud.st.feeEx;
    if (hud.$s('oyTargetInp')) hud.$s('oyTargetInp').value = hud.st.target > 0 ? hudFmtInt(hud.st.target) : '';
    hud.$s('oyStarterMsg').classList.add('hidden');
    hudSaveAll();
    hudPersistLastMeta(meta);
    hudRender(hud);
    hudSetBadge(hud, hud.paused ? 'warn' : 'warn', hud.paused ? 'متوقف' : 'در حال اتصال…', true);
    await hudResolveIds(hud);
    hudEnsurePoller();
    await hudTickAll();
  }

  async function hudOpen(meta, opts) {
    const allowEmpty = !!(meta && meta._starter);
    if (!meta || (!allowEmpty && (!Array.isArray(meta.legs) || !meta.legs.length))) return;
    const hud = hudCreateHost(opts);
    hud.rawMeta = meta;

    const st = hudBuildStateFromMeta(meta, opts);
    hud.st = st;
    hud.$s('oyTitle').textContent = st.title;
    hud.$s('oyPxMode').value = st.priceMode;
    hud.$s('oyFeeEntry').checked = st.feeEntry;
    hud.$s('oyFeeEx').checked = st.feeEx;
    if (hud.$s('oyTargetInp')) hud.$s('oyTargetInp').value = st.target > 0 ? hudFmtInt(st.target) : '';
    hud.$s('oyWide').textContent = hud.wide ? '⤡' : '⤢';
    hud.$s('oyBody').classList.toggle('hidden', hud.minimized);
    hud.$s('oyMin').textContent = hud.minimized ? '▢' : '—';
    hud.$s('oyPause').textContent = hud.paused ? '▶' : '⏸';
    hudSaveAll();
    if (!OY.st.hudRestoring && st.legs.length) hudPersistLastMeta(meta);

    hudRender(hud);
    if (!st.legs.length) return hud;
    hudSetBadge(hud, hud.paused ? 'warn' : 'warn', hud.paused ? 'متوقف' : 'در حال اتصال…');

    await hudResolveIds(hud);
    hudEnsurePoller();
    await hudTickAll();
    return hud;
  }

  async function openHudFromAction(payload) {
    if (isLogin()) {
      OY.st.pendingOpenHudOnLogin = payload || {};
      return { ok: true, waitingLogin: true };
    }
    if (HUDS.length > 0) {
      if (HUDS.length === 1 && (!HUDS[0].st || !HUDS[0].st.legs || !HUDS[0].st.legs.length)) {
        const scraped = await scrapeStrategyFormMeta().catch(() => null);
        if (scraped && scraped.legs && scraped.legs.length) {
          await hudReloadMetaInPlace(HUDS[0], scraped);
        }
      }
      HUDS.forEach((h) => {
        if (h.minimized) {
          h.minimized = false;
          h.$s('oyBody').classList.remove('hidden');
          h.$s('oyCard').classList.remove('is-min');
          if (h.customHeight > 0) {
            h.host.style.height = h.customHeight + 'px';
            h.$s('oyCard').classList.add('has-h');
          }
          h.$s('oyMin').textContent = '—';
        }
        hudBringToFront(h);
        hudRender(h);
      });
      hudSaveAll();
      hudTickAll();
      return { ok: true, restored: HUDS.length };
    }

    const scraped = await scrapeStrategyFormMeta().catch(() => null);
    if (scraped && scraped.legs && scraped.legs.length) {
      await hudOpen(scraped);
      return { ok: true, opened: 'scraped' };
    }

    try {
      const raw = sessionStorage.getItem(HUD_STORE_LIST);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length) {
          let cnt = 0;
          OY.st.hudRestoring = true;
          try {
            for (const item of list) {
              if (item && item.meta && Array.isArray(item.meta.legs) && item.meta.legs.length) {
                await hudOpen(item.meta, Object.assign({}, item, { minimized: false }));
                cnt++;
              }
            }
          } finally { OY.st.hudRestoring = false; }
          if (cnt > 0) { hudSaveAll(); return { ok: true, opened: 'session', count: cnt }; }
        }
      }
    } catch (e) {}

    const fb = payload && payload.fallbackMeta;
    if (fb && Array.isArray(fb.legs) && fb.legs.length) {
      await hudOpen(fb);
      return { ok: true, opened: 'fallback' };
    }

    await hudOpen({ title: 'پنجره شناور آپشن‌یار', legs: [], _starter: true });
    return { ok: true, opened: 'starter' };
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && HUDS.length) hudTickAll();
  });

  // بازیابی خودکار پنجره‌های نمودار در صورت رفرش صفحه برآورد استراتژی
  setTimeout(async () => {
    try {
      if (!isStrategy()) return;
      const raw = sessionStorage.getItem(HUD_STORE_LIST);
      if (!raw) return;
      const list = JSON.parse(raw);
      if (!Array.isArray(list) || !list.length) return;
      OY.st.hudRestoring = true;
      for (const item of list) {
        if (item && item.meta && Array.isArray(item.meta.legs) && item.meta.legs.length) {
          await hudOpen(item.meta, item);
        }
      }
    } catch (e) {}
    finally {
      OY.st.hudRestoring = false;
      if (HUDS.length) hudSaveAll();
    }
  }, 900);

  Object.assign(OY, {
    hudBringToFront, hudSaveAll, hudComputePos, hudCreateHost,
    hudRender, hudTickAll, hudEnsurePoller, hudOpen, openHudFromAction
  });
})();
