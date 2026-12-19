#!/usr/bin/env node
// Offline, component-scoped v0.21 candidate. No eval, network access, or in-place writes.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { Script } from 'node:vm';
import { decodeCard, encodeCard } from './core.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const openingDir = path.join(root, '第一卷-世界书整理/开局网页正则替换');
const online = 'https://eriribot.github.io/rakudai-knight/';
const regexBase = '405e6b96c41a5bc50c13b10118b7481fcdbd27d308402cdd509bd985a07f4a6f';
const regexId = 'd23c3cf5-68b5-4a42-be33-d1e45892ec69';
// Each base still has to match the installed template outside media sections.
const openingBases = new Set([
  '08a70748c4a6aae74655ea1afdb8e67064648b77834d6b028504a4c5f8f71d31', // v0.21
  '28a5085877f1649f89bd0eb14810241dec3ca9a177bd1dc22805640246586d06', // 1aef922 template
  regexBase, // 1aef922 regex has a different chapter controller
]);
const sha = data => createHash('sha256').update(data).digest('hex');
const text = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const requireTerminal = createRequire(new URL('../黑白ADV轮盘终端/package.json', import.meta.url));
function check(ok, message) { if (!ok) throw new Error(message); }

function validateScripts(html, label) {
  const scripts = [];
  function visit(node) {
    if (node.tagName === 'script') {
      const body = node.childNodes.map(n => n.value || '').join('');
      new Script(body, { filename: label + '-' + scripts.length + '.js' });
      scripts.push(body);
    }
    node.childNodes?.forEach(visit);
  }
  visit(requireTerminal('parse5').parse(html));
  return scripts;
}

function webp(bytes) {
  return bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF'
    && bytes.readUInt32LE(4) + 8 === bytes.length && bytes.toString('ascii', 8, 12) === 'WEBP'
    && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16));
}

