import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, test } from 'node:test';
import { INITIAL_STATE, RAKUDAI_INITIAL_STATE, prepareStateMigration } from '../../世界书规则/MVU/schema.mjs';
import { resolveTerminalWorld } from './terminal-world.mjs';
import { createSaveCompatibility } from './save-compat.js';

// The terminal inlines this function in the same scope as save-compat.js.
globalThis.resolveTerminalWorld = resolveTerminalWorld;
after(() => { delete globalThis.resolveTerminalWorld; });
const { z } = createRequire(import.meta.url)('../../output/worldbook-calibration/dev/node_modules/zod');
const clone = structuredClone;

function legacy() {
  const state = clone(RAKUDAI_INITIAL_STATE);
  state.系统 = { 结构版本: 3, 开局状态: '已建档', 主角模式: '自定义角色' };
  state.玩家.姓名 = '测试玩家';
  delete state.玩家.成长;
  delete state.玩家.魔人觉醒;
  const event = 章段 => ({ 章段, 结果: '已经发生', 参与者: ['同伴'], 知情者: [] });
  state.场景 = { 当前卷: 1, 当前章: '终章', 阶段: '已完成', 时间: '傍晚', 地点: '校园',
    已发生事件: { 相遇: event('第一章'), 决赛: event('第四章') } };
  state.人际.同伴 = { 关系: '同伴', 态度印象: '既有印象', 性别: '女性', 好感: 502,
    支援度: 181, 羁绊阶段: 'C', 恋爱阶段: '暧昧', 好感突破依据: '旧依据', 变化依据: '旧记录' };
  state.$internal = { retained: true };
  return state;
}

function fixture(state = legacy()) {
  const pack = { stat_data: state, schema: { custom: '保留旧字段' }, initialized_lorebooks: { 旧书: true },
    display_data: { shown: true }, delta_data: { diff: 1 }, external: { other: ['保留'] } };
  const row = { mes: '当前回复', send_date: '2025-01-01', swipe_id: 1,
    swipes: ['其他回复', '当前回复'], variables: [clone(pack), pack] };
  const char = { name: '测试角色', avatar: 'dual.png' };
  const ctx = { characterId: 0, characters: [char], chatId: 'old-v0.02',
    chat: [{ mes: '历史回复', variables: [clone(pack)] }, { is_user: true, mes: '用户输入' }, row],
    async saveChat() { f.saves++; if (!f.discard) f.disk = clone(ctx.chat); } };
  const f = { row, ctx, disk: clone(ctx.chat), backups: new Map(), messages: [],
    reads: 0, writes: 0, saves: 0, prepared: 0, busy: false, pending: false };
  const store = {
    getItem: key => f.backups.get(key) ?? null,
    setItem: (key, value) => f.backups.set(key, value),
  };
  const helpers = {
    async getChatHistoryDetail(files, group) {
      const file = ctx.chatId + '.jsonl';
      assert.deepEqual(files, [{ file_name: file, ch_name: char.name, avatar_url: char.avatar }]);
      assert.equal(group, false);
      f.reads++;
      return { [file]: clone(f.disk) };
    },
    updateVariablesWith(update, scope) {
      assert.deepEqual(scope, { type: 'message', message_id: 2 });
      assert.equal(f.backups.size, 1, 'writing requires a verified backup');
      const next = update(clone(row.variables[row.swipe_id]));
      assert.equal(next.then, undefined);
      f.writes++;
      row.variables[row.swipe_id] = next;
      return next;
    },
  };
  const service = createSaveCompatibility({
    context: () => ctx,
    snapshot: () => ({ pending: f.pending, source: { chatId: ctx.chatId, messageId: 2, swipeId: row.swipe_id } }),
    busy: () => f.busy, helper: name => helpers[name], storage: () => store,
    prepare: async id => {
      assert.equal(id, 2);
      f.prepared++;
      const preview = prepareStateMigration(row.variables[row.swipe_id].stat_data, z);
      // The existing controller normalizes this alias again after migration.
      preview.state.场景.阶段 = '已结束';
      return preview;
    },
    refresh: message => f.messages.push(message),
  });
  return Object.assign(f, { service, store, helpers });
}

test('v3 预览无写入，确认后只补版本和两条卷号，恢复时逐字段还原完整变量包', async () => {
  const f = fixture(), before = clone(f.ctx.chat), expected = clone(before);
  const migrated = expected[2].variables[1].stat_data;
  migrated.系统.结构版本 = 4;
  for (const event of Object.values(migrated.场景.已发生事件)) event.卷号 = 1;
  assert.match(f.service.detect(), /v3/);
  const plan = await f.service.preview();
  assert.match(plan.text, /2 条旧事件/);
  assert.equal(f.prepared, 1);
  assert.deepEqual([f.writes, f.saves, f.backups.size], [0, 0, 0]);
  assert.deepEqual(f.ctx.chat, before);
  await plan.commit();
  assert.deepEqual(f.ctx.chat, expected);
  assert.deepEqual(f.disk, expected);
  assert.deepEqual(JSON.parse([...f.backups.values()][0]).pack, before[2].variables[1]);
  assert.deepEqual([f.reads, f.writes, f.saves], [2, 1, 1]);
  assert.match(f.service.detect(), /终章 · 已完成/);
  assert.equal((await f.service.preview()).commit, undefined);
  const undo = await f.service.preview(true);
  assert.equal(undo.restore, true);
  assert.deepEqual(f.ctx.chat, expected);
  await undo.commit();
  assert.deepEqual(f.disk, before);
  assert.deepEqual(f.ctx.chat, before);
  assert.deepEqual([f.reads, f.writes, f.saves], [4, 2, 2]);
});

