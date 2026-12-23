/**
 * AGY Seasonal Touches — Antigravity Runtime Adapter & Controls
 * Mounts AgySeasonalEngine onto Antigravity composer cards, tracks text length,
 * avoids colliding with official holiday-snow-overlay in winter, and provides
 * a subtle hover pill + top-edge right-click menu.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'agy.seasonalTouches.v1';
  const STYLE_ID = 'agy-seasonal-touches-style';
  const CARD_SELECTOR = '[data-testid="agent-input-box"] .surface-composer-card';
  const EDITOR_SELECTOR = '[contenteditable="true"], textarea';
  const OFFICIAL_SNOW_SEL = '[data-testid="holiday-snow-overlay"]';
  const OFFICIAL_FROST_SEL = '[data-testid="holiday-frost-overlay"]';

  const SEASON_GROUPS = [
    { key: 'spring', label: '春' },
    { key: 'summer', label: '夏' },
    { key: 'autumn', label: '秋' },
    { key: 'winter', label: '冬' },
  ];

  function normalizeState(parsed, fallback) {
    const base = fallback || { enabled: true, mode: 'auto', presetId: 'spring-sakura', updatedAt: 0 };
    const src = parsed && typeof parsed === 'object' ? parsed : {};
    return {
      enabled: src.enabled !== false,
      mode: src.mode === 'manual' ? 'manual' : 'auto',
      presetId: typeof src.presetId === 'string' && src.presetId ? src.presetId : base.presetId,
      updatedAt: Number.isFinite(src.updatedAt) && src.updatedAt > 0 ? src.updatedAt : 0,
    };
  }

  function loadState(initialState) {
    const fallback = { enabled: true, mode: 'auto', presetId: 'spring-sakura', updatedAt: 0 };
    if (initialState && typeof initialState === 'object') {
      const normalized = normalizeState(initialState, fallback);
      saveState(normalized, false);
      return normalized;
    }
    try {
      const raw = root.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      return normalizeState(JSON.parse(raw), fallback);
    } catch {
      return fallback;
    }
  }

  function saveState(state, bumpTimestamp = true) {
    if (bumpTimestamp) {
      state.updatedAt = Math.max(Date.now(), (Number(state.updatedAt) || 0) + 1);
    }
    try {
      root.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }

  function parseColorLum(str) {
    if (!str || str === 'transparent') return null;
    // Standard rgb(...) / rgba(...)
    const mRgb = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?/i);
    if (mRgb) {
      if (mRgb[4] !== undefined && Number(mRgb[4]) < 0.05) return null;
      return (0.299 * +mRgb[1] + 0.587 * +mRgb[2] + 0.114 * +mRgb[3]) / 255;
    }
    // Modern CSS color(srgb r g b / a)
    const mSrgb = str.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?/i);
    if (mSrgb) {
      if (mSrgb[4] !== undefined && Number(mSrgb[4]) < 0.05) return null;
      return 0.299 * +mSrgb[1] + 0.587 * +mSrgb[2] + 0.114 * +mSrgb[3];
    }
    return null;
  }

  function detectThemeMode(cardEl) {
    const html = document.documentElement;
    const body = document.body;

    // 1. Explicit class & dataset signals on <html> and <body> (native Antigravity, Obsidian Prism, preview.html)
    for (const el of [html, body]) {
      if (!el) continue;
      const cls = el.classList;
      const ds = el.dataset || {};
      if (
        cls.contains('light') ||
        cls.contains('theme-light') ||
        cls.contains('light-theme') ||
        cls.contains('vscode-light') ||
        ds.theme === 'light' ||
        ds.agCsTheme === 'light'
      ) {
        return 'light';
      }
      if (
        cls.contains('dark') ||
        cls.contains('theme-dark') ||
        cls.contains('dark-theme') ||
        cls.contains('vscode-dark') ||
        ds.theme === 'dark' ||
        ds.agCsTheme === 'dark'
      ) {
        return 'dark';
      }
    }

    // 2. CSS color-scheme
    for (const el of [html, body]) {
      if (!el) continue;
      const cs = (window.getComputedStyle(el).colorScheme || '').trim();
      if (cs === 'light') return 'light';
      if (cs === 'dark') return 'dark';
    }

    // 3. Computed background luminance (supports both rgb/rgba and color(srgb ...))
    for (const el of [cardEl, body, html]) {
      if (!el) continue;
      const lum = parseColorLum(window.getComputedStyle(el).backgroundColor);
      if (lum !== null) return lum > 0.55 ? 'light' : 'dark';
    }

    return window.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .agy-st-pill {
        position: absolute;
        top: -36px;
        right: 6px;
        z-index: 3;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border-radius: 9999px;
        cursor: pointer;
        user-select: none;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.06);
        color: rgba(244, 246, 250, 0.72);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 180ms ease, background-color 150ms ease, border-color 150ms ease, color 150ms ease;
      }
      .agy-st-pill.agy-st-light {
        background: rgba(255, 255, 255, 0.68);
        color: rgba(24, 28, 36, 0.66);
        border-color: rgba(15, 23, 42, 0.12);
      }
      .agy-st-pill.agy-st-visible,
      .agy-st-pill:focus-visible {
        opacity: 1;
        pointer-events: auto;
      }
      .agy-st-pill:hover {
        background: rgba(255, 255, 255, 0.13);
        border-color: rgba(255, 255, 255, 0.24);
        color: rgba(255, 255, 255, 0.96);
      }
      .agy-st-pill.agy-st-light:hover {
        background: rgba(255, 255, 255, 0.94);
        border-color: rgba(15, 23, 42, 0.2);
        color: rgba(15, 23, 42, 0.92);
      }
      .agy-st-pill.agy-st-off svg {
        opacity: 0.45;
      }
      .agy-st-pill svg {
        width: 13px;
        height: 13px;
        display: block;
      }
      .agy-st-ridge-hit {
        position: absolute;
        top: -8px;
        left: 16px;
        right: 16px;
        height: 8px;
        pointer-events: auto;
        z-index: 4;
      }
      @keyframes agy-st-pop-in {
        from { opacity: 0; transform: translateY(4px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .agy-st-popover {
        position: fixed;
        z-index: 99999;
        width: 246px;
        padding: 11px 11px 10px;
        border-radius: 14px;
        font-family: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 12px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(20, 21, 26, 0.86);
        color: rgba(244, 246, 250, 0.92);
        backdrop-filter: blur(20px) saturate(140%);
        -webkit-backdrop-filter: blur(20px) saturate(140%);
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        animation: agy-st-pop-in 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .agy-st-popover.agy-st-light {
        background: rgba(255, 255, 255, 0.88);
        color: rgba(20, 24, 32, 0.9);
        border-color: rgba(15, 23, 42, 0.1);
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.8);
      }
      .agy-st-pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 9px;
        padding: 0 2px 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      }
      .agy-st-popover.agy-st-light .agy-st-pop-head {
        border-bottom-color: rgba(15, 23, 42, 0.07);
      }
      .agy-st-pop-title {
        font-weight: 600;
        font-size: 12px;
        letter-spacing: 0.01em;
        opacity: 0.92;
      }
      .agy-st-pop-actions {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.05);
      }
      .agy-st-popover.agy-st-light .agy-st-pop-actions {
        background: rgba(15, 23, 42, 0.05);
      }
      .agy-st-mini-btn {
        border: none;
        background: transparent;
        color: inherit;
        opacity: 0.68;
        border-radius: 6px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 140ms ease, opacity 140ms ease;
      }
      .agy-st-mini-btn:hover {
        opacity: 0.96;
        background: rgba(255, 255, 255, 0.07);
      }
      .agy-st-popover.agy-st-light .agy-st-mini-btn:hover {
        background: rgba(15, 23, 42, 0.06);
      }
      .agy-st-mini-btn.active {
        opacity: 1;
        background: rgba(255, 255, 255, 0.14);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
      }
      .agy-st-popover.agy-st-light .agy-st-mini-btn.active {
        background: rgba(255, 255, 255, 0.95);
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
      }
      .agy-st-group {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 5px;
      }
      .agy-st-group-lbl {
        width: 14px;
        text-align: center;
        font-size: 11px;
        font-weight: 500;
        opacity: 0.44;
        flex-shrink: 0;
      }
      .agy-st-chips {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
        flex: 1;
      }
      .agy-st-chip {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 27px;
        padding: 0 6px;
        border: 1px solid transparent;
        background: rgba(255, 255, 255, 0.04);
        color: rgba(240, 242, 248, 0.78);
        border-radius: 8px;
        font-size: 11.5px;
        font-weight: 450;
        cursor: pointer;
        transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
      }
      .agy-st-popover.agy-st-light .agy-st-chip {
        background: rgba(15, 23, 42, 0.04);
        color: rgba(24, 28, 36, 0.76);
      }
      .agy-st-chip:hover {
        background: rgba(255, 255, 255, 0.09);
        color: rgba(255, 255, 255, 0.96);
      }
      .agy-st-popover.agy-st-light .agy-st-chip:hover {
        background: rgba(15, 23, 42, 0.08);
        color: rgba(15, 23, 42, 0.96);
      }
      .agy-st-chip.active {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.18);
        color: rgba(255, 255, 255, 0.98);
        font-weight: 500;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      }
      .agy-st-popover.agy-st-light .agy-st-chip.active {
        background: rgba(255, 255, 255, 0.96);
        border-color: rgba(15, 23, 42, 0.14);
        color: rgba(15, 23, 42, 0.96);
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
      }
      .agy-st-chip-dot {
        width: 5px;
        height: 5px;
        border-radius: 9999px;
        flex-shrink: 0;
        opacity: 0.92;
      }
    `;
    document.head.appendChild(style);
  }

  function startAgySeasonalAdapter(initialState) {
    const Engine = root.AgySeasonalEngine;
    if (!Engine) {
      console.warn('[AGY Seasonal Touches] Engine not loaded.');
      return null;
    }

    // Clean up any previous instance on hot reload
    if (root.__agySeasonalTouchesController?.destroy) {
      root.__agySeasonalTouchesController.destroy();
    }

    injectStyles();

    const state = loadState(initialState);
    const cards = new Map(); // cardEl -> entry
    let activePopover = null;
    let scanTimer = 0;
    let destroyed = false;

    const reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    function resolveEffectivePresetId() {
      if (state.mode === 'auto') {
        const season = Engine.getSeasonForDate(new Date());
        return Engine.SEASON_DEFAULT_PRESET[season] || 'winter-snow';
      }
      return state.presetId;
    }

    function setOfficialSnowMask(cardEl, mask) {
      for (const sel of [OFFICIAL_SNOW_SEL, OFFICIAL_FROST_SEL]) {
        const el = cardEl.querySelector(sel);
        if (!el) continue;
        if (mask) {
          if (el.getAttribute('data-agy-st-masked') !== '1') {
            el.setAttribute('data-agy-st-prev-vis', el.style.visibility || '');
            el.style.visibility = 'hidden';
            el.setAttribute('data-agy-st-masked', '1');
          }
        } else if (el.getAttribute('data-agy-st-masked') === '1') {
          el.style.visibility = el.getAttribute('data-agy-st-prev-vis') || '';
          el.removeAttribute('data-agy-st-prev-vis');
          el.removeAttribute('data-agy-st-masked');
        }
      }
    }

    function closePopover() {
      if (activePopover) {
        activePopover.remove();
        activePopover = null;
        for (const entry of cards.values()) {
          if (!entry.hoveringTop) entry.pill.classList.remove('agy-st-visible');
        }
      }
    }

    function refreshPopover() {
      if (!activePopover) return;
      const effectiveId = resolveEffectivePresetId();
      const SEASON_ACCENT = {
        spring: '#f4a8c4',
        summer: '#8ec8ff',
        autumn: '#f2a65a',
        winter: '#cfe4ff',
      };
      const autoBtn = activePopover.querySelector('[data-agy-st-action="auto"]');
      if (autoBtn) autoBtn.classList.toggle('active', state.mode === 'auto' && state.enabled);
      const toggleBtn = activePopover.querySelector('[data-agy-st-action="toggle"]');
      if (toggleBtn) {
        toggleBtn.classList.toggle('active', !state.enabled);
        toggleBtn.textContent = state.enabled ? '关闭' : '开启';
      }
      const chips = activePopover.querySelectorAll('[data-agy-st-preset]');
      for (const btn of chips) {
        const pid = btn.getAttribute('data-agy-st-preset');
        const season = btn.getAttribute('data-agy-st-season');
        const label = btn.getAttribute('data-agy-st-label');
        const isActive = state.enabled && effectiveId === pid;
        btn.classList.toggle('active', isActive);
        btn.textContent = '';
        if (isActive && SEASON_ACCENT[season]) {
          const dot = document.createElement('span');
          dot.className = 'agy-st-chip-dot';
          dot.style.background = SEASON_ACCENT[season];
          btn.appendChild(dot);
        }
        const textEl = document.createElement('span');
        textEl.textContent = label || '';
        btn.appendChild(textEl);
      }
    }

    function openPopover(anchorRect, cardEl) {
      closePopover();
      const themeMode = detectThemeMode(cardEl);
      const pop = document.createElement('div');
      pop.className = `agy-st-popover${themeMode === 'light' ? ' agy-st-light' : ''}`;
      pop.setAttribute('data-agy-seasonal-ui', 'popover');

      const head = document.createElement('div');
      head.className = 'agy-st-pop-head';
      const titleEl = document.createElement('span');
      titleEl.className = 'agy-st-pop-title';
      titleEl.textContent = '季节彩蛋';
      head.appendChild(titleEl);

      const actions = document.createElement('div');
      actions.className = 'agy-st-pop-actions';

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'agy-st-mini-btn';
      autoBtn.setAttribute('data-agy-st-action', 'auto');
      autoBtn.textContent = '自动';
      autoBtn.title = '按当前月份自动切换季节';
      autoBtn.onclick = () => {
        state.enabled = true;
        state.mode = 'auto';
        saveState(state);
        syncAllCards();
        refreshPopover();
      };

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'agy-st-mini-btn';
      toggleBtn.setAttribute('data-agy-st-action', 'toggle');
      toggleBtn.onclick = () => {
        state.enabled = !state.enabled;
        saveState(state);
        syncAllCards();
        closePopover();
      };

      actions.appendChild(autoBtn);
      actions.appendChild(toggleBtn);
      head.appendChild(actions);
      pop.appendChild(head);

      for (const grp of SEASON_GROUPS) {
        const row = document.createElement('div');
        row.className = 'agy-st-group';
        const lbl = document.createElement('span');
        lbl.className = 'agy-st-group-lbl';
        lbl.textContent = grp.label;
        row.appendChild(lbl);

        const chips = document.createElement('div');
        chips.className = 'agy-st-chips';
        for (const p of Engine.PRESETS.filter((x) => x.season === grp.key)) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'agy-st-chip';
          btn.setAttribute('data-agy-st-preset', p.id);
          btn.setAttribute('data-agy-st-season', grp.key);
          btn.setAttribute('data-agy-st-label', p.shortName);
          btn.title = p.desc;
          btn.onclick = () => {
            state.enabled = true;
            state.mode = 'manual';
            state.presetId = p.id;
            saveState(state);
            syncAllCards();
            refreshPopover();
          };
          chips.appendChild(btn);
        }
        row.appendChild(chips);
        pop.appendChild(row);
      }

      document.body.appendChild(pop);
      activePopover = pop;
      refreshPopover();
      const pw = pop.offsetWidth;
      const ph = pop.offsetHeight;
      const left = Math.max(12, Math.min(window.innerWidth - pw - 12, anchorRect.right - pw));
      const top = Math.max(12, anchorRect.top - ph - 8);
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    }

    function readCardTextLength(cardEl) {
      const ed = cardEl.querySelector(EDITOR_SELECTOR);
      if (!ed) return 0;
      const txt = ed.tagName === 'TEXTAREA' ? ed.value : ed.textContent || '';
      return txt.replace(/\u200B/g, '').trim().length;
    }

    const SPARKLE_ICON_SVG =
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M8 2.2v11.6M2.2 8h11.6M4.3 4.3l7.4 7.4M11.7 4.3l-7.4 7.4" opacity="0.28"/>' +
      '<path d="M8 2.4L9.2 6.8L13.6 8L9.2 9.2L8 13.6L6.8 9.2L2.4 8L6.8 6.8Z"/>' +
      '</svg>';

    function syncCard(entry) {
      const { cardEl, ctl, pill } = entry;
      const enabled = state.enabled;
      const mode = state.mode;
      const effectiveId = resolveEffectivePresetId();
      const themeMode = detectThemeMode(cardEl);
      const officialPresent = !!cardEl.querySelector(OFFICIAL_SNOW_SEL);

      const prev = entry.lastSync;
      if (
        prev &&
        prev.enabled === enabled &&
        prev.effectiveId === effectiveId &&
        prev.themeMode === themeMode &&
        prev.officialPresent === officialPresent &&
        prev.mode === mode
      ) {
        return;
      }

      const themeChanged = !prev || prev.themeMode !== themeMode;
      const wasSuppressed = !prev || !prev.enabled || (prev.effectiveId === 'winter-snow' && prev.officialPresent);
      const willSuppress = !enabled || (effectiveId === 'winter-snow' && officialPresent);
      const maskChanged = !prev || prev.officialPresent !== officialPresent || wasSuppressed !== willSuppress;
      entry.lastSync = { enabled, effectiveId, themeMode, officialPresent, mode };

      // Update circular icon button appearance & tooltip (matches official circular frosted-glass button)
      if (themeChanged) pill.classList.toggle('agy-st-light', themeMode === 'light');
      if (!prev || prev.enabled !== enabled) pill.classList.toggle('agy-st-off', !enabled);
      if (!pill.firstChild) pill.innerHTML = SPARKLE_ICON_SVG;

      let title;
      if (!enabled) {
        if (maskChanged) setOfficialSnowMask(cardEl, false);
        if (!prev || !wasSuppressed) ctl.setSuppressed(true);
        if (themeChanged) ctl.refreshTheme();
        title = '季节彩蛋（已关闭，点击开启或切换）';
      } else if (effectiveId === 'winter-snow' && officialPresent) {
        // Avoid double snow: yield to official winter snow
        if (maskChanged) setOfficialSnowMask(cardEl, false);
        if (!prev || !wasSuppressed) ctl.setSuppressed(true);
        if (themeChanged) ctl.refreshTheme();
        title = `季节彩蛋 · ${mode === 'auto' ? '自动（官方冬雪）' : '官方冬雪'}（点击切换）`;
      } else {
        // Showing Spring / Summer / Autumn (or custom Winter when official snow is absent)
        const preset = Engine.getPresetById(effectiveId);
        if (maskChanged) setOfficialSnowMask(cardEl, officialPresent);
        if (themeChanged) ctl.refreshTheme();
        if (!prev || prev.effectiveId !== effectiveId) ctl.setPreset(effectiveId);
        if (!prev || wasSuppressed) ctl.setSuppressed(false);
        title = `季节彩蛋 · ${mode === 'auto' ? '自动 · ' : ''}${preset.seasonLabel} · ${preset.name}（点击切换）`;
      }

      if (pill.title !== title) {
        pill.title = title;
        pill.setAttribute('aria-label', title);
      }
    }

    function syncAllCards() {
      for (const entry of cards.values()) syncCard(entry);
    }

    function attachCard(cardEl) {
      if (cards.has(cardEl)) return;
      const ctl = Engine.mountSeasonalLayers({
        cardEl,
        getTextLength: () => readCardTextLength(cardEl),
        getThemeMode: () => detectThemeMode(cardEl),
        presetId: resolveEffectivePresetId(),
        reducedMotion,
      });

      const topWrap = ctl.getTopWrap();

      // Right-click ridge hit area
      const ridgeHit = document.createElement('div');
      ridgeHit.className = 'agy-st-ridge-hit';
      ridgeHit.title = '右键切换季节彩蛋';
      ridgeHit.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openPopover({ right: ev.clientX + 120, top: ev.clientY }, cardEl);
      });
      topWrap.appendChild(ridgeHit);

      // Subtle hover pill button
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'agy-st-pill';
      pill.setAttribute('data-agy-seasonal-ui', 'pill');
      pill.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (activePopover) closePopover();
        else openPopover(pill.getBoundingClientRect(), cardEl);
      });
      topWrap.appendChild(pill);

      function isInsideChatHistory(el) {
        let cur = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (cur === cardEl || cur.contains(cardEl)) return false;
          const oy = window.getComputedStyle(cur).overflowY;
          if (oy === 'auto' || oy === 'scroll') return true;
          cur = cur.parentElement;
        }
        return false;
      }

      // Check whether another interactive UI / popup card (e.g. ask_question card, submit button) occupies the button spot
      function isPillSpotBlocked(r) {
        const bx = r.right - 20;
        const by = r.top - 22;
        if (bx < 0 || by < 0 || bx > window.innerWidth || by > window.innerHeight) return true;
        const stack = document.elementsFromPoint ? document.elementsFromPoint(bx, by) : [];
        for (const el of stack) {
          if (!el || el === document.body || el === document.documentElement) break;
          if (el === pill || pill.contains(el) || el === topWrap || topWrap.contains(el)) continue;
          if (el.closest?.(OFFICIAL_SNOW_SEL)) continue;
          const cs = window.getComputedStyle(el);
          if (cs.pointerEvents === 'none') continue;
          // Ignore ordinary chat messages inside the scrollable message list (unless a real button sits right under the pill)
          const isButtonLike =
            el.tagName === 'BUTTON' ||
            el.tagName === 'INPUT' ||
            el.getAttribute?.('role') === 'button' ||
            Boolean(el.closest?.('button, [role="button"]'));
          if (isButtonLike) return true;
          if (isInsideChatHistory(el)) return false;
          // Non-history sibling overlay / popup card sitting directly above the composer (e.g. ask_question card)
          const bg = cs.backgroundColor;
          const hasOpaqueBg =
            bg &&
            bg !== 'transparent' &&
            !/^rgba?\([^,]+,[^,]+,[^,]+,\s*0\)/.test(bg) &&
            !/\/\s*0(?:\.0+)?\s*\)$/.test(bg);
          if (hasOpaqueBg && !el.contains(cardEl)) {
            const er = el.getBoundingClientRect();
            if (er.width < window.innerWidth * 0.92 && er.height < window.innerHeight * 0.72) {
              return true;
            }
          }
          break;
        }
        return false;
      }

      // Hover reveal tracking: reveals along the top ridge above the composer, and yields when another UI occupies the button spot
      let hoverRaf = 0;
      let px = -1;
      let py = -1;
      const onPointerMove = (ev) => {
        if (ev.buttons !== 0 || document.hidden || activePopover) return;
        px = ev.clientX;
        py = ev.clientY;
        if (!hoverRaf) {
          hoverRaf = window.requestAnimationFrame(() => {
            hoverRaf = 0;
            if (activePopover) return;
            const r = cardEl.getBoundingClientRect();
            const inTopZone =
              r.width > 0 &&
              px >= r.left - 8 &&
              px <= r.right + 12 &&
              py >= r.top - 52 &&
              py <= r.top + 12;
            const blocked = inTopZone ? isPillSpotBlocked(r) : false;
            const show = inTopZone && !blocked;
            const entry = cards.get(cardEl);
            if (entry) entry.hoveringTop = show;
            pill.classList.toggle('agy-st-visible', show);
          });
        }
      };
      const onHideHover = () => {
        if (hoverRaf) {
          window.cancelAnimationFrame(hoverRaf);
          hoverRaf = 0;
        }
        const entry = cards.get(cardEl);
        if (entry) entry.hoveringTop = false;
        if (!activePopover) pill.classList.remove('agy-st-visible');
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('blur', onHideHover);
      document.documentElement.addEventListener('pointerleave', onHideHover);

      // Text length & typing/send listener
      const onInput = () => {
        ctl.notifyTextLength(readCardTextLength(cardEl));
      };
      cardEl.addEventListener('input', onInput, true);
      cardEl.addEventListener('keyup', onInput, true);
      cardEl.addEventListener('compositionend', onInput, true);

      // Also observe text mutations inside contenteditable (for programmatic clear on send)
      const textObs = new MutationObserver(() => {
        ctl.notifyTextLength(readCardTextLength(cardEl));
      });
      const ed = cardEl.querySelector(EDITOR_SELECTOR);
      if (ed) textObs.observe(ed, { childList: true, subtree: true, characterData: true });

      const entry = {
        cardEl,
        ctl,
        pill,
        lastSync: null,
        cleanup() {
          if (hoverRaf) window.cancelAnimationFrame(hoverRaf);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('blur', onHideHover);
          document.documentElement.removeEventListener('pointerleave', onHideHover);
          cardEl.removeEventListener('input', onInput, true);
          cardEl.removeEventListener('keyup', onInput, true);
          cardEl.removeEventListener('compositionend', onInput, true);
          textObs.disconnect();
          setOfficialSnowMask(cardEl, false);
          ctl.destroy();
        },
      };

      cards.set(cardEl, entry);
      syncCard(entry);
    }

    function scanCards() {
      if (destroyed) return;
      // Remove disconnected cards
      for (const [el, entry] of cards.entries()) {
        if (!el.isConnected) {
          entry.cleanup();
          cards.delete(el);
        }
      }
      // Attach new composer cards
      const found = document.querySelectorAll(CARD_SELECTOR);
      for (const el of found) {
        attachCard(el);
      }
      syncAllCards();
    }

    function scheduleScan() {
      if (scanTimer || destroyed) return;
      scanTimer = window.setTimeout(() => {
        scanTimer = 0;
        scanCards();
      }, 220);
    }

    // Close popover on outside click or Escape
    const onDocClick = (ev) => {
      if (!activePopover) return;
      if (activePopover.contains(ev.target)) return;
      if (ev.target?.closest?.('[data-agy-seasonal-ui="pill"]')) return;
      closePopover();
    };
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') closePopover();
    };
    document.addEventListener('mousedown', onDocClick, true);
    document.addEventListener('keydown', onKeyDown, true);

    // Watch DOM for route/conversation changes & theme attribute flips
    const domObs = new MutationObserver(scheduleScan);
    domObs.observe(document.body, { childList: true, subtree: true });

    const themeObs = new MutationObserver(() => {
      for (const entry of cards.values()) {
        syncCard(entry);
      }
      if (activePopover) {
        const firstEntry = cards.values().next().value;
        const popTheme = firstEntry?.lastSync?.themeMode || detectThemeMode(null);
        activePopover.classList.toggle('agy-st-light', popTheme === 'light');
      }
    });
    const themeObsOpts = {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-ag-cs-theme'],
    };
    themeObs.observe(document.documentElement, themeObsOpts);
    if (document.body) themeObs.observe(document.body, themeObsOpts);

    scanCards();

    const controller = {
      getState: () => ({ ...state, effectivePresetId: resolveEffectivePresetId(), mountedCards: cards.size }),
      setState(patch) {
        const incoming = patch && typeof patch === 'object' ? patch : {};
        const hasExplicitTs = Number.isFinite(incoming.updatedAt) && incoming.updatedAt > 0;
        const next = normalizeState({ ...state, ...incoming }, state);
        Object.assign(state, next);
        if (hasExplicitTs) state.updatedAt = incoming.updatedAt;
        saveState(state, !hasExplicitTs);
        syncAllCards();
      },
      destroy() {
        destroyed = true;
        if (scanTimer) clearTimeout(scanTimer);
        closePopover();
        domObs.disconnect();
        themeObs.disconnect();
        document.removeEventListener('mousedown', onDocClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
        for (const entry of cards.values()) entry.cleanup();
        cards.clear();
        document.getElementById(STYLE_ID)?.remove();
        delete root.__agySeasonalTouchesController;
      },
    };

    root.__agySeasonalTouchesController = controller;
    return controller;
  }

  root.startAgySeasonalAdapter = startAgySeasonalAdapter;
})(typeof window !== 'undefined' ? window : globalThis);
