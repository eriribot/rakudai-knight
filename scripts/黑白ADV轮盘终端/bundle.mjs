import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import sourceMap from 'source-map-js';
import { buildKnightAvatarCatalog } from './knight-avatars.mjs';
import { buildAtlas } from './build-terminal-atlas.mjs';
import { buildTournamentPanel } from './build-tournament-panel.mjs';
import { buildAsteriskApp } from './build-asterisk-app.mjs';
import { tournamentSnapshotKey } from './terminal-tournament.js';
import { GROWTH_RULES, RELATIONSHIP_SCORING, supportStage, romanceStage } from '../../世界书规则/MVU/schema.mjs';

export const directory = path.dirname(fileURLToPath(import.meta.url));
const { SourceMapGenerator, SourceMapConsumer } = sourceMap;
const read = file => fs.readFileSync(path.resolve(directory, file), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

// JSON 字符串仍可能包含 HTML 的终止标签。只转义数据字面量，不改 JS 运算符。
export const jsString = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function extractScripts(html) {
  const scripts = [];
  function visit(node) {
    if (node.tagName === 'script') scripts.push({
      attrs: Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value])),
      content: node.childNodes.map(child => child.value || '').join(''),
    });
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parse(html));
  return scripts;
}

function checkMappedScript(code, map) {
  try { new vm.Script(code, { filename: 'terminal.js' }); }
  catch (error) {
    const location = error.stack && error.stack.match(/^terminal\.js:(\d+)/);
    if (location) {
      const caret = (error.stack.split('\n')[2] || '').indexOf('^');
      const original = new SourceMapConsumer(map).originalPositionFor({ line: Number(location[1]), column: Math.max(caret, 0) });
      if (original.source) throw new SyntaxError(original.source + ':' + original.line + ' — ' + error.message);
    }
    throw error;
  }
}

function mappedSource(filename, version) {
  const map = new SourceMapGenerator({ file: filename, sourceRoot: 'rakudai-terminal://v' + version + '/' });
  let code = '', line = 1, column = 0;
  function append(text, file, offset = 0) {
    let originalLine = 1, originalColumn = 0;
    if (file) {
      const source = read(file);
      map.setSourceContent(file, source);
      const before = source.slice(0, offset).split('\n');
      originalLine = before.length;
      originalColumn = before.at(-1).length;
    }
    const chunks = text.split('\n');
    chunks.forEach((chunk, index) => {
      if (file && chunk.length) map.addMapping({
        generated: { line, column }, source: file,
        original: { line: originalLine, column: originalColumn },
      });
      code += chunk;
      column += chunk.length;
      if (index < chunks.length - 1) { code += '\n'; line++; column = 0; originalLine++; originalColumn = 0; }
    });
  }
  function finish() {
    const json = map.toJSON();
    code += '\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,' + Buffer.from(JSON.stringify(json)).toString('base64');
    code += '\n//# sourceURL=rakudai-terminal/v' + version + '/' + filename + '\n';
    return { code, map: json };
  }
  return { append, finish };
}

function buildApp(version) {
  let html = read('terminal-app.html');
  const knightAvatars = buildKnightAvatarCatalog();
  const tournamentPanel = buildTournamentPanel(knightAvatars);
  const appModules = ['terminal-calendar.js', 'terminal-app.js', 'terminal-controls.js'];
  const cssModules = ['terminal-app.css', 'terminal-theme.css', 'terminal-calendar.css', 'terminal-status.css', 'terminal-lime.css', 'terminal-cross-theme.css'];
  const seen = new Set();
  html = html.replace(/<link rel="stylesheet" href="\.\/([^"<>]+)"([^>]*)>/g, (tag, file, attrs) => {
    if (!cssModules.includes(file) || seen.has(file)) throw new Error('未知或重复的样式模块：' + file);
    seen.add(file);
    const css = read(file);
    if (/<\/style(?:\s|\/|>)/i.test(css)) throw new Error(file + ' 含会截断 style 的文本');
    return '<style' + attrs + '>\n' + css + '</style>';
  });
  html = html.replace(/<script src="\.\/([^"<>]+)"><\/script>/g, (tag, file) => {
    if (!appModules.includes(file) || seen.has(file)) throw new Error('未知或重复的页面模块：' + file);
    seen.add(file);
    const raw = read(file);
    new vm.Script(raw, { filename: file });
    // 模块里若引入了危险的 HTML raw-text 序列，必须在源字面量处理，不能悄悄改动代码。
    if (/<\/script(?:\s|\/|>)|<!--|<script(?:\s|\/|>)/i.test(raw)) throw new Error(file + ' 含会改变 HTML script 解析状态的文本');
    const builder = mappedSource(file, version);
    builder.append(raw, file);
    if (file === 'terminal-app.js') {
      builder.append('\n' + read('lime-chat.mjs').replace(/^export /gm, ''), 'lime-chat.mjs');
      builder.append('\n' + read('terminal-lime.js'), 'terminal-lime.js');
      builder.append('\nvar RK_TOURNAMENT_PANEL_HTML = ' + jsString(tournamentPanel) + ';\n');
      builder.append('\n' + read('terminal-tournament.js').replace(/^export /gm, ''), 'terminal-tournament.js');
    }
    if (file === 'terminal-app.js') builder.append('\nvar RK_KNIGHT_AVATARS = ' + jsString(knightAvatars) + ';\n');
    return '<script>' + builder.finish().code + '</script>';
  });
  for (const file of [...appModules, ...cssModules]) if (!seen.has(file)) throw new Error('页面未引入模块：' + file);
  html = html.replaceAll('../../resource/dorm/B-entrance-to-balcony.webp', 'data:image/webp;base64,' + fs.readFileSync(path.resolve(directory, '../../resource/dorm/B-entrance-to-balcony.webp')).toString('base64'));
  const parsed = extractScripts(html);
  if (parsed.length !== appModules.length || parsed.some(script => script.attrs.src)) throw new Error('页面打包后脚本数量或来源不符');
  parsed.forEach((script, index) => new vm.Script(script.content, { filename: appModules[index] }));
  return html;
}

