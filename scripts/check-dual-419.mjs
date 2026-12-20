import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { patchDual419 } from './patch-dual-419.mjs';

// Reconstruct the two pre-update texts from the maintained templates. Never
// commit a player card, its worldbook, or a conversation as a fixture.
function fixture(updated = false) {
  const main = '落第x学战v0.21';
  const rows = Array.from({ length: 419 }, (_, uid) => ({
    uid, comment: (uid >= 100 && uid < 317 ? '[剧情]' : '') + '条目' + uid,
    order: uid, content: '自定义正文' + uid, disable: uid > 300, extra: { keep: true },
  }));
  for (const [uid, name, comment, order, marker, eol] of [
    [10, '变量更新规则', '[MVU]变量更新规则', 498, '地图定位', '\n'],
    [41, '变量输出格式', '[MVU]变量更新格式', 497, '近期位置', '\r\n'],
  ]) {
    const source = readFileSync(new URL(`../世界书规则/MVU/${name}.txt`, import.meta.url), 'utf8').split(/\r?\n/);
    assert.equal(source.filter(line => line.includes(marker)).length, 1);
    const content = source.filter(line => updated || !line.includes(marker)).join(eol) + '用户自定尾注';
    Object.assign(rows[uid], { comment, order, content });
  }
  const entries = rows.map(({ uid, order, disable, content, comment }) => ({
    id: uid, insertion_order: order, enabled: !disable, comment, content, extensions: { unrelated: [1, 2, 3] },
  }));
  const card = { data: { name: '落第x学战v0.22', extensions: { world: main }, character_book: { name: main, entries } } };
  const book = { entries: Object.fromEntries(rows.map(row => [row.uid, row])), custom: 42 };
  return { card, book };
}

const before = fixture(), after = fixture(true);
const input = structuredClone(before);
assert.deepEqual(patchDual419(input.card, input.book), {
  changed: [10, 41], external: [10, 41], embedded: [10, 41], entries: 419, plot: 217,
});
assert.deepEqual(input, after);
assert.deepEqual(patchDual419(input.card, input.book).changed, []);
assert.deepEqual(input, after);

// The ordinary updater can already have patched the external book alone.
const partial = { card: structuredClone(before.card), book: structuredClone(after.book) };
assert.deepEqual(patchDual419(partial.card, partial.book), {
  changed: [10, 41], external: [], embedded: [10, 41], entries: 419, plot: 217,
});
assert.deepEqual(partial, after);

const failures = [
  (rows, copies, data) => { data.extensions.world = '落第骑士英雄谭v0.21'; },
  (rows, copies, data) => { data.character_book.name = '另一份世界书'; },
  rows => { delete rows[418]; },
  (rows, copies) => { copies.pop(); },
  (rows, copies) => { copies.reverse(); },
  (rows, copies) => { rows[418].uid = copies[418].id = 202; },
  (rows, copies) => { rows[10].comment = copies[10].comment = '已改名'; },
  (rows, copies) => { rows[41].disable = true; copies[41].enabled = false; },
  (rows, copies) => { rows[41].order = copies[41].insertion_order = 496; },
  (rows, copies) => { rows[201].order = copies[201].insertion_order = 999; },
  (rows, copies) => { copies[212].content += '外部没有的剧情'; },
  (rows, copies) => { copies[41].content += '仅卡内编辑'; },
  (rows, copies) => { rows[41].content = copies[41].content = '缺少锚点'; },
  (rows, copies) => { rows[41].content = copies[41].content += '近期位置另行约定'; },
  (rows, copies) => { rows[41].content = copies[41].content += '\n- 时间、地点、切入说明：字符串。\n'; },
];
for (const mutate of failures) {
  const { card, book } = structuredClone(before);
  mutate(book.entries, card.data.character_book.entries, card.data);
  const snapshot = structuredClone({ card, book });
  assert.throws(() => patchDual419(card, book));
  assert.deepEqual({ card, book }, snapshot);
}
console.log(`PASS: 419 entries, 217 plot entries, 2 exact lines, idempotence, partial sync and ${failures.length} fail-closed cases`);
