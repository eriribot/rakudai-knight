// Stage the existing v0.22 PNG, without importing a different terminal build
// or replacing the user's primary book with a repository export.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { patchDual419 } from './patch-dual-419.mjs';

const [host, original, output] = process.argv.slice(2);
if (!output || fs.existsSync(output)) throw new Error('用法：node scripts/stage-save-compat.mjs <酒馆根目录> <备份根目录> <全新暂存目录>');
const require = createRequire(path.resolve(host, 'package.json'));
const extract = require('png-chunks-extract'), decode = require('png-chunk-text').decode;
const parser = await import(pathToFileURL(path.resolve(host, 'src/character-card-parser.js')).href);
const png = '落第x学战v0.22.png', bookName = '落第x学战v0.21.json';
const image = fs.readFileSync(path.join(original, 'characters', png));
const bookText = fs.readFileSync(path.join(original, 'worlds', bookName), 'utf8');
const book = JSON.parse(bookText);
function unpack(bytes) {
  const payloads = {}, shell = [];
  for (const chunk of extract(bytes)) {
    if (chunk.name === 'tEXt') {
      const { keyword, text } = decode(chunk.data);
      if (['chara', 'ccv3'].includes(keyword)) {
        assert(!payloads[keyword]);
        payloads[keyword] = JSON.parse(Buffer.from(text, 'base64'));
        continue;
      }
    }
    shell.push(chunk);
  }
  const { chara, ccv3 } = payloads;
  assert.equal(chara.spec, 'chara_card_v2');
  assert.deepEqual(ccv3, { ...chara, spec: 'chara_card_v3', spec_version: '3.0' });
  return { chara, ccv3, shell };
}
const { chara: card, shell } = unpack(image);
const report = patchDual419(card, book);
const terminal = card.data.extensions.tavern_helper.scripts.filter(item => item.id === 'bbdc855b-5f78-4388-82cf-de9993a07ef8');
assert.equal(terminal.length, 1);
assert(terminal[0].enabled);
let code = terminal[0].content;
const component = fs.readFileSync(new URL('./黑白ADV轮盘终端/save-compat.js', import.meta.url), 'utf8')
  .replace(/\r\n?/g, '\n').replace(/^export /gm, '').trimEnd();
const css = fs.readFileSync(new URL('./黑白ADV轮盘终端/terminal-atlas.css', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
const drawer = css.slice(css.indexOf('#rk-shell.drawer >'), css.indexOf('#rk-terminal-atlas {'));
assert(drawer.includes('align-self:stretch'));
function insertBefore(anchor, snippet) {
  const i = code.indexOf(anchor);
  assert(i !== -1 && i === code.lastIndexOf(anchor), '终端版本或接入位置不符 ' + anchor);
  code = code.slice(0, i) + snippet + code.slice(i);
}
assert(!code.includes('mountSaveCompatibility'), '已安装存档兼容组件，请从原备份重新打包');
insertBefore('#rk-terminal-atlas {', JSON.stringify(drawer).slice(1, -1));
const originalPanel = "statePanel.id = 'rk-story-panel'; statePanel.open = true;";
assert.equal(code.split(originalPanel).length, 2);
code = code.replace(originalPanel, "statePanel.id = 'rk-story-panel';\n    statePanel.open = typeof preferDrawer !== 'function' || !preferDrawer();");
insertBefore('      playerPortrait: portraitBridge,', '      mountSaveCompatibility,\n');
insertBefore('  function stateService() {', component + '\n\n');
insertBefore("if (currentApp === 'calendar') calendar.actions.renderCalendar();",
  "if (currentApp === 'settings') bridge?.mountSaveCompatibility?.(content);\\n    ");
insertBefore('  renderPlayerPortraitSettings();\\n  if (bridge?.readingColors)', '  bridge?.mountSaveCompatibility?.(body);\\n');
assert(!/<\/script\b/i.test(code));
new vm.Script(code);
terminal[0].content = code;
const result = parser.write(image, JSON.stringify(card));
const packed = unpack(result);
assert.deepEqual(packed.chara, card);
assert.deepEqual(packed.shell, shell);
assert.deepEqual(JSON.parse(parser.read(result)), packed.ccv3);
assert.deepEqual(patchDual419(packed.ccv3, book).changed, []);
// Preserve formatting too. Only replace the two exact JSON string values.
let patched = bookText;
const before = JSON.parse(bookText);
for (const uid of report.external) {
  const oldValue = JSON.stringify(before.entries[uid].content);
  assert.equal(patched.split(oldValue).length, 2);
  patched = patched.replace(oldValue, () => JSON.stringify(book.entries[uid].content));
}
assert.deepEqual(JSON.parse(patched), book);
fs.mkdirSync(output);
fs.writeFileSync(path.join(output, png), result, { flag: 'wx' });
fs.writeFileSync(path.join(output, bookName), patched, { flag: 'wx' });
console.log({ ...report, pngBytes: result.length, bookBytes: Buffer.byteLength(patched), terminalChars: code.length });