export function buildTerminal({ asteriskPreview = false } = {}) {
  const version = JSON.parse(read('package.json')).version;
  const html = buildApp(version);
  const jsModules = { STATE_CONTROLLER: '../rakudai-state-controller.js', STATE_READER: 'state-reader.js', LIME_PROTOCOL: 'lime-chat.mjs', LIME_HOST: 'lime-host.js', LIME_WORLDBOOK: 'lime-worldbook.js', LIME_STORY: 'lime-story.js', CALENDAR_WORLDBOOK: 'calendar-worldbook.js', PLAYER_DISPLAY_STORE: 'player-display-store.js', PLAYER_PORTRAIT: 'player-portrait.js', LAYOUT: 'layout.js', WHEEL: 'wheel.js', STATE_PANEL: 'state-panel.js', CORRECTION: 'correction.js' };
  const portraitManifest = JSON.parse(read('../../resource/knightavatars/manifest.json'));
  const asteriskPortraits = JSON.parse(read('../正文气泡/asterisk-portraits.json'));
  jsModules.ASTERISK_PRESENTATION = 'asterisk-presentation.js';
  jsModules.STORY_WORLDBOOK = '../rakudai-worldbook-reader.js';
  jsModules.TERMINAL_WORLD = 'terminal-world.mjs';
  jsModules.ATLAS_HOST = 'terminal-atlas.js';
  jsModules.SAVE_COMPAT = 'save-compat.js';
  const portraitReservedNames = [...portraitManifest.characters, ...(portraitManifest.missingPortraits || []), ...asteriskPortraits.characters]
    .flatMap(person => [person.name, ...(person.aliases || [])])
    .concat((portraitManifest.ambiguousAliases || []).flatMap(item => item.aliases));
  const literals = { VERSION: jsString(version), STYLES: jsString(read('styles.css')), APP_HTML: jsString(html),
    TOURNAMENT_SNAPSHOT_KEY: tournamentSnapshotKey.toString().replace(/\r\n?/g, '\n'),
    LIME_CHARACTER_ALIASES: jsString(portraitManifest.characters.map(person => ({ name: person.name, aliases: person.aliases || [] }))),
    PORTRAIT_RESERVED_NAMES: jsString(portraitReservedNames), PLAYER_BUBBLE_CSS: jsString(read('../正文气泡/bubble.css')),
    CORRECTION_RULES: jsString(read('../../世界书规则/MVU/变量更新规则.txt')), CORRECTION_FORMAT: jsString(read('../../世界书规则/MVU/变量输出格式.txt')),
    // 函数源码保留原文件换行；与文件模块一样归一化，避免 HTML 解析把 CRLF 改成 LF 后误报。
    RELATIONSHIP_SCORING: jsString(RELATIONSHIP_SCORING), SUPPORT_STAGE: supportStage.toString().replace(/\r\n?/g, '\n'), ROMANCE_STAGE: romanceStage.toString().replace(/\r\n?/g, '\n') };
  const main = read('main.js'), builder = mappedSource('terminal.js', version), seen = new Set();
  literals.ASTERISK_PREVIEW = jsString(asteriskPreview === true);
  literals.ASTERISK_APP_HTML = jsString(buildAsteriskApp());
  literals.RIKKA_ICON_SRC = jsString('data:image/png;base64,' + fs.readFileSync(path.join(directory, 'assets/rikka-wiki-favicon.png')).toString('base64'));
  literals.ATLAS_DATA = jsString(buildAtlas());
  literals.STYLES = jsString(read('styles.css') + '\n' + read('asterisk-shell.css') + '\n' + read('terminal-atlas.css'));
  let previous = 0;
  for (const match of main.matchAll(/\/\*__INJECT_([A-Z_]+)__\*\//g)) {
    const name = match[1];
    if (seen.has(name)) throw new Error('重复的注入标记：' + name);
    seen.add(name);
    builder.append(main.slice(previous, match.index), 'main.js', previous);
    if (jsModules[name]) builder.append(read(jsModules[name]).replace(/^export /gm, ''), jsModules[name]);
    else if (Object.hasOwn(literals, name)) builder.append(literals[name], 'main.js', match.index);
    else throw new Error('未知注入标记：' + name);
    previous = match.index + match[0].length;
  }
  builder.append(main.slice(previous), 'main.js', previous);
  for (const name of [...Object.keys(jsModules), ...Object.keys(literals)]) if (!seen.has(name)) throw new Error('缺少注入标记：' + name);
  const built = builder.finish();
  checkMappedScript(built.code, built.map);
  // 宿主会先解析 HTML，再解析 JS。检查完整交付物经这条链后没有截断或增生脚本。
  const hostScripts = extractScripts('<!doctype html><script type="module">\n' + built.code + '</script>');
  if (hostScripts.length !== 1 || hostScripts[0].content !== '\n' + built.code) throw new Error('宿主 HTML 解析改变了脚本内容，已阻止导出');
  new vm.Script(hostScripts[0].content, { filename: 'host-terminal.js' });
  // 沿用现有交付物的脚本身份和设置，运行内容仍只从维护源码构建。
  const filename = '落第骑士-小手机-v' + version + '-B1-头像更新.json';
  const baseline = JSON.parse(read('../../世界书规则/MVU/' + filename));
  const artifact = { ...baseline, content: built.code };
  const appendInfo = note => { if (!artifact.info.includes(note)) artifact.info += note; };
  appendInfo(' 2026-11-13落第S01：原生MVU完成后顺推相邻章；副校正共享主回复的单轮推进结果，保留其他修正，不重复跳章；不依赖旧字段约束，学战行为不变。');
  appendInfo(' 2026-11-13共用校历：黑白与六花均可查阅主世界书中全部作品的剧情、月历与原文；章节推进和实际剧情注入仍限定本局作品。');
  appendInfo(' 2026-11-12全卷目录：学战第1–17卷共140节点固定order200–339；未添加正文的章节保持不可用，补齐当前主世界书后重新读取即可进入。第14卷只有六章，第17卷终章为主线终点。');
  appendInfo(' 2026-11-12学战第三卷：剧情目录新增第三卷8章，按order217–224读取；第二卷终章可衔接第三卷第一章，终端同步显示第三卷章节选择与剧情预览。');
  appendInfo(' 2026-11-08档案显示：短窗口中的黑白档案页改为整页滚动；六花本局人物与通讯录复用现有头像清单，态度印象采用独立左对齐段落。');
  appendInfo(' 同日玩家头像补充：六花学生档案显示开局或终端设置中已应用到本局的玩家照片；换照片后即时刷新。');
  appendInfo(' 2026-11-04六花图示：采用用户指定Wiki原始彩色图标并内嵌；入口与轮盘24秒旋转，悬停暂停，保留全部原色。');
  artifact.info = artifact.info.replace('不读取落第卷章、成长或赛事结算', '不读取落第卷章或赛事；能力与成长按实际档案判断');
  appendInfo(' 2026-11-05混合能力：两作档案可同时保存伐刀能力与学战武装；所属主线与终端外观分别选择。');
  appendInfo(' 同版号头像同步：共用清单现有40人，包含四名赛事角色与三名家人；终端、LIME及正文气泡共用。');
  appendInfo(' 同版号调整：已保存的选拔赛状态为已结束后正式开放赛事面板；此前保留主动预览入口与持续预览标识，不推进赛程或写入赛果。');
  appendInfo(' 同版号修复：支持补录截至某轮的累计战绩，保留已完成明细且不重复计分，后续比赛继续累加；已启用可选v4字段约束时需同步替换该组件。手动切卷预填当前时间、地点及可编辑切入说明，一次提交即开始目标章节。');
  appendInfo(' 手动操作按需校验：切卷、补录、名册与宿舍仅检查操作相关字段，其他已有资料原样保留；不开字段约束也可使用。切卷不改成长记录，切入提示已简化。');
  appendInfo(' 2026-10-23头像入口更新：终端设置可读取本机当前聊天头像、查看保存位置并中途上传照片，预览后应用；沿用开局共享存储，同步首页、档案与正文气泡，不改MVU。');
  appendInfo(' 同日裁切修订：移除头像区常驻说明和存储路径，上传后可拖动照片、缩放、重置或取消裁切，按选定方形区域应用到本局。');
  return { artifact, html, map: built.map, version, filename };
}