export function checkedPaths(manifest, base = root) {
  check(manifest?.version === 1 && manifest.paths && typeof manifest.paths === 'object' && !Array.isArray(manifest.paths),
    '需要 version=1 的媒体 paths 清单');
  const entries = Object.entries(manifest.paths);
  check(entries.length > 0, '媒体清单为空');
  const verified = new Set();
  for (const [from, to] of entries) {
    check(!/[\\%:?#\x00-\x1f]/.test(from) && !from.split('/').some(s => !s || s === '.' || s === '..')
      && /\.(?:png|jpe?g)$/i.test(from), '媒体清单旧路径无效');
    check(typeof to === 'string' && /^media\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.webp$/.test(to), '媒体清单目标路径无效');
    if (!verified.has(to)) {
      check(webp(fs.readFileSync(path.join(base, to))), '目标缺少有效 WebP 文件头：' + to);
      verified.add(to);
    }
  }
  return new Map(entries);
}

function targets(card) {
  const ex = card.data.extensions;
  function one(items, ...ids) {
    const matches = items.filter(item => ids.includes(item.id));
    check(matches.length === 1, '组件 ID 缺失或重复：' + ids.join(' / '));
    return matches[0];
  }
  return {
    opening: one(ex.regex_scripts, '429b5d62-9c07-483a-9a87-98b71a1967df', regexId),
    bubble: one(ex.regex_scripts, 'db30e421-3c2d-4576-a5fe-b7c7efb47a3f'),
    phone: one(ex.tavern_helper.scripts, 'bbdc855b-5f78-4388-82cf-de9993a07ef8'),
  };
}

export function patchPortraits(source, paths) {
  let count = 0;
  // Both CSS and the nested app's JSON literals use quoted absolute URLs. No
  // unanchored filename substitutions (in particular not inside source maps).
  const body = source.replace(/(?<=["'])https:\/\/eriribot\.github\.io\/rakudai-knight\/(resource\/(?:asteriskavatars|knightavatars)\/[\w/-]+\.(?:png|jpe?g))(?=\\*["'])/g,
    (original, key) => {
      if (!paths.has(key)) return original;
      count++;
      return online + paths.get(key);
    });
  return { body, count };
}

export function fixEmblems(source) {
  const seen = new Set();
  let count = 0;
  const body = source.replace(/\b(seidoukan|gallardworth|jielong|rewolf|arlequint): 'data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)'/g,
    (value, school, mime, data) => {
      check(!seen.has(school) && webp(Buffer.from(data, 'base64')), '校徽重复或编码异常：' + school);
      seen.add(school);
      if (mime === 'webp') return value;
      count++;
      return value.replace('image/png;', 'image/webp;');
    });
  check(seen.size === 5, '未找到完整的五枚校徽');
  return { body, count };
}

// A checkout may carry a different controller from the one bundled in the card.
// Only the video backdrop, prelude media code and four known URL literals may vary.
export function checkOpeningScope(prior, replacement, paths) {
  function outsidePrelude(value) {
    for (const [start, end] of [
      ['.lk-opening-video-backdrop {', '\n      .lk-opening-screen::before {'],
      ['id="lkOpeningVideoBackdrop"', 'class="lk-prelude-stage lk-opening-stage"'],
      ['var openingMediaBase =', '<!-- ================= 古典轻小说 BGM'],
    ]) {
      const i = value.indexOf(start), j = value.indexOf(end);
      check(i >= 0 && j > i && value.lastIndexOf(start) === i && value.lastIndexOf(end) === j,
        '开局媒体区段缺失或重复');
      value = value.slice(0, i) + value.slice(j);
    }
    return value;
  }
  let expected = outsidePrelude(prior);
  for (const file of ['title-screen-8k.png', 'rakudai-logo.png', 'resource/no19.jpg', 'default-avatar.jpeg']) {
    check(paths.has(file), '开局图片缺少映射：' + file);
    expected = expected.replaceAll(online + file, online + paths.get(file));
  }
  check(expected === outsidePrelude(replacement), '开局控制器或其他非媒体内容有差异，拒绝覆盖');
}

export function prepareCandidate(source, paths, replacement, html, publishedRegex) {
  const original = decodeCard(source);
  check(original.format === 'png', '输入须为角色卡 PNG');
  const card = structuredClone(original.card);
  const { opening, bubble, phone } = targets(card);
  const prior = opening.replaceString.replace(/\r\n/g, '\n');
  check(replacement === '```\n' + html + '```', '正则替换文本与 index.html 不一致');
  const baseHash = sha(prior);
  const alternate = publishedRegex?.id === regexId && publishedRegex.replaceString?.replace(/\r\n/g, '\n');
  if (alternate && (baseHash === regexBase || prior === alternate)) {
    check(alternate.startsWith('```\n') && alternate.endsWith('```'), '独立正则缺少代码围栏');
    replacement = alternate;
    html = alternate.slice(4, -3);
  }
  check(openingBases.has(baseHash) || prior === replacement, '开局正则已有独立修改，不能覆盖，请先合并');
  check(validateScripts(html, 'opening').length === 3, '开局脚本数量异常');
  checkOpeningScope(prior, replacement, paths);
  const dialogue = patchPortraits(bubble.replaceString, paths);
  const avatars = patchPortraits(phone.content, paths);
  const emblems = fixEmblems(avatars.body);
  const changes = { opening: prior !== replacement, bubbleUrls: dialogue.count, terminalUrls: avatars.count, emblemMime: emblems.count };
  if (changes.opening) opening.replaceString = replacement;
  bubble.replaceString = dialogue.body;
  phone.content = emblems.body;
  const host = validateScripts('<!doctype html><script type="module">\n' + phone.content + '</script>', 'terminal');
  check(host.length === 1 && host[0] === '\n' + phone.content, '终端脚本在 HTML 解析后不一致');
  const changed = Object.values(changes).some(Boolean);
  const bytes = changed ? encodeCard(original, card) : source;
  const result = decodeCard(bytes);
  check(isDeepStrictEqual(result.png, original.png) && isDeepStrictEqual(result.card, card), 'PNG 载荷回读校验失败');
  const before = targets(original.card), after = targets(result.card);
  after.opening.replaceString = before.opening.replaceString;
  after.bubble.replaceString = before.bubble.replaceString;
  after.phone.content = before.phone.content;
  check(isDeepStrictEqual(result.card, original.card), '非目标字段被改变');
  return { bytes, report: { changed, changes, sourceSHA256: sha(source), candidateSHA256: sha(bytes), size: bytes.length } };
}

function main(args) {
  const { values } = parseArgs({ args, options: {
    input: { type: 'string' }, out: { type: 'string' }, write: { type: 'boolean' },
    'dry-run': { type: 'boolean' }, help: { type: 'boolean' },
  } });
  const usage = 'node scripts/角色卡兼容更新/media-webp.mjs --input 旧卡.png [--dry-run | --out 新候选.png --write]';
  if (values.help) return console.log(usage);
  check(values.input && !(values.write && values['dry-run']) && (!values.write || values.out), usage);
  const input = fs.realpathSync(values.input);
  const out = values.out && path.resolve(values.out);
  if (out) check(/\.png$/i.test(out) && !fs.existsSync(out), '输出必须是不存在的新 PNG 文件');
  const paths = checkedPaths(JSON.parse(text(path.join(root, 'media-webp.json'))));
  const { bytes, report } = prepareCandidate(fs.readFileSync(input), paths,
    text(path.join(openingDir, '正则替换文本.txt')), text(path.join(openingDir, 'index.html')),
    JSON.parse(text(path.join(openingDir, 'regex/opening-rakudai-asterisk-preview.regex.json'))));
  const write = values.write && report.changed;
  if (write) {
    check(sha(fs.readFileSync(input)) === report.sourceSHA256, '源卡在校验期间发生变化');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, bytes, { flag: 'wx' });
    check(sha(fs.readFileSync(out)) === report.candidateSHA256, '候选文件回读校验失败');
  }
  console.log(JSON.stringify({ mode: write ? 'candidate' : values.write ? 'unchanged' : 'dry-run', ...report }, null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { main(process.argv.slice(2)); }
  catch (err) { console.error(err.message); process.exitCode = 1; }
}
