// Only read a few active MVU slots when the map is open. A copied row is not
// another sighting. Moving the player to a known pin does not move an NPC.
function recentAtlasPositions(current, chat, world, identity, normalize) {
  const state = current?.state, scene = state?.场景;
  const list = scene?.近期位置;
  if (current?.pending || !world || !Array.isArray(list) || !list.length || typeof scene.时间 !== 'string' ||
      !scene.时间.trim() || !normalize(scene.地点)) return [];
  const now = String(scene.时间).normalize('NFKC');
  const day = value => {
    const m = value.match(/(\d{4})\s*[-年/.]\s*(\d{1,2})\s*[-月/.]\s*(\d{1,2})/u);
    return m && [+m[1], +m[2], +m[3]].join('-');
  };
  const minute = value => {
    const m = value.match(/(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/);
    return m && (+m[1] * 60 + +m[2]);
  };
  const today = day(now), clock = minute(now);
  const {recentPositionHistory, positionContinuity} = window.RakudaiMvuNative;
  const previous = recentPositionHistory(chat, current.source?.messageId, world);
  const excluded = new Set([identity(state.玩家?.姓名), '玩家', '{{user}}']);
  if (Array.isArray(state.系统?.已删除人物)) {
    for (const name of state.系统.已删除人物) excluded.add(identity(name));
  }
  const valid = [];
  for (const item of list.slice(0, 4)) {
    if (![item?.姓名, item?.地点, item?.时间].every(v => typeof v === 'string' && v.trim() && !/^(?:未知|不明|待定|待确认)$/.test(v.trim()))) continue;
    const name = item.姓名.trim(), region = item.地点.trim(), key = identity(name);
    if (!key || excluded.has(key) || state.人际?.[name]?.名册隐藏 === true) continue;
    excluded.add(key);
    const time = item.时间.normalize('NFKC'), stamp = minute(time);
    if (time !== now && (!today || day(time) !== today || stamp === null || clock === null || stamp > clock)) continue;
    const {expired, together} = positionContinuity(item, previous, identity, normalize);
    if (!expired) valid.push({name, region, here:together && normalize(region) === normalize(scene.地点)});
  }
  return valid;
}

/* The map is a single modal on the host document, shared by both phone skins. */
function installTerminalAtlas(data) {
  let session = null;
  const trigger = SS.host.querySelector('[data-a="atlas"]');
  const places = Object.entries(data.places);
  const nameKey = name => typeof name === 'string' ? name.normalize('NFKC').replace(/[\s·・•‧∙⋅]/gu, '') : '';
  const portraits = new Map();
  for (const [world, catalog] of Object.entries(data.portraits)) {
    for (const [name, id] of Object.entries(catalog.names)) {
      portraits.set(nameKey(name), {key:world + ':' + id, avatar:catalog.pictures[id]});
    }
  }
  const identity = name => portraits.get(nameKey(name))?.key ?? nameKey(name);
  const aliases = {
    hagun_main:['破军学园','破军学园本部'], hagun_dorm_1:['第一宿舍','405室'],
    hagun_gate:['破军学园正门','破军校门'], wangan_dome:['湾岸巨蛋','七星剑武祭会场'],
    seido:['星导馆学园','星导馆'], fountain:['喷泉庭院','星导馆喷泉前'],
    rewolfe:['雷渥夫黑学园'], jielong:['界龙第七学园'], arlequint:['阿勒坎特研究院'],
    'dorm-men':['星导馆男生宿舍'], 'dorm-women':['星导馆女生宿舍'],
  };
  const normalize = value => typeof value === 'string' ? value.normalize('NFKC').replace(/[\s·・/／，,。:：>—-]/gu, '') : '';
  function findPlace(world, region) {
    const text = normalize(region);
    if (!text || !world) return null;
    const segments = region.split(/[·・/／，,。:：>—-]/u).map(normalize);
    let locationId = null, length = 0, campus = null;
    for (const [id, place] of places) {
      if ((world === 'asterisk') !== (place.sheet === 'asterisk') || place.unlocated) continue;
      for (const value of [place.name, place.shortName, ...(aliases[id] || [])]) {
        const token = normalize(value?.split(' (')[0]);
        // A room inside a named campus can use the campus pin when it has no pin of its own.
        if (place.campus && token.length >= 3 && segments.includes(token)) campus = id;
        if (token.length > length && text.endsWith(token)) {
          locationId = id;
          length = token.length;
        }
      }
    }
    return locationId || campus;
  }
  function snapshot() {
    try { return readSnapshot(); }
    catch { return null; }
  }
  function owner() {
    const ctx = correctionContext();
    return JSON.stringify([ctx?.characterId, ctx?.groupId, ctx?.getCurrentChatId?.() ?? ctx?.chatId]);
  }
  function describe(current) {
    const state = current?.state;
    const world = resolveTerminalWorld(state);
    const scene = state?.场景 || {};
    const region = typeof scene.地点 === 'string' ? scene.地点.trim() : '';
    const locationId = findPlace(world, region);
    const sheet = data.places[locationId]?.sheet ||
      (world === 'asterisk' ? 'asterisk' : /大阪|七星剑武祭/.test(region) ? 'osaka' : 'tokyo');
    const names = [], lastSeen = [];
    const player = state?.玩家?.姓名?.trim?.();
    if (world && region && !current?.pending) {
      if (typeof player === 'string' && player.trim()) names.push(player.trim());
      for (const item of recentAtlasPositions(current, correctionContext()?.chat, world, identity, normalize)) {
        if (item.here) names.push(item.name);
        else {
          const placeId = findPlace(world, item.region);
          if (placeId) lastSeen.push({name:item.name, region:item.region, placeId});
        }
      }
    }
    const currentStatus = {region, time:typeof scene.时间 === 'string' ? scene.时间 : ''};
    return {world:sheet, locationId, currentStatus, names, lastSeen, player};
  }
  function withPortraits({world, locationId, currentStatus, names, player, lastSeen}) {
    const participants = names.map(name => {
      let avatar = portraits.get(nameKey(name))?.avatar;
      if (name === player) {
        try {
          const src = playerPortrait.resolve('玩家')?.src;
          if (/^data:image\/(?:webp|png|jpeg);base64,/i.test(src)) avatar = src;
        } catch { /* A saved local player photo is optional. */ }
      }
      return {name, avatar};
    });
    return {world, locationId, currentStatus, participants,
      lastSeen:lastSeen.map(item => ({...item, avatar:portraits.get(nameKey(item.name))?.avatar}))};
  }
  function post(type, payload) {
    session?.reply?.postMessage({type, payload});
  }
  function refresh(event) {
    if (!session) return;
    if (event?.type === 'CHAT_CHANGED' || session.owner !== owner()) { close(false); return; }
    if (!session.ready) return;
    const current = snapshot();
    const view = describe(current);
    const signature = JSON.stringify([view, current?.source, current?.pending]);
    if (session.signature === signature && event?.type !== 'player-portrait') return;
    session.signature = signature;
    post('atlas:state', withPortraits(view));
  }
  function requestTravel(placeId) {
    const fail = message => post('atlas:travel-result', {placeId, message});
    const place = typeof placeId === 'string' && Object.hasOwn(data.places, placeId) && data.places[placeId];
    if (!place || !session.ready) return;
    const current = snapshot();
    if (session.owner !== owner()) { close(false); return; }
    if (!terminalBusinessIsSelected(current?.state) || ASTERISK_PREVIEW) return fail('完成本局建档后即可填写目的地。');
    if (current.pending || generationPending) return fail('请等当前回复保存后再前往。');
    const destination = place.sheet === 'asterisk' ? '六花' : place.sheet === 'osaka' ? '大阪' : '东京';
    const input = HD.querySelector('#send_textarea');
    if (!input || input.disabled || input.readOnly) return fail('聊天输入框暂不可用，请稍后重试。');
    const name = place.name.replace(/\s+\((.+)\)$/u, '（$1）');
    const line = '我准备前往' + (name.startsWith(destination) ? '' : destination + '的') + name + '。';
    if (!input.value.trimEnd().endsWith(line)) {
      const next = input.value + (input.value && !input.value.endsWith('\n') ? '\n' : '') + line;
      if (input.maxLength >= 0 && next.length > input.maxLength) return fail('草稿长度超出输入框上限，请先整理草稿。');
      input.value = next;
      input.dispatchEvent(new HW.Event('input', {bubbles:true}));
    }
    close(false);
    if (SS.visible) hide();
    input.focus({preventScroll:true});
    input.setSelectionRange?.(input.value.length, input.value.length);
  }
  function receive(event) {
    if (!session || event.source !== session.frame.contentWindow || event.origin !== 'null') return;
    switch (event.data?.type) {
      case 'atlas:ready':
        if (session.ready || !event.ports[0]) return;
        session.reply = event.ports[0];
        session.ready = true;
        clearTimeout(session.timeout);
        session.status.hidden = true;
        refresh();
        break;
      case 'atlas:close': close(true); break;
      case 'atlas:request-travel': requestTravel(event.data.payload?.placeId); break;
    }
  }
  function fit() {
    if (!session) return;
    const vp = viewport();
    const full = vp.w <= 820 || vp.h <= 540 || preferDrawer();
    const w = full ? vp.w : Math.min(1440, vp.w - 48);
    const h = full ? vp.h : Math.min(960, vp.h - 48);
    const dialog = session.dialog;
    dialog.style.left = vp.x + (vp.w - w) / 2 + 'px';
    dialog.style.top = vp.y + (vp.h - h) / 2 + 'px';
    dialog.style.width = w + 'px';
    dialog.style.height = h + 'px';
  }
  function close(restore) {
    if (!session) return;
    const {dialog, timer, timeout, fromPhone} = session;
    session.reply?.close();
    session = null;
    clearInterval(timer);
    clearTimeout(timeout);
    HW.removeEventListener('message', receive);
    dialog.close();
    dialog.remove();
    trigger.setAttribute('aria-expanded','false');
    if (!restore || SS.destroyed) return;
    if (fromPhone && SS.visible) trigger.focus({preventScroll:true});
    else if (!SS.visible && !SS.wheelOpen) {
      toggleWheel(false);
      SS.wheel.querySelector('[data-app="atlas"]')?.focus({preventScroll:true});
    }
  }
  function open() {
    if (SS.destroyed || session) return;
    const fromPhone = SS.visible;
    closeWheel(false);
    const dialog = HD.createElement('dialog');
    dialog.id = 'rk-terminal-atlas';
    dialog.setAttribute('aria-label','双界地图册');
    dialog.innerHTML = '<div class="rk-atlas-bar"><button type="button" data-back></button>' +
      '<span role="status">正在读取地图…</span><button type="button" data-dismiss>收起终端</button></div>';
    const back = dialog.querySelector('[data-back]');
    back.textContent = fromPhone ? '‹ 返回手机' : '‹ 返回轮盘';
    back.onclick = () => close(true);
    dialog.querySelector('[data-dismiss]').onclick = () => {
      close(false);
      hide();
    };
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(true); });
    const frame = HD.createElement('iframe');
    frame.title = '落第与学战地图';
    frame.setAttribute('sandbox','allow-scripts');
    const status = dialog.querySelector('[role="status"]');
    session = {dialog, frame, status, owner:owner(), fromPhone, ready:false};
    HW.addEventListener('message', receive);
    HD.body.append(dialog);
    fit();
    dialog.showModal();
    trigger.setAttribute('aria-expanded','true');
    session.timeout = setTimeout(() => {status.textContent = '地图加载超时，请返回重试';}, 6000);
    if (!fromPhone) session.timer = setInterval(refresh, 1000);
    frame.srcdoc = data.html;
    dialog.append(frame);
  }
  trigger.onclick = open;
  updateCbs.push(refresh);
  SS.disposers.push(() => close(false));
  return {open, fit, close, visible:() => !!session};
}
