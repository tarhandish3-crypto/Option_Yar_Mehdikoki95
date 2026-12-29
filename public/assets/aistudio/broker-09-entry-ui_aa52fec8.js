// broker-09-entry-ui.js — رابط کاربری ماتریس ورود خودکار: پنجره، جدول، رویدادها
(function () {
  'use strict';
  const OY = window.__OY_BRK__;
  if (!OY || OY.__disabled) return;

  const {
    ENTRY_PANEL_ID, ENTRY_RECT_KEY, entryState, entrySave, entryLog,
    entryArm, entryDisarm, entryAddPosition, entryRemovePosition,
    entryFireRow, entryUpdateRow, entryCheckTrigger,
    escHtml, fa, norm, batchTehranClock, batchClockStr, batchParseClockSecs
  } = OY;

  const ENTRY_STYLE_ID = 'oyEntryStyle';

  // ذخیره موقعیت پنجره
  function entrySaveRect(p) {
    try {
      const rc = p.getBoundingClientRect();
      const rect = {
        left: Math.round(rc.left),
        top: Math.round(rc.top),
        width: Math.round(rc.width),
        height: entryState.minimized ? undefined : Math.round(rc.height)
      };
      localStorage.setItem(ENTRY_RECT_KEY, JSON.stringify(rect));
    } catch (_) {}
  }

  // بارگذاری موقعیت پنجره
  function entryLoadRect() {
    try {
      const r = JSON.parse(localStorage.getItem(ENTRY_RECT_KEY) || 'null');
      return r && typeof r === 'object' ? r : null;
    } catch (_) {
      return null;
    }
  }

  // تزریق استایل
  function entryInjectStyle() {
    const old = document.getElementById(ENTRY_STYLE_ID);
    if (old) old.remove();
    const st = document.createElement('style');
    st.id = ENTRY_STYLE_ID;
    st.textContent = `
      #${ENTRY_PANEL_ID}{position:fixed;top:48px;right:20px;width:min(1300px,calc(100vw - 24px));min-width:720px;min-height:320px;max-width:calc(100vw - 12px);max-height:calc(100vh - 16px);display:flex;flex-direction:column;background:#ffffff;color:#1e293b;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 16px 42px rgba(15,23,42,.18);z-index:2147483250;direction:rtl;font-family:Vazirmatn,IRANSans,Tahoma,sans-serif;font-size:12px;overflow:hidden}
      #${ENTRY_PANEL_ID}.oy-entry-min{height:auto!important;min-height:0!important}
      #${ENTRY_PANEL_ID}.oy-entry-min .oy-entry-body,#${ENTRY_PANEL_ID}.oy-entry-min .oy-entry-res{display:none}
      #${ENTRY_PANEL_ID} .oy-entry-hdr{flex-shrink:0;display:flex;align-items:center;gap:7px;padding:7px 11px;background:linear-gradient(135deg,#c3f0d7 0%,#d7f4e3 55%,#dff7ea 100%);color:#065f46;border-bottom:2px solid#059669;cursor:move;user-select:none;flex-wrap:nowrap;overflow-x:auto}
      #${ENTRY_PANEL_ID} .oy-entry-title{font-weight:700;font-size:12.5px;color:#065f46;display:flex;align-items:center;gap:6px;white-space:nowrap}
      #${ENTRY_PANEL_ID} .oy-entry-ver{font-size:10px;background:rgba(255,255,255,.78);border:1px solid#6ee7b7;color:#065f46;padding:1px 6px;border-radius:99px;font-weight:600}
      #${ENTRY_PANEL_ID} .oy-entry-api{font-size:10.5px;padding:2px 8px;border-radius:99px;display:inline-flex;align-items:center;gap:5px;border:1px solid#cbd5e1;background:rgba(255,255,255,.78);color:#334155;white-space:nowrap;flex-shrink:0}
      #${ENTRY_PANEL_ID} .oy-entry-dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:#f59e0b}
      #${ENTRY_PANEL_ID} .oy-entry-api.ok{background:#ecfdf5;border-color:#6ee7b7;color:#065f46}
      #${ENTRY_PANEL_ID} .oy-entry-api.ok .oy-entry-dot{background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,.22)}
      #${ENTRY_PANEL_ID} .oy-entry-clock{font-size:11.5px;font-weight:700;color:#065f46;background:linear-gradient(135deg,#f3fcf7 0%,#eefcf5 100%);border:1.5px solid#6ee7b7;border-radius:8px;padding:2px 10px;box-shadow:0 1px 4px rgba(6,95,70,.08),inset 0 1px 0 rgba(255,255,255,.9);direction:ltr;font-variant-numeric:tabular-nums;letter-spacing:.4px;white-space:nowrap;flex-shrink:0;margin-inline-start:12px}
      #${ENTRY_PANEL_ID} .oy-entry-hbtns{margin-inline-start:auto;display:flex;align-items:center;gap:6px;flex-shrink:0}
      #${ENTRY_PANEL_ID} .oy-entry-hbtn{background:rgba(255,255,255,.78);color:#065f46;border:1px solid#6ee7b7;border-radius:6px;padding:2px 8px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:500}
      #${ENTRY_PANEL_ID} .oy-entry-hbtn:hover{background:#ffffff;color:#059669;border-color:#10b981}
      #${ENTRY_PANEL_ID} .oy-entry-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden;background:#fff}
      #${ENTRY_PANEL_ID} .oy-entry-ctrl{flex-shrink:0;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:6px 10px;background:#f8fafc;border-bottom:1px solid#e2e8f0}
      #${ENTRY_PANEL_ID} .oy-entry-btn{border:1px solid#cbd5e1;background:#fff;color:#1e293b;border-radius:7px;padding:3.5px 8px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:500;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
      #${ENTRY_PANEL_ID} .oy-entry-btn:hover{background:#f1f5f9}
      #${ENTRY_PANEL_ID} .oy-entry-btn.arm{background:#0d9488;border-color:#14b8a6;color:#fff}
      #${ENTRY_PANEL_ID} .oy-entry-btn.arm:hover{background:#0f766e}
      #${ENTRY_PANEL_ID} .oy-entry-btn.armed{background:#dc2626;border-color:#b91c1c;color:#fff;animation:oyEntryPulse 1.4s infinite}
      #${ENTRY_PANEL_ID} .oy-entry-btn.kill{background:#fef2f2;border-color:#fca5a5;color:#991b1b}
      #${ENTRY_PANEL_ID} .oy-entry-btn.kill:hover{background:#fee2e2}
      @keyframes oyEntryPulse{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.45)}50%{box-shadow:0 0 0 6px rgba(220,38,38,0)}}
      #${ENTRY_PANEL_ID} .oy-entry-banner{flex-shrink:0;padding:5px 12px;font-size:11px;border-bottom:1px solid#e2e8f0;font-weight:500}
      #${ENTRY_PANEL_ID} .oy-entry-banner.ok{background:#ecfdf5;color:#065f46;border-bottom-color:#a7f3d0}
      #${ENTRY_PANEL_ID} .oy-entry-banner.warn{background:#fffbeb;color:#92400e;border-bottom-color:#fde68a}
      #${ENTRY_PANEL_ID} .oy-entry-banner.err{background:#fef2f2;color:#991b1b;border-bottom-color:#fecaca}
      #${ENTRY_PANEL_ID} .oy-entry-banner.info{background:#eff6ff;color:#1e40af;border-bottom-color:#bfdbfe}
      #${ENTRY_PANEL_ID} .oy-entry-tw{overflow:auto;flex:1 1 auto;min-height:150px;background:#fff}
      #${ENTRY_PANEL_ID} table{width:100%;min-width:1200px;table-layout:fixed;border-collapse:collapse;font-size:11px;color:#1e293b}
      #${ENTRY_PANEL_ID} thead th{position:sticky;top:0;z-index:2;background:#f8fafc;color:#475569;padding:6px 4px;border-bottom:1px solid#cbd5e1;text-align:center;white-space:nowrap;font-weight:500;overflow:hidden;text-overflow:ellipsis}
      #${ENTRY_PANEL_ID} tbody td{padding:5px 4px;border-bottom:1px solid#e2e8f0;vertical-align:middle;text-align:center;font-weight:400}
      #${ENTRY_PANEL_ID} tbody tr:nth-child(odd){background:#ffffff}
      #${ENTRY_PANEL_ID} tbody tr:nth-child(even){background:#f1f5f9}
      #${ENTRY_PANEL_ID} tbody tr:hover{background:#dbeafe;box-shadow:inset 0 1px 0#93c5fd,inset 0 -1px 0#93c5fd}
      #${ENTRY_PANEL_ID} tbody tr.oy-entry-row-off{opacity:.5}
      #${ENTRY_PANEL_ID} tbody tr.oy-entry-row-ready{background:#ecfdf5!important}
      #${ENTRY_PANEL_ID} tbody tr.oy-entry-row-ready:hover{background:#d1fae5!important}
      #${ENTRY_PANEL_ID} .oy-entry-rbtn{background:#fff;color:#334155;border:1px solid#cbd5e1;border-radius:6px;padding:3px 7px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:400;display:inline-flex;align-items:center;gap:3px}
      #${ENTRY_PANEL_ID} .oy-entry-rbtn:hover{background:#f1f5f9;border-color:#94a3b8}
      #${ENTRY_PANEL_ID} .oy-entry-rbtn.fire{background:#fff7ed;color:#c2410c;border-color:#fdba74;font-weight:500}
      #${ENTRY_PANEL_ID} .oy-entry-rbtn.fire:hover{background:#ffedd5}
      #${ENTRY_PANEL_ID} .oy-entry-val{font-variant-numeric:tabular-nums;direction:ltr;display:inline-block}
      #${ENTRY_PANEL_ID} .oy-entry-ready{color:#059669;font-weight:700}
      #${ENTRY_PANEL_ID} .oy-entry-waiting{color:#dc2626;font-weight:600}
      #${ENTRY_PANEL_ID} .oy-entry-log-wrap{flex-shrink:0;border-top:1px solid#cbd5e1;background:#f8fafc;max-height:120px;overflow:auto}
      #${ENTRY_PANEL_ID} .oy-entry-log-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 12px;background:#f1f5f9;border-bottom:1px solid#e2e8f0;font-size:10.5px;color:#334155;position:sticky;top:0;z-index:1}
      #${ENTRY_PANEL_ID} .oy-entry-log-items{padding:4px 12px;font-size:10.5px;color:#334155;line-height:1.6}
      #${ENTRY_PANEL_ID} .oy-entry-res-b{position:absolute;left:16px;right:16px;bottom:0;height:6px;cursor:ns-resize;z-index:20}
      #${ENTRY_PANEL_ID} .oy-entry-res-r{position:absolute;top:36px;right:0;bottom:14px;width:6px;cursor:ew-resize;z-index:20}
      #${ENTRY_PANEL_ID} .oy-entry-res-br{position:absolute;right:0;bottom:0;width:15px;height:15px;cursor:nwse-resize;z-index:22}
      #${ENTRY_PANEL_ID} .oy-entry-res-br::after{content:'';position:absolute;right:3px;bottom:3px;width:8px;height:8px;border-right:2px solid#94a3b8;border-bottom:2px solid#94a3b8;border-bottom-right-radius:2px}
    `;
    document.head.appendChild(st);
  }

  // ایجاد و نمایش پنجره
  function entryEnsurePanel() {
    entryInjectStyle();
    let p = document.getElementById(ENTRY_PANEL_ID);
    if (p) return p;
    
    p = document.createElement('div');
    p.id = ENTRY_PANEL_ID;
    
    const savedRect = entryLoadRect();
    if (savedRect) {
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.max(720, Math.min(vw - 12, Number(savedRect.width) || 1280));
      const h = savedRect.height ? Math.max(320, Math.min(vh - 16, Number(savedRect.height))) : 0;
      const l = Math.max(6, Math.min(vw - 120, Number.isFinite(Number(savedRect.left)) ? Number(savedRect.left) : 20));
      const t = Math.max(6, Math.min(vh - 60, Number.isFinite(Number(savedRect.top)) ? Number(savedRect.top) : 48));
      p.style.left = l + 'px';
      p.style.top = t + 'px';
      p.style.width = w + 'px';
      if (h > 0) p.style.height = h + 'px';
    }
    
    p.innerHTML = `
      <div class="oy-entry-hdr" id="oyEntryHdr">
        <div class="oy-entry-title">⚡ ماتریس ورود خودکار آپشن‌یار <span class="oy-entry-ver">v1.0</span></div>
        <span class="oy-entry-api" id="oyEntryApiDot"><i class="oy-entry-dot"></i><span id="oyEntryApiTxt">در حال بررسی…</span></span>
        <span id="oyEntryClock" class="oy-entry-clock">--:--:--</span>
        <div class="oy-entry-hbtns">
          <button type="button" class="oy-entry-hbtn" id="oyEntryMinBtn" title="جمع/باز کردن">_</button>
          <button type="button" class="oy-entry-hbtn" id="oyEntryCloseBtn" title="بستن">✕</button>
        </div>
      </div>
      <div class="oy-entry-body">
        <div class="oy-entry-ctrl">
          <button type="button" class="oy-entry-btn arm" id="oyEntryArmBtn">🔒 مسلح‌سازی</button>
          <button type="button" class="oy-entry-btn kill" id="oyEntryKillBtn">🛑 توقف فوری</button>
          <button type="button" class="oy-entry-btn" id="oyEntryAddBtn">➕ افزودن موقعیت</button>
          <button type="button" class="oy-entry-btn" id="oyEntryReconBtn" title="تطبیق با بازار">🔄 تطبیق</button>
        </div>
        <div class="oy-entry-banner" id="oyEntryBanner" style="display:none"></div>
        <div class="oy-entry-tw">
          <table>
            <colgroup>
              <col style="width:36px">
              <col style="width:200px">
              <col style="width:60px">
              <col style="width:110px">
              <col style="width:100px">
              <col style="width:110px">
              <col style="width:100px">
              <col style="width:280px">
              <col style="width:140px">
            </colgroup>
            <thead>
              <tr>
                <th><input type="checkbox" id="oyEntryCheckAll" title="فعال/غیرفعال همه"></th>
                <th>استراتژی</th>
                <th>ست</th>
                <th>هدف سربسری (ریال)</th>
                <th>هدف سود ماهانه (%)</th>
                <th>سربسری فعلی (ریال)</th>
                <th>سود فعلی (%)</th>
                <th>ساق‌ها</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody id="oyEntryBody"></tbody>
          </table>
        </div>
        <div class="oy-entry-log-wrap">
          <div class="oy-entry-log-hdr">
            <span>📋 گزارش</span>
            <button type="button" class="oy-entry-btn" id="oyEntryLogClear" style="font-size:10px;padding:1px 6px">پاک کن</button>
          </div>
          <div class="oy-entry-log-items" id="oyEntryLog"></div>
        </div>
      </div>
      <div class="oy-entry-res oy-entry-res-b" data-res="b"></div>
      <div class="oy-entry-res oy-entry-res-r" data-res="r"></div>
      <div class="oy-entry-res oy-entry-res-br" data-res="br"></div>
    `;
    
    document.body.appendChild(p);
    entryBindEvents(p);
    return p;
  }

  // اتصال رویدادها
  function entryBindEvents(p) {
    // دکمه‌های هدر
    p.querySelector('#oyEntryMinBtn').addEventListener('click', () => {
      entryState.minimized = !entryState.minimized;
      p.classList.toggle('oy-entry-min', entryState.minimized);
    });
    
    p.querySelector('#oyEntryCloseBtn').addEventListener('click', () => {
      entryDisarm('بستن پنجره', 'info');
      entryState.open = false;
      p.remove();
    });
    
    // مسلح‌سازی
    p.querySelector('#oyEntryArmBtn').addEventListener('click', () => {
      if (entryState.armed) {
        entryDisarm('غیرمسلح توسط کاربر', 'info');
        entryRenderUI();
        return;
      }
      
      const activeRows = entryState.rows.filter(r => r.enabled && r.status !== 'done');
      if (!activeRows.length) {
        entrySetBanner('warn', 'هیچ موقعیت فعالی برای بررسی وجود ندارد');
        return;
      }
      
      if (!confirm('⚡ مسلح‌سازی ماتریس ورود خودکار\n\n' + fa(activeRows.length) + ' موقعیت فعال در حال بررسی قرار می‌گیرد.\n\nآیا ادامه می‌دهید؟')) {
        return;
      }
      
      entryArm();
      entryRenderUI();
    });
    
    // توقف فوری
    p.querySelector('#oyEntryKillBtn').addEventListener('click', () => {
      entryDisarm('🛑 توقف اضطراری توسط کاربر', 'err');
      entryRenderUI();
    });
    
    // افزودن دستی
    p.querySelector('#oyEntryAddBtn').addEventListener('click', () => {
      alert('افزودن دستی موقعیت فعلاً غیرفعال است.\nلطفاً از تب اسکن فرصت استفاده کنید.');
    });
    
    // تطبیق
    p.querySelector('#oyEntryReconBtn').addEventListener('click', async () => {
      entrySetBanner('info', 'در حال دریافت قیمت‌های جدید...');
      if (OY.entryResolveIds) await OY.entryResolveIds();
      entryState.rows.forEach(r => entryUpdateRow(r));
      entrySetBanner('ok', 'قیمت‌ها بروزرسانی شد');
      entryRenderRows();
    });
    
    // پاک کردن لاگ
    p.querySelector('#oyEntryLogClear').addEventListener('click', () => {
      entryState.logs = [];
      entryRenderLog();
    });
    
    // Drag
    const hdr = p.querySelector('#oyEntryHdr');
    let drag = null;
    hdr.addEventListener('mousedown', (e) => {
      if (e.target.closest('button,input')) return;
      const rc = p.getBoundingClientRect();
      drag = { dx: e.clientX - rc.left, dy: e.clientY - rc.top };
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      p.style.left = Math.max(6, Math.min(window.innerWidth - 120, e.clientX - drag.dx)) + 'px';
      p.style.top = Math.max(6, Math.min(window.innerHeight - 50, e.clientY - drag.dy)) + 'px';
    });
    window.addEventListener('mouseup', () => {
      if (drag) entrySaveRect(p);
      drag = null;
    });
    
    // Resize
    let rsz = null;
    p.querySelectorAll('.oy-entry-res').forEach((handle) => {
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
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
      if (!rsz) return;
      const dx = e.clientX - rsz.sx;
      const dy = e.clientY - rsz.sy;
      const minW = 720, minH = 320;
      if (rsz.mode.includes('r')) {
        p.style.width = Math.max(minW, rsz.width + dx) + 'px';
      }
      if (rsz.mode.includes('b')) {
        p.style.height = Math.max(minH, rsz.height + dy) + 'px';
      }
    });
    window.addEventListener('mouseup', () => {
      if (rsz) entrySaveRect(p);
      rsz = null;
    });
  }

  // تنظیم بنر
  function entrySetBanner(tone, text) {
    const el = document.getElementById('oyEntryBanner');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      return;
    }
    el.className = 'oy-entry-banner ' + (tone || 'info');
    el.textContent = text;
    el.style.display = 'block';
  }

  // رندر جدول
  function entryRenderRows() {
    const tbody = document.getElementById('oyEntryBody');
    if (!tbody) return;
    
    if (!entryState.rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="padding:20px;color:#64748b">هیچ موقعیتی اضافه نشده است. از تب اسکن فرصت موقعیت اضافه کنید.</td></tr>';
      return;
    }
    
    tbody.innerHTML = entryState.rows.map(r => {
      const trig = entryCheckTrigger(r);
      const isReady = trig.fire && r.enabled && r.status !== 'done';
      const rowClass = !r.enabled ? 'oy-entry-row-off' : (isReady ? 'oy-entry-row-ready' : '');
      
      const legsHtml = r.legs.map(l => {
        const side = l.side === 1 ? 'خرید' : 'فروش';
        const price = l.livePrem || l.limitPx || 0;
        return side + ' ' + l.symbol + ' @ ' + fa(Math.round(price));
      }).join('<br>');
      
      const beClass = trig.breakEven ? 'oy-entry-ready' : 'oy-entry-waiting';
      const mrClass = trig.monthlyRet ? 'oy-entry-ready' : 'oy-entry-waiting';
      
      return `
        <tr class="${rowClass}" data-rid="${escHtml(r.id)}">
          <td><input type="checkbox" data-act="toggle" data-rid="${escHtml(r.id)}" ${r.enabled ? 'checked' : ''}></td>
          <td style="text-align:right">${escHtml(r.name)}<br><small style="color:#64748b">${escHtml(r.stockSymbol)} ${fa(r.daysToExpiry)} روز</small></td>
          <td>${fa(r.sets)}</td>
          <td><span class="oy-entry-val">${fa(Math.round(r.targetBreakeven))}</span></td>
          <td><span class="oy-entry-val">${r.targetMonthlyReturn.toFixed(1)}%</span></td>
          <td><span class="oy-entry-val ${beClass}">${fa(Math.round(r.currentBreakeven))}</span></td>
          <td><span class="oy-entry-val ${mrClass}">${r.currentMonthlyReturn.toFixed(1)}%</span></td>
          <td style="font-size:10px;text-align:right">${legsHtml}</td>
          <td>
            <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap">
              <button type="button" class="oy-entry-rbtn fire" data-act="fire" data-rid="${escHtml(r.id)}" title="شلیک فوری">⚡</button>
              <button type="button" class="oy-entry-rbtn" data-act="del" data-rid="${escHtml(r.id)}" title="حذف">×</button>
            </div>
            ${r.statusText ? '<div style="font-size:10px;margin-top:3px;color:#64748b">' + escHtml(r.statusText) + '</div>' : ''}
          </td>
        </tr>
      `;
    }).join('');
    
    // اتصال رویدادها
    tbody.querySelectorAll('[data-act="toggle"]').forEach(el => {
      el.addEventListener('change', () => {
        const r = entryState.rows.find(x => x.id === el.getAttribute('data-rid'));
        if (r) {
          r.enabled = el.checked;
          entrySave();
          entryRenderRows();
        }
      });
    });
    
    tbody.querySelectorAll('[data-act="fire"]').forEach(el => {
      el.addEventListener('click', async () => {
        const r = entryState.rows.find(x => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        if (!confirm('⚡ شلیک فوری\n\nارسال سفارش برای «' + r.name + '» انجام شود؟')) return;
        await entryFireRow(r);
      });
    });
    
    tbody.querySelectorAll('[data-act="del"]').forEach(el => {
      el.addEventListener('click', () => {
        const r = entryState.rows.find(x => x.id === el.getAttribute('data-rid'));
        if (!r) return;
        if (!confirm('حذف موقعیت «' + r.name + '»؟')) return;
        entryRemovePosition(r.id);
        entryRenderRows();
      });
    });
  }

  // رندر لاگ
  function entryRenderLog() {
    const el = document.getElementById('oyEntryLog');
    if (!el) return;
    
    if (!entryState.logs.length) {
      el.innerHTML = '<div style="color:#94a3b8;padding:4px 0">هیچ رویدادی ثبت نشده است.</div>';
      return;
    }
    
    el.innerHTML = entryState.logs.slice(-20).reverse().map(log => {
      const time = new Date(log.ts).toLocaleTimeString('fa-IR');
      const icon = log.tone === 'ok' ? '✅' : (log.tone === 'err' ? '❌' : (log.tone === 'warn' ? '⚠' : 'ℹ'));
      return '<div>' + icon + ' ' + time + ' — ' + escHtml(log.msg) + '</div>';
    }).join('');
  }

  // رندر کلی UI
  function entryRenderUI() {
    const p = document.getElementById(ENTRY_PANEL_ID);
    if (!p) return;
    
    // دکمه مسلح‌سازی
    const armBtn = p.querySelector('#oyEntryArmBtn');
    if (armBtn) {
      if (entryState.armed) {
        armBtn.classList.add('armed');
        armBtn.classList.remove('arm');
        armBtn.innerHTML = '🔓 غیرمسلح';
      } else {
        armBtn.classList.remove('armed');
        armBtn.classList.add('arm');
        armBtn.innerHTML = '🔒 مسلح‌سازی';
      }
    }
    
    // وضعیت API
    const apiDot = p.querySelector('#oyEntryApiDot');
    const apiTxt = p.querySelector('#oyEntryApiTxt');
    if (apiDot && apiTxt) {
      if (entryState.hasAuth) {
        apiDot.classList.add('ok');
        apiTxt.textContent = 'نشست فعال';
      } else {
        apiDot.classList.remove('ok');
        apiTxt.textContent = 'نشست غیرفعال';
      }
    }
    
    // ساعت
    if (batchTehranClock && batchClockStr) {
      const ck = batchTehranClock();
      const clockEl = p.querySelector('#oyEntryClock');
      if (clockEl) {
        clockEl.textContent = batchClockStr(ck);
      }
    }
    
    entryRenderRows();
    entryRenderLog();
  }

  // شروع clock loop
  function entryStartClockLoop() {
    if (entryState.clockTimer) return;
    entryState.clockTimer = setInterval(() => {
      if (!entryState.open) {
        clearInterval(entryState.clockTimer);
        entryState.clockTimer = null;
        return;
      }
      entryRenderUI();
    }, 1000);
  }

  // باز کردن پنجره
  function entryOpen() {
    if (entryState.open) {
      const p = document.getElementById(ENTRY_PANEL_ID);
      if (p) p.style.zIndex = '2147483250';
      return;
    }
    
    entryState.open = true;
    entryEnsurePanel();
    entryRenderUI();
    entryStartClockLoop();
    entryLog('info', 'پنجره ماتریس ورود باز شد');
  }

  // Export
  Object.assign(OY, {
    entrySetBanner,
    entryRenderRows,
    entryRenderLog,
    entryRenderUI,
    entryStartClockLoop,
    entryOpen
  });
})();
