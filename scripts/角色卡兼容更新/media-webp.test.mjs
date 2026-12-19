import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { checkedPaths, checkOpeningScope, fixEmblems, patchPortraits } from './media-webp.mjs';

const site = 'https://eriribot.github.io/rakudai-knight/';
const files = ['title-screen-8k.png', 'rakudai-logo.png', 'resource/no19.jpg', 'default-avatar.jpeg'];
const paths = new Map(files.map((file, index) => [file, 'media/test' + index + '.webp']));

test('only quoted remote portraits and frame URLs change, including nested JSON', () => {
  const key = 'resource/knightavatars/shield-frame.png';
  const before = site + key;
  const after = site + 'media/123.webp';
  const smoke = url => JSON.stringify({ imageUrl: url, file: key }) + " url('" + url + "')";
  const preserve = ['"https://other.test/' + key + '"', '"' + before + '?v=2"', key, before].join(' ');
  const replacements = new Map([[key, 'media/123.webp']]);
  const patch = patchPortraits(JSON.stringify(smoke(before)) + preserve, replacements);
  assert.equal(patch.count, 2);
  assert.equal(patch.body, JSON.stringify(smoke(after)) + preserve);
  assert.deepEqual(patchPortraits(patch.body, replacements), { body: patch.body, count: 0 });
});

test('only the five verified embedded WebP emblems get MIME fixes', () => {
  const image = fs.readFileSync(new URL('../../map/assets/atlas/rakudai/logo.webp', import.meta.url)).toString('base64');
  const schools = ['seidoukan', 'gallardworth', 'jielong', 'rewolf', 'arlequint'];
  const icons = mime => schools.map(s => s + ": 'data:image/" + mime + ";base64," + image + "'").join(', ');
  const keep = ", icon: 'data:image/png;base64,AA=='";
  const patch = fixEmblems(icons('png') + keep);
  assert.equal(patch.count, 5);
  assert.equal(patch.body, icons('webp') + keep);
  assert.equal(fixEmblems(patch.body).count, 0);
  assert.throws(() => fixEmblems(icons('png').replace(image, 'AA==')), /编码异常/);
  assert.throws(() => fixEmblems(icons('png').replace('jielong', 'other')), /五枚/);
});

test('manifest cannot point outside the repository media directory', () => {
  for (const [from, to] of [['../a.png', 'media/123.webp'], ['a.png', 'media/../invalid.webp'], ['a.png', site + 'media/123.webp']]) {
    assert.throws(() => checkedPaths({ version: 1, paths: { [from]: to } }), /路径无效/);
  }
});

test('unrelated opening edits are rejected even with matching OP anchors', () => {
  const prior = [
    '.lk-opening-video-backdrop { old }', '      .lk-opening-screen::before { }',
    'id="lkOpeningVideoBackdrop" old class="lk-prelude-stage lk-opening-stage"',
    'controller()', 'var openingMediaBase = old', '<!-- ================= 古典轻小说 BGM -->',
    'main()', ...files.map(file => site + file),
  ].join('\n');
  let next = prior.replaceAll('old', 'new');
  for (const [file, target] of paths) next = next.replaceAll(site + file, site + target);
  checkOpeningScope(prior, next, paths);
  checkOpeningScope(next, next, paths);
  for (const needle of ['controller()', 'main()', 'media/test0.webp']) {
    assert.throws(() => checkOpeningScope(prior, next.replace(needle, 'other'), paths), /拒绝覆盖/);
  }
  assert.throws(() => checkOpeningScope(prior, next + 'var openingMediaBase = other', paths), /重复/);
});
