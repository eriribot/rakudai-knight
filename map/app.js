(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sheets = {...window.RAKUDAI_MAPS, asterisk:window.ASTERISK_MAP};
  const gazetteer = new Map();
  for (const [key, map] of Object.entries(sheets)) {
    for (const place of map.places) gazetteer.set(place.id, {key, place});
  }
  const series = {
    tokyo:['落第骑士英雄谭', '关东广域', 'KANTŌ'],
    campus:['落第骑士英雄谭', '破军学园', 'HAGUN ACADEMY'],
    osaka:['落第骑士英雄谭', '大阪湾岸', 'OSAKA BAY'],
    asterisk:['学战都市 Asterisk', '六花岛', 'RIKKA']
  };
  const periodNames = {day:'日景', dusk:'夕景', night:'夜景'};
  const hostStatus = {};
  const embedded = window.parent !== window;
  document.body.classList.toggle('embedded', embedded);
  const asset = path => window.__RK_ATLAS_FILES__?.[path] || path;
  let sceneWorld = null, scenePlace = null, members = [], lastSeen = [];
  let firstScene = true, browsing = false, pendingTravel = null;
  let key, selected = null, aerial = false, period = 'day', hostPeriod = null;
  let visible = [], pins = [], toastTimer;
  const camera = new AtlasCamera($('viewport'), $('plane'), (scale, zoom, resized) => {
    $('zoom').textContent = Math.round(zoom * 100) + '%';
    $('minus').disabled = zoom <= 1;
    $('plus').disabled = zoom >= 5;
    if (resized) arrangeLabels(scale);
  });

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }
  function icon(id) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#i-' + id);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }
  function command(label, action, iconName, className) {
    const button = node('button', className);
    button.type = 'button';
    if (iconName) button.append(icon(iconName));
    button.append(document.createTextNode(label));
    button.addEventListener('click', action);
    return button;
  }
  function showBook(open) {
    if (!open && $('book').contains(document.activeElement)) document.activeElement.blur();
    $('book').hidden = !open;
    $('toggle-index').setAttribute('aria-expanded', String(open));
    $('toggle-index').querySelector('span').textContent = embedded && open ? '回到地图' : '地点目录';
    document.body.classList.toggle('book-open', open);
  }
  function renderModes() {
    const group = $('modes');
    group.replaceChildren();
    function add(label, active, action, symbol) {
      const button = command(label, action, symbol);
      button.setAttribute('aria-pressed', String(active));
      group.append(button);
    }
    if (key === 'asterisk') {
      add('战术平面', !aerial, () => setAerial(false), 'map');
      add('航拍全景', aerial, () => setAerial(true), 'photo');
    } else if (key !== 'osaka') {
      add('关东广域', key === 'tokyo', () => openSheet('tokyo'));
      add('破军校内', key === 'campus', () => openSheet('campus'));
    }
  }
  function setArt() {
    const map = sheets[key];
    const art = $('map-art');
    art.alt = aerial ? '六花全岛动画远景' : map.title + '方位示意图';
    art.src = asset(aerial ? map.aerial : map.image);
    $('markers').hidden = aerial;
    $('chart-message').hidden = aerial;
    document.querySelector('.compass').hidden = aerial;
    $('sheet-name').textContent = aerial ? '全岛航拍' : map.title;
    $('chart-note').textContent = aerial ? 'TV 动画 · 六花全岛远景' :
      key === 'asterisk' ? '卷首图方位 · 学园与城区' : '剧情地点示意 · 非等比例';
    camera.compactBounds = !aerial && ({asterisk:[765,680], campus:[900,678], osaka:[950,680], tokyo:[956,678]})[key];
    camera.reset(1000, aerial ? 562.5 : 700);
    renderModes();
  }
  function setAerial(next) {
    if (next === aerial) return;
    aerial = next;
    setArt();
  }
  function openSheet(next) {
    if (!Object.hasOwn(sheets, next)) return;
    if ($('viewer').open) $('viewer').close();
    key = next;
    selected = null;
    aerial = false;
    $('detail').hidden = true;
    $('catalog').hidden = false;
    const map = sheets[key];
    const [work, title, latin] = series[key];
    document.title = title + ' · 双界地图册';
    $('cover-series').textContent = work + '  /  ' + latin;
    $('cover-title').textContent = title;
    $('cover-art').src = asset(map.cover || map.aerial);
    $('work-logo').hidden = key === 'asterisk';
    if (key !== 'asterisk') $('work-logo').src = asset('assets/atlas/rakudai/logo.webp');
    document.querySelectorAll('[data-world]').forEach(button => {
      if (button.dataset.world === (key === 'campus' ? 'tokyo' : key)) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    $('search').value = '';
    const categories = Array.from(new Set(map.places.map(p => p.category)));
    $('category').replaceChildren(new Option('全部类型',''), ...categories.map(value => new Option(value, value)));
    setArt();
    applyFilter();
    renderStatus();
  }
  function searchable(place) {
    return [place.name, place.shortName, place.summary, place.fullDesc, place.category, place.tag,
      place.region, place.bookRef, place.source, ...(place.characters || [])].filter(Boolean).join(' ').toLowerCase();
  }
  function row(place) {
    const button = command('', () => selectPlace(place.id), null, 'catalog-row');
    button.dataset.id = place.id;
    const badge = node('span','list-icon');
    const small = place.pin || (place.thumb?.includes('/thumb-') ? place.thumb : null);
    if (small) {
      const img = node('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = asset(small);
      badge.append(img);
      if (!place.pin) badge.classList.add('photo');
    } else badge.append(icon(place.targetMap ? 'home' : place.detailOnly ? 'photo' : place.type === 'battle' ? 'stadium' : 'map'));
    button.append(badge, node('span','row-name',place.name), icon('next'));
    return button;
  }
  function applyFilter() {
    const query = $('search').value.trim().toLowerCase(), category = $('category').value;
    // Search the adjoining Tokyo plate as well so legacy campus locations remain discoverable.
    const map = sheets[key];
    const points = query && (key === 'tokyo' || key === 'campus') ?
      [...map.places, ...sheets[key === 'tokyo' ? 'campus' : 'tokyo'].places.filter(p => !p.targetMap)] : map.places;
    const results = points.filter(p => (!category || p.category === category) && (!query || searchable(p).includes(query)));
    const grouped = new Map();
    for (const place of results) {
      const group = place.region || place.category;
      if (!grouped.has(group)) grouped.set(group, []);
      grouped.get(group).push(place);
    }
    const list = $('locations');
    list.replaceChildren();
    for (const [group, items] of grouped) {
      list.append(node('h3','list-heading', group));
      items.forEach(place => list.append(row(place)));
    }
    if (!results.length) list.append(node('p','empty','没有找到相符地点。'));
    list.scrollTop = 0;
    $('place-count').textContent = results.length + ' 处';
    visible = results.filter(p => gazetteer.get(p.id).key === key);
    renderPins();
  }
  // A campus has one pin even when the last known rooms are different.
  const anchorId = place => place?.parentId || place?.id;
  function sightingsAt(place) {
    if (!place) return [];
    return lastSeen.filter(person => person.placeId === place.id ||
      ((!place.parentId || place === scenePlace?.place) &&
        anchorId(gazetteer.get(person.placeId).place) === anchorId(place)));
  }
  function renderPins() {
    const layer = $('markers');
    layer.replaceChildren();
    pins = [];
    const points = visible.filter(p => !p.detailOnly);
    const groups = new Map();
    const filtered = $('search').value.trim() || $('category').value;
    if (filtered) {
      for (const place of visible.filter(p => p.detailOnly && !p.unlocated && p !== selected)) {
        const id = place.parentId || place.id;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(place);
      }
    }
    const groupLabels = new Map();
    for (const [id, members] of groups) {
      const parent = gazetteer.get(id)?.place;
      const anchor = members.length > 1 && parent ? parent : members[0];
      if (!points.includes(anchor)) points.push(anchor);
      if (anchor === parent && members.length > 1) groupLabels.set(anchor, (anchor.shortName || anchor.name) + ' · ' + members.length + ' 处');
    }
    if (selected && !selected.unlocated && !points.includes(selected)) points.push(selected);
    if (scenePlace && scenePlace.key === key && !scenePlace.place.unlocated && !points.includes(scenePlace.place)) points.push(scenePlace.place);
    const archives = filtered && visible.filter(p => p.unlocated).length;
    $('chart-message').textContent = selected?.unlocated ? selected.name + ' · 原图未标位置' :
      archives ? '目录含 ' + archives + ' 处未标位置的场景' : '';
    for (const place of points) {
      const pin = command('', () => selectPlace(place.id), null, 'pin');
      pin.dataset.id = place.id;
      pin.setAttribute('aria-label', place.name);
      pin.classList.toggle('chosen', place === selected);
      pin.style.left = place.x + 'px';
      pin.style.top = place.y + 'px';
      if (place.pin) {
        pin.classList.add('school');
        const img = node('img');
        img.src = asset(place.pin);
        img.alt = '';
        img.draggable = false;
        pin.append(img);
      } else pin.append(node('span','pin-dot'));
      const label = node('span','pin-name',groupLabels.get(place) || place.shortName || place.name);
      pin.append(label);
      if (place === scenePlace?.place) {
        pin.classList.add('here');
        pin.setAttribute('aria-label', place.name + ' · 剧情当前位置');
        const badge = node('span','here-marker');
        if (members.length) {
          badge.append(avatar(members[0]));
          if (members.length > 1) badge.append(node('span','extra-count','+' + (members.length - 1)));
        } else badge.textContent = '现';
        badge.setAttribute('aria-hidden', 'true');
        pin.append(badge);
      } else if (!place.parentId && place.id !== anchorId(scenePlace?.place)) {
        const people = sightingsAt(place);
        if (people.length) {
          pin.classList.add('has-sighting');
          pin.title = '上次确认 · ' + people.map(person => person.name).join('、');
          pin.setAttribute('aria-label', place.name + ' · ' + pin.title);
          const badge = node('span','last-seen-marker');
          badge.setAttribute('aria-hidden','true');
          badge.append(avatar(people[0]));
          label.prepend(badge);
        }
      }
      layer.append(pin);
      pins.push({place, pin, label});
    }
    arrangeLabels(camera.base() * camera.zoom);
  }
  function arrangeLabels(scale) {
    if (!scale || aerial) return;
    for (const {label} of pins) label.classList.remove('compact-marker');
    const entries = pins.map(item => ({...item, x:item.place.x * scale, y:item.place.y * scale,
      radius:item.place.pin ? item.pin.offsetWidth / 2 : 8,
      width:item.label.offsetWidth, height:item.label.offsetHeight}));
    const boxes = entries.map(({x,y,radius}) => ({l:x-radius,r:x+radius,t:y-radius,b:y+radius}));
    const here = entries.find(entry => entry.place === scenePlace?.place);
    if (here) {
      const badge = here.pin.querySelector('.here-marker');
      const l = here.x + badge.offsetLeft - here.pin.offsetWidth / 2;
      const t = here.y + badge.offsetTop - here.pin.offsetHeight / 2;
      boxes.push({l,t,r:l+badge.offsetWidth,b:t+badge.offsetHeight});
    }
    const intersects = (a,b) => a.l < b.r + 2 && b.l < a.r + 2 && a.t < b.b + 2 && b.t < a.b + 2;
    function priority({place,pin}) {
      if (place === selected) return 5;
      if (place === scenePlace?.place) return 4;
      if (pin.classList.contains('has-sighting')) return 3;
      return place.pin || place.isMainAnchor ? 2 : 1;
    }
    const left = (camera.width * scale - camera.view.clientWidth) / 2 + 2;
    const right = camera.width * scale - left;
    const top = (camera.height * scale - camera.view.clientHeight) / 2 + 2;
    const bottom = camera.height * scale - top;
    for (const {pin, label, x, y, radius, width, height} of entries.sort((a,b) => priority(b) - priority(a))) {
      function fit(w,h) {
        const v = radius + h / 2 + 3, u = radius + w / 2 + 3;
        const offsets = [[0,v],[0,-v],[u,0],[-u,0],[w/3,v],[-w/3,v],[w/3,-v],[-w/3,-v]];
        for (let [dx,dy] of offsets) {
          if (camera.zoom === 1) {
            dx = Math.max(left+w/2-x, Math.min(right-w/2-x,dx));
            if (y+dy-h/2 < top || y+dy+h/2 > bottom) continue;
          }
          const box = {l:x+dx-w/2,r:x+dx+w/2,t:y+dy-h/2,b:y+dy+h/2};
          if (!boxes.some(other => intersects(box, other))) {
            boxes.push(box);
            return [dx,dy];
          }
        }
      }
      let where = fit(width,height);
      if (!where && pin.classList.contains('has-sighting')) {
        where = fit(24,24);
        label.classList.toggle('compact-marker', !!where);
      }
      const [dx,dy] = where || [0,radius + height / 2 + 3];
      label.style.setProperty('--dx', dx + 'px');
      label.style.setProperty('--dy', dy + 'px');
      pin.classList.toggle('crowded', !where);
    }
  }

  function selectPlace(id, focusDetail = true) {
    const entry = gazetteer.get(id);
    if (!entry) return;
    if ($('viewer').open && selected?.id !== id) $('viewer').close();
    if (entry.place.targetMap) {
      openSheet(entry.place.targetMap);
      selectPlace('hagun_main', focusDetail);
      return;
    }
    if (key !== entry.key) openSheet(entry.key);
    if (aerial) setAerial(false);
    if (document.activeElement === $('search')) $('search').blur();
    selected = entry.place;
    showBook(true);
    $('catalog').hidden = true;
    $('detail').hidden = false;
    renderDetail();
    renderPins();
    if (selected.unlocated) camera.reset();
    else camera.focus(selected.x, selected.y);
    if (focusDetail) $('detail-title').focus({preventScroll:true});
  }
  function closeDetail(returnFocus = false) {
    const id = selected?.id;
    if ($('viewer').open) $('viewer').close();
    selected = null;
    $('detail').hidden = true;
    $('catalog').hidden = false;
    renderPins();
    if (returnFocus && id) {
      const item = [...$('locations').querySelectorAll('button')].find(button => button.dataset.id === id);
      (item || $('search')).focus({preventScroll:false});
    }
  }
  function addPeriods(container, variants, shown) {
    for (const [value,label] of Object.entries(periodNames)) {
      const btn = command(label, () => {
        period = value;
        renderDetail();
        const scope = $('viewer').open ? $('viewer') : $('detail');
        scope.querySelector('[data-period="' + value + '"]').focus({preventScroll:true});
      });
      btn.dataset.period = value;
      btn.disabled = !variants[value];
      btn.setAttribute('aria-pressed', String(value === shown));
      container.append(btn);
    }
  }
  function updateViewer(place, src, shown, caption) {
    $('viewer-title').textContent = place.name;
    $('viewer-image').src = asset(src);
    $('viewer-image').alt = place.name;
    $('viewer-image').className = place.imageFit || '';
    $('viewer-caption').textContent = caption;
    $('viewer-periods').replaceChildren();
    if (place.images) addPeriods($('viewer-periods'), place.images, shown);
  }
  function renderDetail() {
    const place = selected, detail = $('detail');
    detail.replaceChildren();
    const nav = node('div','detail-nav');
    nav.append(command('返回目录', () => closeDetail(true), 'back','text-button'));
    const parent = gazetteer.get(place.parentId)?.place;
    if (parent) nav.append(command(parent.shortName || parent.name, () => selectPlace(parent.id), 'home','text-button'));
    detail.append(nav);
    const variants = place.images;
    const shown = variants && (Object.hasOwn(variants,period) ? period : Object.keys(variants)[0]);
    const src = variants ? variants[shown] : place.image;
    if (src) {
      const figure = node('figure','detail-photo');
      if (place.imageFit === 'native' || place.imageFit === 'contain') figure.classList.add(place.imageFit);
      const img = node('img');
      img.src = asset(src);
      img.alt = place.name + (shown ? ' · ' + periodNames[shown] : '');
      const caption = [place.source, shown && periodNames[shown]].filter(Boolean).join(' · ');
      const enlarge = command('', () => {
        updateViewer(place, src, shown, caption);
        $('viewer').showModal();
      }, null, 'enlarge');
      enlarge.setAttribute('aria-label', '查看大图 · ' + place.name);
      enlarge.append(img, icon('fit'));
      figure.append(enlarge, node('figcaption','',caption));
      detail.append(figure);
      if ($('viewer').open) updateViewer(place, src, shown, caption);
    }
    const body = node('div','detail-body');
    const heading = node('h2','',place.name);
    heading.id = 'detail-title';
    heading.tabIndex = -1;
    body.append(node('div','detail-kicker',[place.category,place.tag].filter(Boolean).join(' / ')), heading);
    body.append(node('section','scene-presence'));
    renderPresence(body.querySelector('.scene-presence'), place);
    if (variants) {
      const controls = node('div','periods');
      addPeriods(controls, variants, shown);
      body.append(controls);
      if (shown !== period) body.append(node('p','small-note','此机位未收录' + periodNames[period] + '，当前显示' + periodNames[shown] + '。'));
      if (hostPeriod && hostPeriod !== period) body.append(command('跟随剧情时段', () => {period = hostPeriod;renderDetail()}, null, 'text-button'));
    }
    body.append(node('p','', place.summary));
    if (place.fullDesc && place.fullDesc !== place.summary) body.append(node('p','', place.fullDesc));
    if (place.characters?.length) body.append(node('p','small-note','相关人物　' + place.characters.join('、')));
    if (place.bookRef) body.append(node('p','bookref',place.bookRef));
    if (key === 'asterisk' && !place.detailOnly) body.append(node('p','bookref',sheets.asterisk.reference));
    body.append(command('前往此地', () => travelTo(place.id),'travel','travel'));
    const children = sheets[key].places.filter(p => p.parentId === place.id);
    if (children.length) {
      body.append(node('h3','links-title','附近实景'));
      children.forEach(child => body.append(row(child)));
    }
    if (place.relatedIds?.length) {
      body.append(node('h3','links-title','参考机位 · 校址未标'));
      place.relatedIds.forEach(id => body.append(row(gazetteer.get(id).place)));
    }
    detail.append(body);
    detail.scrollTop = 0;
  }
  function travelTo(id) {
    const entry = gazetteer.get(id);
    if (!entry) return;
    const p = entry.place;
    const payload = {placeId:id, placeName:p.name, clusterId:p.clusterId || p.parentId || entry.key,
      category:p.category, bookRef:p.bookRef || (p.detailOnly ? p.source : sheets[entry.key].reference), world:entry.key};
    window.dispatchEvent(new CustomEvent('rakudai:travel', {detail:payload}));
    if (embedded) {
      pendingTravel = id;
      window.parent.postMessage({type:'atlas:request-travel',payload:{placeId:id}}, '*');
    }
    feedback(embedded ? '已向宿主申请前往「' + p.name + '」' : '独立预览 · 目的地「' + p.name + '」');
  }
  function feedback(message) {
    $('feedback').textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {$('feedback').textContent = ''}, 2800);
  }
  function parsePeriod(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim().toLowerCase();
    if (Object.hasOwn(periodNames,text)) return text;
    const clock = text.match(/(?:^|[^\d])(凌晨|上午|中午|下午|傍晚|晚上)?\s*([01]?\d|2[0-3])(?:[:：][0-5]\d|[点時时])/);
    if (clock) {
      let hour = Number(clock[2]);
      if (hour < 12 && (['下午','傍晚','晚上'].includes(clock[1]) || (clock[1] === '中午' && hour <= 6))) hour += 12;
      if (hour === 12 && clock[1] === '凌晨') hour = 0;
      return hour < 5 || hour >= 19 ? 'night' : hour >= 16 ? 'dusk' : 'day';
    }
    if (/夜|晚间|晚上|凌晨/.test(text)) return 'night';
    if (/夕|黄昏|傍晚|薄暮/.test(text)) return 'dusk';
    if (/晨|昼|日间|白天|午|清早|早上/.test(text)) return 'day';
    return null;
  }
  function renderStatus() {
    const values = [hostStatus.region || sheets[key].title, hostStatus.weather, hostStatus.date, hostStatus.time];
    $('scene-status').textContent = values.filter(v => typeof v === 'string' && v.trim()).join('　·　');
  }
  function roster(items, sightings = false) {
    const unique = new Map();
    for (const person of Array.isArray(items) ? items : []) {
      const name = typeof person?.name === 'string' ? person.name.trim() : '';
      if (!name || unique.has(name)) continue;
      const src = typeof person.avatar === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(person.avatar) ? person.avatar : '';
      if (sightings) {
        const place = gazetteer.get(person.placeId)?.place;
        if (!place || place.unlocated || place.targetMap) continue;
        const region = typeof person.region === 'string' ? person.region.trim() : '';
        unique.set(name, {name, src, placeId:place.id, region:region || place.name});
        if (unique.size === 4) break;
      } else unique.set(name, {name, src});
    }
    return Array.from(unique.values());
  }
  function avatar(person) {
    const chip = node('span','person-avatar',Array.from(person.name)[0]);
    chip.setAttribute('aria-hidden', 'true');
    if (person.src) {
      const image = node('img');
      image.alt = '';
      image.addEventListener('error', () => image.remove(), {once:true});
      image.src = person.src;
      chip.append(image);
    }
    return chip;
  }
  function renderPresence(section, place) {
    if (!section) return;
    section.replaceChildren();
    const here = !place || place === scenePlace?.place;
    const seen = sightingsAt(place);
    section.hidden = !here && !seen.length;
    if (here && place) section.append(node('p','presence-title','剧情当前位置 · ' + (hostStatus.region || place.name)));
    if (here && members.length) {
      const list = node('ul','roster');
      list.setAttribute('aria-label','在场人物');
      for (const person of members) {
        const item = node('li');
        item.append(avatar(person), node('span','',person.name));
        list.append(item);
      }
      section.append(list);
    }
    if (seen.length) {
      const list = node('ul','last-seen');
      list.setAttribute('aria-label','上次确认');
      for (const person of seen) {
        const item = node('li');
        item.append(avatar(person), node('span','',person.name), node('small','',person.region));
        list.append(item);
      }
      section.append(node('p','last-seen-title','上次确认'),list);
    }
  }
  function renderSceneInfo() {
    const content = $('scene-info-content');
    content.replaceChildren();
    const destination = scenePlace?.place.name || hostStatus.region || '地点待定';
    content.append(node('p','',destination));
    if (!scenePlace || scenePlace.place.unlocated) content.append(node('p','scene-muted','图册暂无对应坐标'));
    const people = node('div','scene-presence');
    renderPresence(people, null);
    content.append(people);
  }
  function locate(open = true) {
    if (!scenePlace) {
      if (open) { renderSceneInfo(); $('scene-info').showModal() }
      return;
    }
    if (open) {
      selectPlace(scenePlace.place.id);
      if (embedded && matchMedia('(max-width:700px)').matches && !scenePlace.place.unlocated) {
        showBook(false);
        $('viewport').focus({preventScroll:true});
      }
    } else {
      if (key !== scenePlace.key) openSheet(scenePlace.key);
      if (!scenePlace.place.unlocated) camera.focus(scenePlace.place.x, scenePlace.place.y);
    }
  }
  function updateState(state) {
    if (!state || typeof state !== 'object') return;
    const status = state.currentStatus || {};
    const previousRegion = hostStatus.region;
    const previousPlace = scenePlace;
    const previousWorld = sceneWorld;
    for (const field of ['region','weather','date','time']) {
      if (typeof status[field] === 'string') hostStatus[field] = status[field];
    }
    const world = Object.hasOwn(sheets,state.world) ? state.world : null;
    if (world) sceneWorld = world;
    const hasLocation = Object.hasOwn(state,'locationId');
    const hasActive = Object.hasOwn(state,'activePlaceId');
    if (hasLocation || hasActive) {
      const candidate = gazetteer.get(hasLocation ? state.locationId : state.activePlaceId);
      const tokyoPair = ['campus','tokyo'].includes(world) && ['campus','tokyo'].includes(candidate?.key);
      scenePlace = candidate && (!world || candidate.key === world || tokyoPair) ? candidate : null;
      if (scenePlace?.place.targetMap) scenePlace = gazetteer.get('hagun_main');
      if (!world && scenePlace) sceneWorld = scenePlace.key;
    } else if (sceneWorld !== previousWorld || hostStatus.region !== previousRegion) {
      scenePlace = null;
    }
    const changedScene = scenePlace !== previousPlace || sceneWorld !== previousWorld || hostStatus.region !== previousRegion;
    const nextMembers = Object.hasOwn(state,'participants') ? roster(state.participants) : changedScene ? [] : members;
    const changedMembers = nextMembers.length !== members.length || nextMembers.some((p,i) => p.name !== members[i].name || p.src !== members[i].src);
    members = nextMembers;
    const nextSeen = Object.hasOwn(state,'lastSeen') ? roster(state.lastSeen,true).filter(p => !members.some(m => m.name === p.name)) :
      changedScene || Object.hasOwn(state,'participants') ? [] : lastSeen;
    const changedSeen = nextSeen.length !== lastSeen.length || nextSeen.some((p,i) =>
      p.placeId !== lastSeen[i].placeId || p.region !== lastSeen[i].region || p.name !== lastSeen[i].name || p.src !== lastSeen[i].src);
    lastSeen = nextSeen;
    const time = state.stat_data?.场景?.时间 ?? state.当前时间 ?? status.time ?? status.period;
    const next = parsePeriod(time);
    const oldPeriod = period;
    if (time != null) {
      if (next && (!hostPeriod || period === hostPeriod)) period = next;
      hostPeriod = next;
      if (typeof time === 'string') hostStatus.time = time;
    }
    const hasScene = world || hasLocation || hasActive || hostStatus.region || members.length;
    if (firstScene && hasScene) {
      firstScene = false;
      if (!browsing) {
        if (hasActive && !hasLocation && scenePlace) selectPlace(scenePlace.place.id, false);
        else if (scenePlace) locate(false);
        else if (sceneWorld) openSheet(sceneWorld);
      }
    }
    if (oldPeriod !== period && selected?.images) {
      const scroll = $('detail').scrollTop;
      renderDetail();
      $('detail').scrollTop = scroll;
    }
    if (changedScene || changedMembers || changedSeen) {
      renderPins();
      if (selected) renderPresence($('detail').querySelector('.scene-presence'), selected);
      if ($('scene-info').open) renderSceneInfo();
    }
    $('scene-locate').hidden = !hasScene && firstScene;
    $('scene-locate').title = scenePlace?.place.name || hostStatus.region || '剧情当前位置';
    renderStatus();
  }

  document.addEventListener('pointerdown', () => {browsing = true}, {once:true,capture:true});
  document.addEventListener('keydown', () => {browsing = true}, {once:true,capture:true});
  $('scene-locate').addEventListener('click', () => locate());
  $('scene-close').addEventListener('click', () => $('scene-info').close());
  $('toggle-index').addEventListener('click', () => showBook($('book').hidden));
  $('viewport').addEventListener('click', event => {
    if (selected && !event.target.closest('.pin')) closeDetail();
  });
  $('search').addEventListener('input', applyFilter);
  $('category').addEventListener('change', applyFilter);
  $('plus').addEventListener('click', () => camera.setZoom(camera.zoom * 1.3));
  $('minus').addEventListener('click', () => camera.setZoom(camera.zoom / 1.3));
  $('fit').addEventListener('click', () => camera.reset());
  document.querySelectorAll('[data-world]').forEach(button => button.addEventListener('click', () => {
    openSheet(button.dataset.world);
    if (embedded && matchMedia('(max-width:700px)').matches) showBook(false);
  }));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || $('viewer').open || $('scene-info').open) return;
    event.preventDefault();
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) event.target.blur();
    else if (selected && !$('book').hidden) closeDetail(true);
    else if (embedded) window.parent.postMessage({type:'atlas:close'}, '*');
    else if (!$('book').hidden) showBook(false);
  });
  $('viewer-close').addEventListener('click', () => $('viewer').close());
  $('viewer').addEventListener('close', () => {
    if (selected && !$('detail').hidden) $('detail').querySelector('.enlarge')?.focus({preventScroll:true});
  });
  window.RakudaiAtlas = {selectPlace, closeDetail:() => closeDetail(), travelTo, updateState};
  function receiveHost(event) {
    if (event.data?.type === 'atlas:state') updateState(event.data.payload);
    if (event.data?.type === 'atlas:travel-result') {
      const result = event.data.payload;
      if (pendingTravel && result?.placeId === pendingTravel && typeof result.message === 'string') {
        pendingTravel = null;
        feedback(result.message);
      }
    }
  }
  const srcdoc = location.href === 'about:srcdoc';
  const params = new URLSearchParams(srcdoc ? '' : location.search);
  const initial = params.get('world') || (!srcdoc && location.hash.slice(1));
  showBook(!embedded || !matchMedia('(max-width:700px)').matches);
  openSheet(Object.hasOwn(sheets,initial) ? initial : 'tokyo');
  if (params.get('select')) { selectPlace(params.get('select'), false); browsing = true }
  if (embedded && window.__RK_ATLAS_FILES__) {
    // The terminal script runs in a sibling iframe in SillyTavern. Hand the
    // parent a private reply port instead of trusting messages from siblings.
    const channel = new MessageChannel();
    channel.port1.onmessage = receiveHost;
    window.parent.postMessage({type:'atlas:ready'}, '*', [channel.port2]);
  } else {
    window.addEventListener('message', event => {
      if (event.source === window.parent) receiveHost(event);
    });
    if (embedded) window.parent.postMessage({type:'atlas:ready'}, '*');
  }
})();
