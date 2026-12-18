import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../map/', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

function buildPortraitIndex() {
  const result = {};
  for (const [world, manifest] of [
    ['rakudai', '../resource/knightavatars/manifest.json'],
    ['asterisk', '../scripts/正文气泡/asterisk-portraits.json'],
  ]) {
    const names = {}, pictures = {};
    for (const {id, name, aliases = []} of JSON.parse(read(manifest)).characters) {
      const file = new URL('./assets/map-portraits/' + world + '-' + id + '.webp', import.meta.url);
      if (!fs.existsSync(file)) continue;
      pictures[id] = 'data:image/webp;base64,' + fs.readFileSync(file).toString('base64');
      for (const alias of [name, ...aliases]) names[alias] = id;
    }
    result[world] = { names, pictures };
  }
  return result;
}

// Materialize the standalone entry once. The host owns the allowlist of destinations.
export function buildAtlas() {
  const context = vm.createContext({window:{}});
  const modules = ['data.js','rakudai.js','asterisk.js','camera.js','app.js'];
  const sources = modules.map(file => {
    const source = read(file);
    if (/<\/script[\s/>]|<!--|<script[\s/>]/i.test(source)) throw new Error('地图模块含不可内联片段 ' + file);
    const script = new vm.Script(source, {filename:file});
    if (['data.js','rakudai.js','asterisk.js'].includes(file)) script.runInContext(context);
    return source;
  });
  const sheets = {...context.window.RAKUDAI_MAPS, asterisk:context.window.ASTERISK_MAP};
  const files = {}, places = {};
  function addAsset(file) {
    if (!file || Object.hasOwn(files, file)) return;
    if (!/^assets\/atlas\/[\w/-]+\.(webp|svg)$/.test(file)) throw new Error('非地图资源 ' + file);
    const bytes = fs.readFileSync(path.join(root,file));
    const mime = file.endsWith('.svg') ? 'svg+xml' : 'webp';
    files[file] = 'data:image/' + mime + ';base64,' + bytes.toString('base64');
  }
  addAsset('assets/atlas/rakudai/logo.webp');
  for (const [sheet, map] of Object.entries(sheets)) {
    [map.image, map.cover, map.aerial].forEach(addAsset);
    for (const place of map.places) {
      if (Object.hasOwn(places, place.id)) throw new Error('重复地点 ' + place.id);
      const {name, shortName, targetMap, unlocated} = place;
      if (!targetMap) places[place.id] = {name, shortName, sheet, unlocated, campus:place.category === '六大学园' || place.id === 'hagun_main'};
      [place.pin, place.image, place.thumb, ...Object.values(place.images || {})].forEach(addAsset);
    }
  }
  let html = read('index.html');
  for (const file of modules) {
    const tag = '<script defer src="' + file + '"></script>';
    if (!html.includes(tag)) throw new Error('地图入口缺少 ' + file);
    html = html.replace(tag, '');
  }
  const scripts = ['window.__RK_ATLAS_FILES__=' + JSON.stringify(files) + ';', ...sources]
    .map(source => '<script>' + source + '</script>').join('\n');
  html = html.replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
    .replace('</body>', () => scripts + '</body>');
  if (/<script[^>]+src=|<link[^>]+stylesheet/i.test(html)) throw new Error('离线地图仍依赖外部文件');
  return {html, places, portraits:buildPortraitIndex()};
}