test('双作品 v4、未选作品、空档及无法在线处理的旧档均保持原样', async () => {
  const old = prepareStateMigration(legacy(), z).state;
  const asterisk = clone(INITIAL_STATE);
  Object.assign(asterisk.系统, { 作品: 'asterisk', 开局状态: '已建档' });
  Object.assign(asterisk.场景, { 当前章: '第二卷·第四章', 阶段: '进行中' });
  for (const [state, label] of [
    [old, /落第.*终章.*已完成\n.*人物位置/], [asterisk, /学战.*第二卷·第四章/],
    [{ ...old, 系统: { ...old.系统, 作品: null } }, /作品尚未确定/], [clone(INITIAL_STATE), /尚未建档/],
    [{ ...old, 系统: { ...old.系统, 结构版本: 2 } }, /离线核对/],
    [{ ...old, 系统: { ...old.系统, 结构版本: 99 } }, /离线核对/],
  ]) {
    const f = fixture(state);
    assert.match(f.service.detect(), label);
    assert.equal((await f.service.preview()).commit, undefined);
    assert.deepEqual(f.ctx.chat, f.disk);
    assert.deepEqual([f.prepared, f.writes, f.saves, f.backups.size], [0, 0, 0, 0]);
  }
});

for (const [name, change] of [
  ['v3 跨卷', f => { f.row.variables[1].stat_data.场景.当前卷 = 2; }],
  ['v3 混入学战标记', f => { f.row.variables[1].stat_data.系统.作品 = 'asterisk'; }],
  ['缺少 schema', f => { delete f.row.variables[1].schema; }],
  ['活动页无变量', f => { delete f.row.variables[1]; }],
  ['变量槽不是数组', f => { f.row.variables = { ...f.row.variables }; }],
  ['回复仍在等待 MVU', f => { f.pending = true; }],
  ['最新消息为用户输入', f => { f.ctx.chat.push({ is_user: true, mes: '未完成' }); }],
]) {
  test(name + '，不提供迁移操作', async () => {
    const f = fixture();
    change(f);
    const before = clone(f.ctx.chat);
    await assert.rejects(f.service.preview());
    assert.deepEqual(f.ctx.chat, before);
    assert.equal(f.backups.size, 0);
  });
}

for (const [name, change] of [
  ['切换聊天', f => { f.ctx.chatId = 'another'; }],
  ['切换回复', f => { f.row.swipe_id = 0; f.row.mes = f.row.swipes[0]; }],
  ['其他插件改动变量包', f => { f.row.variables[1].external.other.push('更新'); }],
  ['开始生成', f => { f.busy = true; }],
  ['酒馆里另一条回复已变化', f => { f.disk[2].variables[0].schema.custom = '已修改'; }],
  ['无法回读酒馆', f => { delete f.helpers.getChatHistoryDetail; }],
  ['备份空间不足', f => { f.store.setItem = () => { throw new Error('QuotaExceededError'); }; }],
  ['备份静默失败', f => { f.store.setItem = () => {}; }],
]) {
  test('预览后' + name + '，拒绝写入', async () => {
    const f = fixture(), plan = await f.service.preview();
    change(f);
    const before = clone(f.ctx.chat);
    await assert.rejects(plan.commit());
    assert.deepEqual(f.ctx.chat, before);
    assert.deepEqual([f.writes, f.saves, f.backups.size], [0, 0, 0]);
  });
}

test('早期原生 schema 标记可识别，原样迁移并恢复', async () => {
  const f = fixture();
  f.row.variables[1].schema = '没有用别管这个';
  f.disk = clone(f.ctx.chat);
  const before = clone(f.ctx.chat);
  await (await f.service.preview()).commit();
  assert.match(f.service.detect(), /可直接续玩/);
  assert.equal(f.row.variables[1].schema, '没有用别管这个');
  await (await f.service.preview(true)).commit();
  assert.deepEqual(f.ctx.chat, before);
});

test('重复确认不会重复写入，后续进度不能被旧备份覆盖', async () => {
  const f = fixture(), plan = await f.service.preview();
  await Promise.all([plan.commit(), assert.rejects(plan.commit(), /正在处理/)]);
  await assert.rejects(plan.commit(), /已变化/);
  f.row.variables[1].stat_data.场景.阶段 = '进行中';
  await assert.rejects(f.service.preview(true), /后续进度/);
  assert.deepEqual([f.writes, f.saves], [1, 1]);
});

test('酒馆保存未落盘，明确标记为未确认并保留原备份', async () => {
  const f = fixture(), plan = await f.service.preview();
  f.discard = true;
  await assert.rejects(plan.commit(), /未能确认保存/);
  assert.match(f.messages.at(-1), /备份已保留/);
  assert.deepEqual(JSON.parse([...f.backups.values()][0]).pack, f.disk[2].variables[1]);
  assert.deepEqual([f.reads, f.writes, f.saves], [2, 1, 1]);
});
