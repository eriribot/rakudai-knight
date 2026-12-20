/* =========================================================================
 * 落第骑士英雄谭 · 破军伐刀者智能终端 MONO ADV（版本由构建注入）
 * 运行环境：TavernHelper 卡内脚本（script iframe）；UI 注入 ST 宿主 document
 * 结构：破军战术微光悬浮球(自由吸附) + 桌面浮动可拖拽终端(自由停靠与缩放) + 沙箱 iframe + MVU桥接
 * v1.3.0 更新：① 添加輪盤展開動畫 ② 終端打開時隱藏輪盤入口球 ③ 移除硬編碼測試數據
 * ========================================================================= */
/*__INJECT_STATE_CONTROLLER__*/

(async function () {
  'use strict';
  const BUILD_VERSION = /*__INJECT_VERSION__*/;
  const ASTERISK_PREVIEW = /*__INJECT_ASTERISK_PREVIEW__*/;
  const ASTERISK_APP_HTML = /*__INJECT_ASTERISK_APP_HTML__*/;
  const RIKKA_ICON_SRC = /*__INJECT_RIKKA_ICON_SRC__*/;
  const RELATIONSHIP_SCORING = /*__INJECT_RELATIONSHIP_SCORING__*/;
  const CORRECTION_RULES = /*__INJECT_CORRECTION_RULES__*/;
  const CORRECTION_FORMAT = /*__INJECT_CORRECTION_FORMAT__*/;
  const supportStage = /*__INJECT_SUPPORT_STAGE__*/;
  const romanceStage = /*__INJECT_ROMANCE_STAGE__*/;

  function hostWindow() {
    try { if (window.parent && window.parent !== window && window.parent.document) return window.parent; }
    catch (_) {}
    return window;
  }
  const HW = hostWindow();
  const HD = (function(){ try { return HW.document; } catch (_) { return document; } })();
  const rakudaiMvuRuntime = scopes => window.RakudaiMvuNative.runtime(scopes);
  const prepareRakudaiNativeMvu = (data, scopes) => window.RakudaiMvuNative.prepare(data, scopes);

  const SLOT = '__RK_PHONE_SHELL__';
  try { HW[SLOT] && HW[SLOT].destroy && HW[SLOT].destroy(); } catch (_) {}

  const SS = {
    mode: 'floating', visible: false,
    host: null, iframe: null, blobUrl: null, orb: null, style: null,
    rect: null, orbPos: {x: 0, y: 0},
    disposers: [], appCallbacks: [], booted: false, mounting: null, cancelMount: null, destroyed: false, badge: 0,
    wheel: null, wheelBackdrop: null, wheelOpen: false, focusBeforeWheel: null
  };

  const LS = {
    get(k, d) { try { const v = HW.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(_) { return d; } },
    set(k, v) { try { HW.localStorage.setItem(k, JSON.stringify(v)); } catch(_) {} }
  };

  function fn(name) {
    try { if (typeof window[name] === 'function') return window[name]; } catch(_) {}
    try { if (window.TavernHelper && typeof window.TavernHelper[name] === 'function')
      return window.TavernHelper[name].bind(window.TavernHelper); } catch(_) {}
    return null;
  }

  /*__INJECT_STATE_READER__*/
  /*__INJECT_LIME_PROTOCOL__*/
  /*__INJECT_LIME_HOST__*/
  /*__INJECT_LIME_WORLDBOOK__*/
  /*__INJECT_LIME_STORY__*/
  /*__INJECT_CALENDAR_WORLDBOOK__*/
  /*__INJECT_STORY_WORLDBOOK__*/
  /*__INJECT_PLAYER_DISPLAY_STORE__*/
  /*__INJECT_PLAYER_PORTRAIT__*/

  const ORB_W = 68, ORB_H = 68;

  /*__INJECT_TERMINAL_WORLD__*/
  /*__INJECT_ASTERISK_PRESENTATION__*/

  /*__INJECT_LAYOUT__*/
  /*__INJECT_ATLAS_HOST__*/

  /* 样式注入 */
  const css = /*__INJECT_STYLES__*/;


  function buildDom() {
    SS.style = HD.createElement('style');
    SS.style.textContent = css;
    HD.head.appendChild(SS.style);

    SS.orb = HD.createElement('div');
    SS.orb.id = 'rk-orb';
    SS.orb.title = '点击展开操作轮盘；拖动可移动入口';
    SS.orb.setAttribute('role', 'button');
    SS.orb.setAttribute('tabindex', '0');
    SS.orb.setAttribute('aria-label', '打开终端操作轮盘');
    SS.orb.setAttribute('aria-expanded', 'false');
    SS.orb.setAttribute('aria-controls', 'rk-wheel');
    SS.orb.setAttribute('aria-haspopup', 'menu');
    SS.orb.innerHTML = "<div class=\"crest\"><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\" aria-hidden=\"true\" class=\"mono-aperture\" fill=\"currentColor\"><polygon points=\"16.63,1.47 28.58,8.37 21.71,16.16 19.95,11.31\"/><polygon points=\"28.90,9.28 28.90,23.08 18.72,21.03 22.03,17.07\"/><polygon points=\"28.27,23.81 16.32,30.71 13.00,20.87 18.09,21.76\"/><polygon points=\"15.37,30.53 3.42,23.63 10.29,15.84 12.05,20.69\"/><polygon points=\"3.10,22.72 3.10,8.92 13.28,10.97 9.97,14.93\"/><polygon points=\"3.73,8.19 15.68,1.29 19.00,11.13 13.91,10.24\"/></svg><span>操作</span></div><span class=\"b\"></span><span class=\"tip\" aria-hidden=\"true\"></span>";
    HD.body.appendChild(SS.orb);

    const op = LS.get('rk:orb', null), vp = viewport();
    const ox = op ? op.x : vp.x + vp.w - ORB_W - 16;
    const oy = op ? op.y : vp.y + Math.round(vp.h * 0.45);
    placeOrb(clampOrb(ox, oy));

    SS.host = HD.createElement('section');
    SS.host.id = 'rk-shell';
    SS.host.setAttribute('role', 'region');
    SS.host.setAttribute('aria-label', '破军战术终端');
    SS.host.innerHTML = `
      <div class="bar">
        <span class="crest-label"><svg xmlns="http://www.w3.org/2000/svg" class="" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="1" width="1" height="1"/><rect x="4" y="1" width="1" height="1"/><rect x="5" y="1" width="1" height="1"/><rect x="6" y="1" width="1" height="1"/><rect x="7" y="1" width="1" height="1"/><rect x="8" y="1" width="1" height="1"/><rect x="9" y="1" width="1" height="1"/><rect x="10" y="1" width="1" height="1"/><rect x="11" y="1" width="1" height="1"/><rect x="12" y="1" width="1" height="1"/><rect x="3" y="2" width="1" height="1"/><rect x="4" y="2" width="1" height="1"/><rect x="5" y="2" width="1" height="1"/><rect x="6" y="2" width="1" height="1"/><rect x="7" y="2" width="1" height="1"/><rect x="8" y="2" width="1" height="1"/><rect x="9" y="2" width="1" height="1"/><rect x="10" y="2" width="1" height="1"/><rect x="11" y="2" width="1" height="1"/><rect x="12" y="2" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/><rect x="4" y="3" width="1" height="1"/><rect x="11" y="3" width="1" height="1"/><rect x="12" y="3" width="1" height="1"/><rect x="3" y="4" width="1" height="1"/><rect x="4" y="4" width="1" height="1"/><rect x="11" y="4" width="1" height="1"/><rect x="12" y="4" width="1" height="1"/><rect x="3" y="5" width="1" height="1"/><rect x="4" y="5" width="1" height="1"/><rect x="7" y="5" width="1" height="1"/><rect x="8" y="5" width="1" height="1"/><rect x="11" y="5" width="1" height="1"/><rect x="12" y="5" width="1" height="1"/><rect x="3" y="6" width="1" height="1"/><rect x="4" y="6" width="1" height="1"/><rect x="7" y="6" width="1" height="1"/><rect x="8" y="6" width="1" height="1"/><rect x="11" y="6" width="1" height="1"/><rect x="12" y="6" width="1" height="1"/><rect x="3" y="7" width="1" height="1"/><rect x="4" y="7" width="1" height="1"/><rect x="7" y="7" width="1" height="1"/><rect x="8" y="7" width="1" height="1"/><rect x="11" y="7" width="1" height="1"/><rect x="12" y="7" width="1" height="1"/><rect x="3" y="8" width="1" height="1"/><rect x="4" y="8" width="1" height="1"/><rect x="7" y="8" width="1" height="1"/><rect x="8" y="8" width="1" height="1"/><rect x="11" y="8" width="1" height="1"/><rect x="12" y="8" width="1" height="1"/><rect x="3" y="9" width="1" height="1"/><rect x="4" y="9" width="1" height="1"/><rect x="11" y="9" width="1" height="1"/><rect x="12" y="9" width="1" height="1"/><rect x="4" y="10" width="1" height="1"/><rect x="5" y="10" width="1" height="1"/><rect x="10" y="10" width="1" height="1"/><rect x="11" y="10" width="1" height="1"/><rect x="4" y="11" width="1" height="1"/><rect x="5" y="11" width="1" height="1"/><rect x="10" y="11" width="1" height="1"/><rect x="11" y="11" width="1" height="1"/><rect x="5" y="12" width="1" height="1"/><rect x="6" y="12" width="1" height="1"/><rect x="9" y="12" width="1" height="1"/><rect x="10" y="12" width="1" height="1"/><rect x="6" y="13" width="1" height="1"/><rect x="7" y="13" width="1" height="1"/><rect x="8" y="13" width="1" height="1"/><rect x="9" y="13" width="1" height="1"/><rect x="7" y="14" width="1" height="1"/><rect x="8" y="14" width="1" height="1"/></svg> 破军 · 便携终端</span>
        <div class="bar-handle"></div>
        <button type="button" data-a="atlas" aria-haspopup="dialog" aria-expanded="false">地图</button>
        <button data-a="min" title="收起">—</button>
        <button data-a="x" title="关闭">×</button>
      </div>
      <div class="terminal-appearance"><label>外观 <select data-terminal-appearance aria-label="终端外观"><option value="auto">跟随本局</option><option value="rakudai">落第 · 黑白 ADV</option><option value="asterisk">学战 · 六花科技</option></select></label><span data-terminal-world></span></div>
      <div class="rsz" aria-hidden="true"></div>
    `;
    HD.body.appendChild(SS.host);
    SS.host.querySelector('[data-terminal-appearance]').addEventListener('change', event => setTerminalAppearance(event.target.value));
    buildWheel();
  }


  /*__INJECT_WHEEL__*/

  function bindDrag() {
    const bar = SS.host.querySelector('.bar');
    const rsz = SS.host.querySelector('.rsz');
    let st = null;

    function down(e, kind) {
      if (SS.mode === 'drawer') return;
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      try { e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId); } catch(_) {}
      st = { kind, sx: e.clientX, sy: e.clientY, r: { ...SS.rect } };
      SS.host.classList.add('busy');
    }

    function move(e) {
      if (!st) return;
      const dx = e.clientX - st.sx, dy = e.clientY - st.sy, vp = viewport();
      HW.requestAnimationFrame(() => {
        if (!st) return;
        if (st.kind === 'drag') {
          applyRect(clampRect({ ...st.r, x: st.r.x + dx, y: st.r.y + dy }, vp));
        } else {
          applyRect(clampRect({ ...st.r, w: st.r.w + dx, h: st.r.h + dy }, vp));
        }
      });
    }

    function up() {
      if (!st) return;
      st = null;
      SS.host.classList.remove('busy');
      LS.set('rk:rect', SS.rect);
    }

    bar.addEventListener('pointerdown', e => down(e, 'drag'));
    rsz.addEventListener('pointerdown', e => down(e, 'rsz'));
    HD.addEventListener('pointermove', move);
    HD.addEventListener('pointerup', up);
    HD.addEventListener('pointercancel', up);

    SS.disposers.push(() => {
      HD.removeEventListener('pointermove', move);
      HD.removeEventListener('pointerup', up);
      HD.removeEventListener('pointercancel', up);
    });

    /* 悬浮球拖拽与吸边 */
    let ost = null, moved = false;
    SS.orb.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      try { SS.orb.setPointerCapture && SS.orb.setPointerCapture(e.pointerId); } catch(_) {}
      ost = { sx: e.clientX, sy: e.clientY, x: SS.orbPos.x, y: SS.orbPos.y };
      moved = false;
    });

    SS.orb.addEventListener('pointermove', e => {
      if (!ost) return;
      const dx = e.clientX - ost.sx, dy = e.clientY - ost.sy;
      if (!moved && Math.hypot(dx, dy) > 8) moved = true;
      if (moved) placeOrb(clampOrb(ost.x + dx, ost.y + dy));
    });

    SS.orb.addEventListener('pointerup', e => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (!ost) return;
      if (moved) {
        placeOrb(clampOrb(SS.orbPos.x, SS.orbPos.y));
        LS.set('rk:orb', { x: SS.orbPos.x, y: SS.orbPos.y });
      } else {
        clearOrbTip();
      }
      ost = null;
    });

    SS.orb.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      if (!moved) toggleWheel();
      moved = false;
    });
    SS.orb.addEventListener('pointercancel', () => { ost = null; moved = true; });
  }

  function toggle() { SS.visible ? hide() : show(); }

  async function show() {
    if (SS.destroyed) return;
    syncTerminalPresentation();
    closeWheel(false);
    clearOrbTip();
    setMode(preferDrawer() ? 'drawer' : 'floating');
    SS.host.classList.add('on');
    SS.visible = true;
    SS.orb.style.visibility = 'hidden';
    if (!ASTERISK_PREVIEW) refreshStatePanel();
    if (!SS.booted) await mountPhone();
    if (!SS.destroyed && SS.visible) {
      emit({ type: 'show', reset: true, retainDisplay: true });
      clearInterval(readTimer);
      // 代码直写变量不一定产生 MVU 事件；只在终端展开时核对已保存数据。
      readTimer = setInterval(() => emit({ type: 'poll' }), 1000);
    }
  }

  function hide() {
    SS.atlas?.close(false);
    closeWheel(false);
    SS.host.classList.remove('on');
    SS.visible = false;
    clearInterval(readTimer);
    SS.orb.style.visibility = '';
    try { SS.orb.focus({ preventScroll: true }); } catch (_) {}
  }

  /* 内嵌 HTML 解码与沙箱加载 */
  function embeddedPhoneHtml() {
    return SS.businessWorld === 'asterisk' ? ASTERISK_APP_HTML : /*__INJECT_APP_HTML__*/;
  }

  async function mountVia(html, mode) {
    if (SS.destroyed) throw new Error('终端已销毁，已取消挂载');
    const f = HD.createElement('iframe');
    f.setAttribute('title', SS.businessWorld === 'asterisk' ? '学战终端' : SS.businessWorld === 'rakudai' ? '落第终端' : '终端 · 等待开局');
    SS.host.appendChild(f);
    SS.iframe = f;
    try {
      await new Promise((res, rej) => {
        let settled = false;
        let timeout;
        const finish = error => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          f.onload = null;
          if (SS.cancelMount === cancel) SS.cancelMount = null;
          error ? rej(error) : res();
        };
        const cancel = () => finish(new Error('终端已销毁，已取消挂载'));
        SS.cancelMount = cancel;
        timeout = setTimeout(() => finish(new Error(mode + ' 超时')), mode === 'blob' ? 3000 : 5000);
        f.onload = () => finish();
        try {
          if (mode === 'blob') {
            SS.blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
            f.src = SS.blobUrl;
          } else {
            f.srcdoc = html;
          }
        } catch (error) {
          finish(error);
        }
      });
      if (SS.destroyed || SS.iframe !== f) throw new Error('终端已销毁或挂载已失效');
      const boot = f.contentWindow && f.contentWindow.RKBoot;
      if (typeof boot !== 'function') throw new Error('RKBoot 缺失（' + mode + '）');
      applyIframeAppearance();
      await boot(makeBridge());
    } catch(e) {
      try { f.remove(); } catch(_) {}
      if (SS.iframe === f) SS.iframe = null;
      if (mode === 'blob' && SS.blobUrl) { try { HW.URL.revokeObjectURL(SS.blobUrl); } catch(_) {} SS.blobUrl = null; }
      throw e;
    }
  }

  async function mountPhone() {
    if (SS.booted || SS.destroyed) return;
    if (SS.mounting) return SS.mounting;
    SS.mounting = (async () => {
      const html = embeddedPhoneHtml();
      try {
        try { await mountVia(html, 'srcdoc'); }
        catch (e1) { if (SS.destroyed) return; await mountVia(html, 'blob'); }
        if (!SS.destroyed) SS.booted = true;
      } catch (e) {
        if (SS.destroyed) return;
        console.error('[Hagun-Mono-Terminal] Mount failed:', e);
        showOrbTip('终端未能加载', '收起后再次打开可重试；请查看浏览器控制台。');
      } finally { SS.mounting = null; }
    })();
    return SS.mounting;
  }

  /* 桥接对象 (Bridge) */
  function subscribeAppUpdate(callback) {
    updateCbs.push(callback);
    SS.appCallbacks.push(callback);
    return () => {
      const index = updateCbs.indexOf(callback);
      if (index >= 0) updateCbs.splice(index, 1);
    };
  }
  let terminalStateReader = null;
  let generationPending = false;
  let limeNativeStarting = false;
  function readSnapshot() {
    if (!terminalStateReader) terminalStateReader = createTerminalStateReader((...args) => {
      const read = fn('getChatMessages');
      if (!read) throw new Error('酒馆助手的消息读取接口尚未就绪');
      return read(...args);
    }, () => {
      const st = HW.SillyTavern || window.SillyTavern;
      return st && typeof st.getContext === 'function' ? st.getContext() : null;
    });
    return terminalStateReader({ generating: generationPending });
  }

  let limeWorldbookReader = null;
  const limeCharacterAliases = /*__INJECT_LIME_CHARACTER_ALIASES__*/;
  function readLimeCharacterLore(name) {
    if (!fn('getCharWorldbookNames') || !fn('getWorldbook')) throw new Error('人物世界书读取接口尚未就绪');
    if (!limeWorldbookReader) limeWorldbookReader = createLimeWorldbookReader({
      getCharWorldbookNames: fn('getCharWorldbookNames'), getWorldbook: fn('getWorldbook'),
      getContext: () => { const st = HW.SillyTavern || window.SillyTavern; return st && st.getContext(); },
      aliases: limeCharacterAliases,
    });
    return limeWorldbookReader.read(name);
  }
  function injectLimePrompt(content, id) {
    const inject = fn('injectPrompts'); if (!inject) throw new Error('酒馆助手提示注入接口尚未就绪');
    return inject([{ id, role: 'system', position: 'in_chat', depth: 0, should_scan: false, content }], { once: false });
  }
  const limeHost = createLimeHostService({
    getContext: () => {
      const st = HW.SillyTavern || window.SillyTavern;
      return st && typeof st.getContext === 'function' ? st.getContext() : null;
    },
    getMessages: (...args) => {
      const read = fn('getChatMessages');
      if (!read) throw new Error('酒馆助手的消息读取接口尚未就绪');
      return read(...args);
    },
    getSnapshot: readSnapshot,
    isGenerating: () => generationPending || limeNativeStarting,
    isDestroyed: () => SS.destroyed,
    protocol: createLimeChatProtocol(), supportStage, romanceStage,
    generate: config => { const get = fn('generate'); if (!get) throw new Error('酒馆助手生成接口尚未就绪'); return get(config); },
    setMessages: (...args) => { const set = fn('setChatMessages'); if (!set) throw new Error('酒馆助手消息写入接口尚未就绪'); return set(...args); },
    injectPrompt: injectLimePrompt,
    stopGeneration: id => { const stop = fn('stopGenerationById'); if (stop) return stop(id); },
    getCharacterLore: name => {
      for (const method of ['generate', 'injectPrompts', 'setChatMessages', 'stopGenerationById', 'getCharWorldbookNames', 'getWorldbook']) {
        if (!fn(method)) throw new Error('附带通讯缺少酒馆助手接口：' + method);
      }
      return readLimeCharacterLore(name);
    },
    onSaved: () => emit({ type: 'LIME_ATTACHED', retainDisplay: true }),
  });
  const limeStory = createLimeStoryPersonaService({
    getSnapshot: readSnapshot,
    getContext: () => { const st = HW.SillyTavern || window.SillyTavern; return st && st.getContext(); },
    getRecords: () => { const current = limeHost.read(); return createLimeChatProtocol().readLimeThreads(current.messages, { ...current, generating: generationPending }); },
    getCharacterLore: readLimeCharacterLore,
    injectPrompt: injectLimePrompt,
    isDestroyed: () => SS.destroyed,
  });

  let playerBubbleBinder = null;
  const playerPortrait = createPlayerPortraitService({
    storage: {
      getItem: key => HW.localStorage.getItem(key),
      setItem: (key, value) => HW.localStorage.setItem(key, value),
      removeItem: key => HW.localStorage.removeItem(key)
    },
    getContext: () => {
      const st = HW.SillyTavern || window.SillyTavern;
      return st && typeof st.getContext === 'function' ? st.getContext() : null;
    },
    getSnapshot: readSnapshot,
    reservedNames: /*__INJECT_PORTRAIT_RESERVED_NAMES__*/,
    onChange: snapshot => {
      emit({ type: 'player-portrait' });
      try { HW.dispatchEvent(new HW.CustomEvent('rk:player-portrait-changed', { detail: { scope: snapshot.scope, revision: snapshot.revision } })); } catch (_) {}
    }
  });
  function requirePortraitOwner() {
    if (SS.destroyed) throw new Error('终端已关闭，请重新打开后设置头像。');
  }
  const portraitBridge = Object.freeze({
    get: () => { requirePortraitOwner(); return playerPortrait.get(); },
    saveAvatar: (expected, values) => { requirePortraitOwner(); return playerPortrait.saveAvatar(expected, values); },
    saveAliases: (expected, values) => { requirePortraitOwner(); return playerPortrait.saveAliases(expected, values); },
    clearAliases: expected => { requirePortraitOwner(); return playerPortrait.clearAliases(expected); },
    resolve: name => { requirePortraitOwner(); return playerPortrait.resolve(name); }
  });

  // 只读当前角色主世界书；日历资料不进入本局变量或剧情注入。
  let calendarWorldbookReader = null;
  async function readCalendarWorldbook() {
    if (SS.destroyed) throw new Error('终端已关闭，请重新打开后查看剧情。');
    if (!calendarWorldbookReader) calendarWorldbookReader = createCalendarWorldbookReader({
      getCharWorldbookNames: fn('getCharWorldbookNames'),
      getWorldbook: fn('getWorldbook'),
      getContext: () => {
        const st = HW.SillyTavern || window.SillyTavern;
        return st && typeof st.getContext === 'function' ? st.getContext() : null;
      }
    });
    const result = await calendarWorldbookReader.read();
    if (SS.destroyed) throw new Error('终端已关闭，请重新打开后查看剧情。');
    return result;
  }

  const updateCbs = [];
  let readTimer;
  let rosterEditRevision = 0;
  let rosterEditBusy = false;
  function emit(ev) {
    syncTerminalPresentation();
    if (ASTERISK_PREVIEW) {
      updateCbs.slice().forEach(cb => cb(ev));
      return;
    }
    if (ev?.reset && !['show', 'correction-applied'].includes(ev.type)) { rosterEditRevision++; correctionHostReset(ev.type); }
    const redraw = ['CHAT_CHANGED', 'MESSAGE_RECEIVED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED',
      'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_DELETED',
      'CHARACTER_FIRST_MESSAGE_SELECTED', 'story-turn'].includes(ev?.type);
    playerBubbleBinder?.refresh(redraw);
    updateCbs.forEach(cb => { try { cb(ev); } catch(_) {} });
  }

  function rosterSnapshotKey(state) {
    return JSON.stringify(Object.fromEntries(['系统', '场景', '玩家', '人际'].map(key => [key, state[key]])));
  }
  async function editRoster(name, action, hidden, expectedSource, expectedState) {
    if (rosterEditBusy) throw new Error('正在保存终端操作，请稍候。');
    if (SS.destroyed || generationPending) throw new Error('生成期间只能查看名册，请在变量更新完成后操作。');
    const controller = window.RakudaiStateController;
    if (!controller?.capabilities?.scheduleAndRoster || typeof controller?.setRosterHidden !== 'function') throw new Error('请更新包含日程与名册功能的终端状态控制器。');
    if (action === 'delete' && (!controller?.capabilities?.rosterPermanentRemoval || typeof controller?.deleteRosterPerson !== 'function')) {
      throw new Error('请更新支持永久移除的终端状态控制器。');
    }
    const revision = rosterEditRevision;
    const snapshot = readSnapshot();
    if (snapshot.pending || JSON.stringify(snapshot.source) !== JSON.stringify(expectedSource) ||
        rosterSnapshotKey(snapshot.state) !== expectedState) throw new Error('名册来源或变量已变化，请刷新后再操作。');
    rosterEditBusy = true;
    try {
      const captured = await controller.capture({ messageId: snapshot.source.messageId, scope: 'roster' });
      const latest = readSnapshot();
      if (SS.destroyed || generationPending || revision !== rosterEditRevision ||
          latest.pending || JSON.stringify(latest.source) !== JSON.stringify(expectedSource) ||
          rosterSnapshotKey(latest.state) !== expectedState ||
          rosterSnapshotKey(captured.state) !== expectedState) throw new Error('当前分支已变化，未修改名册，请重新读取。');
      if (action === 'delete') await controller.deleteRosterPerson(captured.token, name);
      else await controller.setRosterHidden(captured.token, name, hidden);
      terminalStateReader?.clear();
      emit({ type: 'roster-updated', reset: true, retainDisplay: true });
    } finally { rosterEditBusy = false; }
  }
  function setRosterHidden(name, hidden, expectedSource, expectedState) {
    return editRoster(name, 'visibility', hidden, expectedSource, expectedState);
  }
  function deleteRosterPerson(name, expectedSource, expectedState) {
    return editRoster(name, 'delete', undefined, expectedSource, expectedState);
  }

  let playerEditBusy = false;
  async function editPlayerProfile(request, expectedSource, expectedState) {
    if (playerEditBusy) throw new Error('正在保存个人资料，请稍候。');
    const controller = window.RakudaiStateController;
    if (!controller?.capabilities?.ocPlayerEditing || typeof controller.editPlayerProfile !== 'function') throw new Error('请更新支持 OC 资料编辑的终端状态控制器。');
    const revision = rosterEditRevision;
    const edit = structuredClone(request);
    function assertWritable() {
      if (SS.destroyed || generationPending || limeNativeStarting || correctionMainBusy() || correctionJob || correctionAutoTurn) throw new Error('请等待当前回复与副校正保存完成，再编辑个人资料。');
      const snapshot = readSnapshot();
      if (revision !== rosterEditRevision || snapshot.pending || !expectedSource ||
          JSON.stringify(snapshot.source) !== JSON.stringify(expectedSource) ||
          rosterSnapshotKey(snapshot.state) !== expectedState) throw new Error('楼层、回复页或个人资料已变化，请重新读取后编辑。');
      return snapshot;
    }
    const snapshot = assertWritable();
    playerEditBusy = true;
    try {
      const captured = await controller.capture({ messageId: snapshot.source.messageId, scope: 'player-profile' });
      assertWritable();
      if (rosterSnapshotKey(captured.state) !== expectedState) throw new Error('个人资料已更新，请重新读取后编辑。');
      // current() 的异步边界后再同步检查，生成刚开始时也不能落笔。
      await controller.editPlayerProfile(captured.token, edit, assertWritable);
      terminalStateReader?.clear();
      emit({ type: 'player-profile-updated', reset: true, retainDisplay: true });
    } finally { playerEditBusy = false; }
  }

  /*__INJECT_CORRECTION__*/

  // 通知挂在酒馆宿主上，终端是否展开不影响状态；关闭通知也不会取消后台任务。
  function installHostCorrectionNotice() {
    const notice = HD.createElement('section');
    notice.id = 'rk-correction-notice'; notice.hidden = true;
    notice.setAttribute('aria-label', 'MVU 保存与副 API 处理通知');
    notice.innerHTML = '<span class="rk-notice-glyph" aria-hidden="true"></span><div class="rk-notice-copy">' +
      '<strong data-notice-stage></strong><p data-notice-message role="status" aria-live="polite" aria-atomic="true"></p>' +
      '<small data-notice-attempt></small><div class="rk-notice-actions">' +
      '<button type="button" data-notice-retry hidden>重试本轮</button><button type="button" data-notice-cancel hidden>取消处理</button>' +
      '<button type="button" data-notice-settings>设置</button></div></div>' +
      '<button type="button" data-notice-close aria-label="隐藏这条通知（不取消处理）" title="仅隐藏通知，不取消处理">×</button>';
    HD.body.appendChild(notice);
    const title = notice.querySelector('[data-notice-stage]'), message = notice.querySelector('[data-notice-message]');
    const attempt = notice.querySelector('[data-notice-attempt]'), retry = notice.querySelector('[data-notice-retry]');
    const cancel = notice.querySelector('[data-notice-cancel]'), settings = notice.querySelector('[data-notice-settings]');
    const stages = { waiting: '等待本轮保存', reading: '读取本轮', requesting: '请求模型', retrying: '等待重试',
      applying: '保存 MVU', verifying: '回读核对', applied: '已保存', unchanged: '无需更改', failed: '处理失败',
      cancelled: '已取消', preview: '预览待确认' };
    const activeStages = ['waiting', 'reading', 'requesting', 'retrying', 'applying', 'verifying'];
    let latest = null, countdown = null, hideTimer = null, signature = '', dismissed = false, busy = false, action = 0;
    const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    function paint() {
      if (SS.destroyed) return;
      const state = latest?.state || 'inactive', active = activeStages.includes(state);
      const primary = latest?.scope === 'main';
      const visibleStage = stages[state] || (primary && state === 'ready' ? '已保存' : null);
      notice.hidden = dismissed || !visibleStage;
      notice.setAttribute('data-state', state); notice.setAttribute('data-active', String(active));
      const stage = primary && state === 'failed' ? '保存未确认' : (visibleStage || '状态更新');
      text(title, (primary ? 'MVU 主保存 · ' : '副 API · ') + stage);
      // 模型和接口返回的内容只能作为纯文本显示，不能进入宿主 HTML。
      text(message, latest?.message || '正在处理本轮内容…');
      const notes = [];
      if (!primary && Number.isFinite(latest?.attempt) && latest.attempt > 0) notes.push('尝试 ' + latest.attempt +
        (Number.isFinite(latest.maxAttempts) && latest.maxAttempts > 0 ? '/' + latest.maxAttempts : ''));
      if (state === 'retrying' && Number.isFinite(latest?.retryAt)) {
        const seconds = Math.max(0, Math.ceil((latest.retryAt - Date.now()) / 1000));
        notes.push(seconds > 0 ? seconds + ' 秒后重试' : '即将重试');
      }
      text(attempt, notes.join(' · '));
      retry.hidden = !latest?.canRetry; retry.disabled = busy || active;
      cancel.hidden = !active; settings.textContent = state === 'preview' ? '查看预览' : '设置';
    }
    function refresh() {
      latest = getCorrectionStatus();
      const next = JSON.stringify([latest.scope, latest.mainSave, latest.state, latest.message, latest.attempt, latest.retryAt, latest.canRetry]);
      if (next !== signature) {
        signature = next; dismissed = false; clearTimeout(hideTimer);
        // 成功与取消短暂提示后收起；错误与待确认预览保留，直到处理或手动关闭。
        if (['applied', 'unchanged', 'cancelled'].includes(latest.state) || (latest.scope === 'main' && latest.state === 'ready')) hideTimer = setTimeout(() => {
          dismissed = true; paint();
        }, 5000);
      }
      clearInterval(countdown); countdown = null;
      if (latest.state === 'retrying' && Number.isFinite(latest.retryAt)) countdown = setInterval(paint, 1000);
      paint();
    }
    async function openSettings(result) {
      const expectedDraft = correctionDraft;
      // show() 会懒加载 iframe；必须等 RKBoot 完成订阅、设置页渲染后再交付同一份预览。
      await openPhoneApp('settings');
      if (SS.destroyed || !SS.booted || !SS.visible) return;
      // 挂载期间可能换轮、取消或生成另一份预览；旧结果不能重新启用应用按钮。
      if (result?.count > 0 && expectedDraft && correctionDraft === expectedDraft && getCorrectionStatus().state === 'preview') {
        emit({ type: 'correction-preview', result });
      }
    }
    settings.onclick = () => { openSettings().catch(() => {}); };
    notice.querySelector('[data-notice-close]').onclick = () => { dismissed = true; paint(); };
    cancel.onclick = () => { action++; busy = false; cancelCorrection(); refresh(); };
    retry.onclick = async () => {
      if (busy || !latest?.canRetry) return;
      const token = ++action; busy = true; paint();
      try {
        const result = await retryCorrection();
        if (SS.destroyed || token !== action) return;
        // 手动重试仍需用户检查补丁；自动任务自己完成写入，通知不重复调用 apply。
        if (result && result.automatic !== true && typeof result.patch === 'string' && Number.isFinite(result.count)) {
          await openSettings(result);
        }
        refresh();
      } catch (error) {
        if (SS.destroyed || token !== action) return;
        refresh();
        if (!['failed', 'cancelled'].includes(latest?.state)) {
          latest = { state: 'failed', message: error?.message || '重试未能启动，请在设置中核对本轮状态。' };
          dismissed = false; paint();
        }
      } finally { if (token === action) { busy = false; paint(); } }
    };
    const onUpdate = event => { if (event?.type === 'correction-status') refresh(); };
    updateCbs.push(onUpdate); refresh();
    SS.disposers.push(() => {
      action++; clearInterval(countdown); clearTimeout(hideTimer);
      const index = updateCbs.indexOf(onUpdate); if (index !== -1) updateCbs.splice(index, 1);
      notice.remove();
    });
  }

  let tournamentWriting = false;
  const tournamentSnapshotKey = /*__INJECT_TOURNAMENT_SNAPSHOT_KEY__*/;
  async function writeTournament(request, expectedSource, expectedState) {
    if (SS.destroyed) throw new Error('终端已关闭，请重新打开后保存。');
    if (tournamentWriting) throw new Error('正在保存赛事记录，请稍候。');
    if (generationPending || correctionMainBusy()) throw new Error('正在等待主回复与 MVU 保存完成，请稍后登记。');
    const service = stateService();
    if (service.capabilities?.tournament !== 'T01' || service.capabilities?.tournamentEngine !== 'T02' || typeof service.tournamentAction !== 'function') throw new Error('请更新包含 T02 日期结算的终端状态控制器。');
    const revision = rosterEditRevision, snapshot = readSnapshot();
    const isExpected = current => !current.pending && JSON.stringify(current.source) === JSON.stringify(expectedSource) &&
      tournamentSnapshotKey(current.state) === expectedState;
    if (!isExpected(snapshot)) throw new Error('赛事记录、剧情日期、玩家身份或聊天来源已变化，请刷新后再保存。');
    tournamentWriting = true;
    try {
      // 赛程由剧情日期和玩家身份派生；日期推进后不得用旧表单保存。
      const captured = await service.capture({ messageId: snapshot.source.messageId, scope: request.action.includes('National') ? 'national' : request.action === 'upsertQualification' ? 'qualification' : 'tournament' });
      if (SS.destroyed || generationPending || correctionMainBusy() || revision !== rosterEditRevision ||
          !isExpected(readSnapshot()) || tournamentSnapshotKey(captured.state) !== expectedState) {
        throw new Error('当前分支或赛事记录已变化，尚未保存；请重新读取。');
      }
      const result = await service.tournamentAction(captured.token, request);
      terminalStateReader?.clear();
      emit({ type: 'tournament' });
      return result;
    } finally { tournamentWriting = false; }
  }

  // 学战章段与落第面板共用状态事务；这里只提供目录可用性与宿主临写守卫。
  const asteriskStoryTokens = new WeakMap();
  let asteriskStoryReader = null, asteriskStoryWriting = false;
  function asteriskStoryService() {
    const service = stateService();
    if (service.capabilities?.asteriskStory !== 'A01') throw new Error('请更新支持学战章节操作的终端状态控制器。');
    return service;
  }
  function assertAsteriskStoryWritable(record) {
    if (SS.destroyed || generationPending || limeNativeStarting || correctionMainBusy() || correctionJob || correctionAutoTurn) throw new Error('请等待当前回复与变量保存完成，再操作剧情章节。');
    const snapshot = readSnapshot();
    if (snapshot.pending || snapshot.state?.系统?.作品 !== 'asterisk' || snapshot.state.系统.开局状态 !== '已建档') throw new Error('请先完成本局学战建档，再操作剧情章节。');
    if (record && (record.revision !== rosterEditRevision || JSON.stringify(snapshot.source) !== record.sourceKey ||
        JSON.stringify(snapshot.state) !== record.stateKey)) throw new Error('聊天、回复页或剧情状态已变化，请重新读取章节。');
    if (record?.worldbook) {
      const getNames = fn('getCharWorldbookNames'), binding = getNames?.('current');
      if (binding?.then || binding?.primary !== record.worldbook) throw new Error('角色主世界书绑定已变化，请重新读取章节。');
    }
    return snapshot;
  }
  async function readAsteriskStoryCatalogue(service) {
    if (!asteriskStoryReader) asteriskStoryReader = createRakudaiWorldbookReader({
      getCharWorldbookNames: fn('getCharWorldbookNames'), getWorldbook: fn('getWorldbook'),
    });
    let timer;
    try {
      return await Promise.race([
        asteriskStoryReader.list(1, service.asteriskCatalogue.flatMap(volume => volume.chapters), { orderBase: 200 }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('读取剧情目录超过 8 秒，请检查世界书后重试。')), 8000); }),
      ]);
    } finally { clearTimeout(timer); }
  }
  async function readAsteriskStory() {
    const snapshot = assertAsteriskStoryWritable(), service = asteriskStoryService();
    const record = { revision: rosterEditRevision, sourceKey: JSON.stringify(snapshot.source), stateKey: JSON.stringify(snapshot.state) };
    const [captured, catalogue] = await Promise.all([
      service.capture({ messageId: snapshot.source.messageId, scope: 'story' }), readAsteriskStoryCatalogue(service),
    ]);
    record.worldbook = catalogue.worldbook;
    assertAsteriskStoryWritable(record);
    asteriskStoryTokens.set(captured.token, { ...record, state: captured.state, service });
    return { ...captured, source: structuredClone(snapshot.source), ...catalogue };
  }
  async function transitionAsteriskStory(token, request) {
    const record = asteriskStoryTokens.get(token);
    if (!record) throw new Error('章节操作凭据已失效，请重新读取。');
    if (asteriskStoryWriting) throw new Error('正在保存章节，请勿重复操作。');
    assertAsteriskStoryWritable(record);
    const edit = structuredClone(request);
    asteriskStoryWriting = true;
    try {
      // 世界书可能在表单打开后改动；提交前重读，不能进入缺失、重复或仍自动触发的条目。
      const catalogue = await readAsteriskStoryCatalogue(record.service);
      assertAsteriskStoryWritable(record);
      if (catalogue.worldbook !== record.worldbook) throw new Error('角色主世界书绑定已变化，请重新读取章节。');
      const chapters = catalogue.chapters, current = chapters.findIndex(chapter => chapter.key === record.state.场景.当前章);
      const target = edit.action === 'jump' ? chapters.find(chapter => chapter.key === edit.chapter) : edit.action === 'next' ? chapters[current + 1] : chapters[current];
      if (!target?.available) throw new Error(target?.reason || '目标章节不在当前可用剧情目录中。');
      const result = await record.service.transition(token, edit, () => assertAsteriskStoryWritable(record));
      asteriskStoryTokens.delete(token);
      terminalStateReader?.clear(); emit({ type: 'story-turn', reset: true });
      return result;
    } finally { asteriskStoryWriting = false; }
  }

  function makeBridge() {
    const appearance = { get: () => appearancePreference, set: setTerminalAppearance };
    function plotService() {
      if (SS.destroyed) throw new Error('终端已关闭，请重新打开后查看剧情。');
      if (!terminalBusinessIsSelected()) throw new Error('请先完成本局作品建档，再查看剧情注入。');
      const service = HW.__RK_PLOT_V3__;
      if (!service || service.version !== '3.0.0' || typeof service.preview !== 'function' || typeof service.getStatus !== 'function' || typeof service.setEnabled !== 'function') throw new Error('请导入并启用新版卷章剧情注入器。');
      return service;
    }
    // ponytail: 设置沿用同一份本机配置，业务操作仍检查当前 MVU。
    const settings = ASTERISK_PREVIEW ? {} : {
      playerPortrait: portraitBridge,
      mountSaveCompatibility,
      worldbookCalendar: { read: readCalendarWorldbook },
      plot: { getStatus: () => plotService().getStatus(), preview: () => plotService().preview(),
        setEnabled: enabled => plotService().setEnabled(enabled) },
      correction: { getConfig: getCorrectionConfig, saveConfig: saveCorrectionConfig,
        getStatus: getCorrectionStatus, getContext: getCorrectionInput, fetchModels: fetchCorrectionModels,
        request: sharedBusinessAction(() => requestCorrection()), retry: sharedBusinessAction(retryCorrection),
        apply: sharedBusinessAction(applyCorrection), cancel: cancelCorrection }
    };
    if (ASTERISK_PREVIEW || !terminalBusinessIsRakudai()) return {
      appearance, world: SS.businessWorld, ...settings,
      ...(!ASTERISK_PREVIEW && SS.businessWorld === 'asterisk' ? { story: { read: readAsteriskStory, transition: transitionAsteriskStory } } : {}),
      version: BUILD_VERSION + (ASTERISK_PREVIEW ? ' · 外观预览' : ''),
      getSnapshot: async () => readSnapshot(), getStat: async () => readSnapshot().state,
      relationshipRules: RELATIONSHIP_SCORING, supportStage, romanceStage,
      onUpdate: subscribeAppUpdate,
      ui: { close: hide, openWheel() { hide(); toggleWheel(true); }, recenter,
        openStoryControls() { SS.iframe?.contentWindow?.openApp?.('calendar'); } },
      notify() {}, setOrbBadge() {}
    };
    return {
      appearance, world: SS.businessWorld, ...settings,
      version: BUILD_VERSION,
      dorm: async (active, source) => {
        assertRakudaiBusiness();
        if (SS.destroyed || generationPending || correctionMainBusy() || readSnapshot().pending) throw new Error('请等待当前回复保存后再切换宿舍。');
        const saved = await stateService().capture({ messageId: source?.messageId, scope: 'dorm' });
        assertRakudaiBusiness();
        if (!source || SS.destroyed || generationPending || correctionMainBusy() || readSnapshot().pending || JSON.stringify(readSnapshot().source) !== JSON.stringify(source)) throw new Error('聊天或回复页已变化，请刷新后重试。');
        await stateService().setDorm(saved.token, active);
        terminalStateReader?.clear(); emit({ type: 'dorm' });
      },
      relationshipRules: RELATIONSHIP_SCORING,
      get mvuRuntimeMode() { return rakudaiMvuRuntime([window, HW]).mode; },
      get contactBaselineVersion() { return (HW.__RK_MVU_GUARD_V4__ || window.__RK_MVU_GUARD_V4__)?.contactBaseline || null; },
      growthRules: window.RakudaiStateController?.growthRules,
      tournament: {
        snapshotKey: tournamentSnapshotKey,
        view: state => stateService().tournamentView(state),
        nationalView: state => stateService().nationalTournamentView(state),
        action: businessAction(writeTournament),
        opponents: (state, options) => stateService().tournamentOpponents(state, options),
        participant: (state, options) => stateService().tournamentParticipant(state, options)
      },
      supportStage,
      romanceStage,
      getSnapshot: async () => readSnapshot(),
      getStat: async () => readSnapshot().state,
      lime: { read: businessAction(() => limeHost.read()), send: businessAction(request => limeHost.send(request)) },
      setRosterHidden: businessAction(setRosterHidden),
      deleteRosterPerson: businessAction(deleteRosterPerson),
      editPlayerProfile: businessAction(editPlayerProfile),
      onUpdate: subscribeAppUpdate,
      setOrbBadge: (n) => {
        const b = SS.orb && SS.orb.querySelector('.b');
        if (!b) return;
        SS.badge = n | 0;
        b.textContent = SS.badge > 99 ? '99+' : String(SS.badge);
        b.style.display = SS.badge > 0 ? 'block' : 'none';
      },
      notify: (p) => {
        p = p || {};
        if (!p.title && !p.body) { clearOrbTip(); return; }
        if (SS.visible) return;
        showOrbTip(p.title, p.body);
      },
      ui: {
        close: hide,
        recenter: () => recenter(),
        openStoryControls: () => { if (statePanel) { statePanel.open = true; refreshStatePanel(); } }
      }
    };
  }

  /* 宿主事件监听 */
  function wireEvents() {
    const eon = fn('eventOn');
    if (!eon) return;
    const TE = window.tavern_events || {};
    let nativeStart = null;
    function safeOn(ev, cb) {
      try { const r = eon(ev, cb); r && r.stop && SS.disposers.push(() => r.stop()); } catch(_) {}
    }
    // 模板先展开世界书，再对最终发送副本的号池提示按当前 MVU 日期做门禁。
    const makeLast = fn('eventMakeLast'), removeListener = fn('eventRemoveListener');
    const filterPool = request => {
      let state = null;
      try {
        const snapshot = readSnapshot(), source = snapshot.source, target = snapshot.targetSource;
        if (source && target && source.messageId === target.messageId && source.swipeId === target.swipeId) state = snapshot.state;
      } catch (_) { /* 日期无法确认时关闭程序号池提示。 */ }
      if (!terminalBusinessIsRakudai(state)) return;
      filterTournamentPoolPrompt(request?.messages, state);
      // Only paired native story generation receives persisted side communications.
      // Auxiliary LIME / opening / correction requests keep their own prompt contract.
      if (generationPending && !limeHost.isBusy()) {
        try { createLimeChatProtocol().applyNarrativePrompt(request?.messages, limeHost.narrativeContext()); }
        catch (error) { console.warn('[LIME] 附带通讯上下文未读取：', error.message); }
      }
    };
    const armPool = () => TE.CHAT_COMPLETION_SETTINGS_READY && makeLast && removeListener && makeLast(TE.CHAT_COMPLETION_SETTINGS_READY, filterPool);
    if (TE.CHAT_COMPLETION_SETTINGS_READY && makeLast && removeListener) {
      armPool(); SS.disposers.push(() => removeListener(TE.CHAT_COMPLETION_SETTINGS_READY, filterPool));
    } else console.warn('[号池日期门禁] 未注册：需要 CHAT_COMPLETION_SETTINGS_READY、eventMakeLast 和 eventRemoveListener。');

    wireAutomaticCorrection(safeOn, TE);
    // 纯显示重绘只修补头像，不使 MVU 来源或终端编辑草稿失效。
    if (TE.CHARACTER_MESSAGE_RENDERED) safeOn(TE.CHARACTER_MESSAGE_RENDERED, () => {
      playerBubbleBinder?.refresh(true);
    });

    // ST 8172dcd 的 START/AFTER 参数键值一致；Helper 380be3c 只发 AFTER('normal', {}, false)。
    // 先记录原生开始，不取消正在保存的主轮；助手请求不能消费这份原生开始记录。
    if (TE.GENERATION_STARTED) safeOn(TE.GENERATION_STARTED, async (type, options = {}, dryRun = false) => {
      if (!terminalBusinessIsSelected()) return;
      armPool();
      if (dryRun || options?.dryRun || ![undefined, null, '', 'normal', 'continue', 'regenerate', 'swipe'].includes(type)) return;
      const ctx = correctionContext();
      if (ctx && options && Object.keys(options).length) {
        limeHost.cancel();
        limeStory.cancel();
        limeNativeStarting = true;
        nativeStart = { type, options: { ...options }, chat: ctx.chat, chatKey: correctionChatKey() };
        // Native ST awaits START before scanning world info and constructing the request.
        // Explicit profiles for recent contacts cannot rely on names injected only at final settings.
        terminalStateReader?.clear();
        try {
          if (terminalBusinessIsRakudai()) {
            const prepared = await limeStory.prepare();
            if (prepared.skipped.length) console.warn('[LIME] 本轮人物提示部分沿用普通世界书：', prepared.skipped);
          }
        }
        catch (error) { console.warn('[LIME] 正文联络人物词条未启用：', error.message); }
      }
    });
    // 仅配对成功的原生主生成进入保存门禁；新回复的 MVU 仍由框架独立结算。
    if (TE.GENERATION_AFTER_COMMANDS) safeOn(TE.GENERATION_AFTER_COMMANDS, (type, options = {}, dryRun = false) => {
      if (!terminalBusinessIsSelected()) return;
      armPool();
      if (dryRun || options?.dryRun || ![undefined, null, '', 'normal', 'continue', 'regenerate', 'swipe'].includes(type)) return;
      if (!nativeStart || nativeStart.type !== type || nativeStart.chat !== correctionContext()?.chat || nativeStart.chatKey !== correctionChatKey() ||
          !options || Object.keys(options).length !== Object.keys(nativeStart.options).length ||
          !Object.keys(nativeStart.options).every(key => Object.hasOwn(options, key) && Object.is(options[key], nativeStart.options[key]))) return;
      nativeStart = null;
      limeNativeStarting = false;
      try { readSnapshot(); } catch (_) {}
      generationPending = true;
      try { readSnapshot(); } catch (_) {}
      emit({ type: 'generation-start', reset: true, retainDisplay: true });
      startAutomaticCorrection();
    });
    // 删楼层、切 swipe、编辑消息都使原显示失效；生成中也不能保留被回退的回复。
    for (const name of ['CHAT_CHANGED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_DELETED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'MESSAGE_RECEIVED', 'CHARACTER_FIRST_MESSAGE_SELECTED']) {
      if (TE[name]) safeOn(TE[name], async () => {
        limeHost.cancel();
        limeStory.cancel();
        if (terminalBusinessIsRakudai() && (name === 'MESSAGE_DELETED' || name === 'MESSAGE_SWIPE_DELETED')) {
          try { await limeHost.rebindOwners(); }
          catch (error) { console.warn('[LIME] 附属记录归属未修复：', error.message); }
        }
        const clearDisplay = ['CHAT_CHANGED', 'CHARACTER_FIRST_MESSAGE_SELECTED', 'MESSAGE_EDITED',
          'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_DELETED'].includes(name);
        if (clearDisplay) terminalStateReader?.clear();
        // 重 roll 的删除/切页事件不提前解除生成写锁。
        if (name === 'CHAT_CHANGED' || name === 'CHARACTER_FIRST_MESSAGE_SELECTED') { generationPending = false; limeNativeStarting = false; nativeStart = null; }
        // Witness existing attachment owners even when the phone is closed.
        if (terminalBusinessIsRakudai() && (name === 'CHAT_CHANGED' || name === 'CHARACTER_FIRST_MESSAGE_SELECTED')) {
          try { limeHost.read(); } catch (_) { /* MVU may not be ready until the next source update. */ }
        }
        emit({ type: name, reset: true, retainDisplay: !clearDisplay });
      });
    }
    for (const name of ['GENERATION_ENDED', 'GENERATION_STOPPED']) {
      if (TE[name]) safeOn(TE[name], messageCount => {
        // Helper 按请求 ID 停止首楼建议时也发宿主 STOP；不能中断真实剧情轮。
        if (name === 'GENERATION_STOPPED' && typeof messageCount === 'string' && /^(?:rk-opening:|rk-lime:)/.test(messageCount)) return;
        nativeStart = null;
        limeStory.cancel();
        limeNativeStarting = false;
        generationPending = false;
        if (terminalBusinessIsSelected()) endAutomaticCorrection(name === 'GENERATION_STOPPED', messageCount);
        emit({ type: 'story-turn', retainDisplay: true });
      });
    }
  }

  function onResize() {
    SS.atlas?.fit();
    if (SS.visible) setMode(preferDrawer() ? 'drawer' : 'floating');
    placeOrb(clampOrb(SS.orbPos.x, SS.orbPos.y));
    placeOrbTip();
    placeWheel();
  }

  function destroy() {
    if (SS.destroyed) return;
    limeHost.cancel();
    limeStory.cancel();
    limeNativeStarting = false;
    SS.destroyed = true;
    playerBubbleBinder?.destroy(); playerBubbleBinder = null;
    if (SS.cancelMount) SS.cancelMount();
    clearInterval(readTimer);
    terminalStateReader?.clear(); terminalStateReader = null; generationPending = false;
    disposeStatePanel();
    updateCbs.length = 0;
    try { SS.wheel && SS.wheel.remove(); SS.wheelBackdrop && SS.wheelBackdrop.remove(); } catch (_) {}
    try { if (HW.RKTacticalToggle === toggle) delete HW.RKTacticalToggle; } catch (_) {}
    while (SS.disposers.length) { try { SS.disposers.pop()(); } catch(_) {} }
    try { HW.removeEventListener('resize', onResize); } catch(_) {}
    try { SS.iframe && SS.iframe.remove(); } catch(_) {}
    try { SS.host && SS.host.remove(); } catch(_) {}
    try { SS.orb && SS.orb.remove(); } catch(_) {}
    try { SS.style && SS.style.remove(); } catch(_) {}
    try { SS.blobUrl && HW.URL.revokeObjectURL(SS.blobUrl); } catch(_) {}
    try { delete HW[SLOT]; } catch(_) {}
  }

  /*__INJECT_STATE_PANEL__*/
  /*__INJECT_SAVE_COMPAT__*/

  buildDom();
  SS.atlas = installTerminalAtlas(/*__INJECT_ATLAS_DATA__*/);
  syncTerminalPresentation();
  if (!ASTERISK_PREVIEW) { installHostCorrectionNotice(); buildStatePanel(); }
  bindDrag();
  if (!ASTERISK_PREVIEW) {
    wireEvents();
    try { limeHost.read(); } catch (_) { /* First-message MVU may still be initializing. */ }
    playerBubbleBinder = createPlayerBubbleBinder({ host: HW, document: HD, service: playerPortrait,
      getMessageWorld: node => {
        const id = node.closest('.mes')?.getAttribute('mesid');
        return readMessageWorld(fn('getChatMessages'), /^\d+$/.test(id || '') ? Number(id) : null);
      },
      css: /*__INJECT_PLAYER_BUBBLE_CSS__*/ });
  }
  function portraitStorageChanged(event) {
    if (typeof event.key === 'string' && event.key.startsWith('rk:oc:portrait:v1:')) emit({ type: 'player-portrait' });
  }
  HW.addEventListener('storage', portraitStorageChanged);
  SS.disposers.push(() => HW.removeEventListener('storage', portraitStorageChanged));
  const portraitChanged = () => emit({ type: 'player-portrait' });
  HW.addEventListener('rk:player-portrait-changed', portraitChanged);
  SS.disposers.push(() => HW.removeEventListener('rk:player-portrait-changed', portraitChanged));
  if (!ASTERISK_PREVIEW) window.RakudaiMvuNative.install(window, { acceptState: state => terminalBusinessIsSelected(state) }).then(marker => {
    if (SS.destroyed) marker.destroy?.();
    else if (marker.state === 'failed') console.warn('[落第 MVU 原生兼容] ' + marker.message);
  });
  SS.disposers.push(() => window.__RK_MVU_NATIVE_N01__?.destroy?.());

  SS.host.querySelector('[data-a="x"]').onclick = hide;
  SS.host.querySelector('[data-a="min"]').onclick = hide;
  HW.addEventListener('resize', onResize);
  window.addEventListener('pagehide', destroy);
  SS.disposers.push(() => window.removeEventListener('pagehide', destroy));
  if (HW.visualViewport) {
    HW.visualViewport.addEventListener('resize', onResize);
    HW.visualViewport.addEventListener('scroll', onResize);
    SS.disposers.push(() => {
      HW.visualViewport.removeEventListener('resize', onResize);
      HW.visualViewport.removeEventListener('scroll', onResize);
    });
  }

  HW[SLOT] = { destroy, show, hide, toggle, recenter, toggleWheel, openApp: openPhoneApp, version: BUILD_VERSION,
    playerPortrait: Object.freeze({ get: portraitBridge.get, resolve: portraitBridge.resolve }) };
  try { HW.RKTacticalToggle = toggle; } catch(_) {}

  console.info('[Hagun-Blazer-Terminal] initialized');
})();
