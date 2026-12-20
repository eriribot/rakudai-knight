import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAKUDAI_INITIAL_STATE } from '../世界书规则/MVU/schema.mjs';
import { copyLegacyChat, inspectLegacyChat } from './copy-legacy-chat.mjs';

const state = structuredClone(RAKUDAI_INITIAL_STATE);
Object.assign(state.系统, { 开局状态: '已建档', 主角模式: '自定义角色' });
state.玩家.姓名 = '样例';
Object.assign(state.场景, { 当前章: '终章', 阶段: '已结束', 已发生事件: {
  入学: { 卷号: 1, 章段: '第一章', 结果: '已完成', 参与者: [], 知情者: [] },
} });
state.人际.甲 = { 关系: '同学', 态度印象: '', 好感: 77, 支援度: 10, 羁绊阶段: 'S', 变化依据: '' };
const earlier = structuredClone(state);
Object.assign(earlier.场景, { 当前章: '第二章', 阶段: '进行中' });
const slot = stat_data => ({ stat_data, schema: { old: true }, initialized_lorebooks: { old: [] },
  display_data: { untouched: true }, delta_data: {}, unknown: [1, 2] });
const reply = { is_user: false, is_system: false, mes: '回复乙', swipe_id: 1, swipes: ['回复甲', '回复乙'],
  variables: [slot(earlier), slot(state)] };
const encode = row => Buffer.from([
  { chat_metadata: { integrity: 'fixture', extras: [1] }, character_name: '角色', user_name: '用户' },
  { is_user: false, mes: '上一轮', variables: [{ ...slot(earlier), schema: 'legacy' }] },
  row, { is_user: true, mes: '用户', variables: [slot(earlier)] },
  { is_user: false, is_system: true, mes: '系统' },
].map(obj => JSON.stringify(obj)).join('\r\n') + '\r\n');
const bytes = encode(reply);
const expected = { world: 'rakudai', volume: 1, chapter: '终章', phase: '已结束', order: 105,
  messageId: 1, swipeId: 1, messages: 4, snapshots: 4, relationships: 1, events: 1 };
assert.deepEqual(inspectLegacyChat(bytes), expected);
assert.equal(inspectLegacyChat(encode({ ...reply, swipe_id: 0 })).order, 102);
for (const patch of [
  row => { row.swipe_id = -1; },
  row => { delete row.swipe_id; },
  row => { row.variables.pop(); },
  row => { row.variables[1].schema = null; },
  row => { row.variables[1].stat_data.系统.作品 = null; },
  row => { row.variables[1].stat_data.系统.结构版本 = 3; },
  row => { row.variables[0].stat_data.系统.结构版本 = 99; },
  row => { row.variables[1].stat_data.场景.当前章 = '未知章节'; },
  row => { row.variables[1].stat_data.场景.已发生事件.入学.卷号 = 2; },
  row => { row.variables[1].stat_data.人际.甲.羁绊阶段 = '无效'; },
  row => { row.variables[1].stat_data = RAKUDAI_INITIAL_STATE; },
]) {
  const invalid = structuredClone(reply);
  patch(invalid);
  assert.throws(() => inspectLegacyChat(encode(invalid)));
}
assert.throws(() => inspectLegacyChat(Buffer.concat([bytes, Buffer.from('{')])));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-chat-'));
const source = path.join(root, '源档.jsonl'), targetDir = path.join(root, '双作');
const run = (...args) => JSON.parse(execFileSync(process.execPath, [
  fileURLToPath(new URL('./copy-legacy-chat.mjs', import.meta.url)), '--source', source, '--target-dir', targetDir, ...args,
], { encoding: 'utf8' }));
try {
  fs.mkdirSync(targetDir);
  fs.writeFileSync(source, bytes);
  const preview = run();
  assert.equal(preview.status, 'preview');
  assert.deepEqual(preview.summary, expected);
  assert.throws(() => copyLegacyChat({ source, targetDir: root }));
  const options = { source, targetDir, apply: preview.sha256 };
  fs.appendFileSync(source, '\n');
  assert.throws(() => copyLegacyChat(options), /重新预览/);
  assert.deepEqual(fs.readdirSync(targetDir), []);
  fs.writeFileSync(source, bytes);
  const copied = run('--apply', preview.sha256);
  assert.equal(copied.status, 'copied');
  assert.deepEqual(fs.readFileSync(copied.output), bytes);
  assert.deepEqual(fs.readdirSync(targetDir), [path.basename(copied.output)]);
  assert.equal(copyLegacyChat(options).status, 'already-present');
  fs.writeFileSync(copied.output, 'changed');
  assert.throws(() => copyLegacyChat(options), /拒绝覆盖/);
  assert.equal(fs.readFileSync(copied.output, 'utf8'), 'changed');
  assert.deepEqual(fs.readFileSync(source), bytes);
  fs.writeFileSync(path.join(targetDir, '已改名.jsonl'), bytes);
  assert.equal(copyLegacyChat(options).status, 'already-present');
} finally {
  // 只清理本次新建的临时目录内文件。
  for (const entry of fs.readdirSync(targetDir)) fs.unlinkSync(path.join(targetDir, entry));
  fs.rmdirSync(targetDir);
  fs.unlinkSync(source);
  fs.rmdirSync(root);
}
console.log('PASS: 整档复制字节一致，活动回复、卷章、事件、人际校验通过，已验证预览、拒绝覆盖与重复导入。');
