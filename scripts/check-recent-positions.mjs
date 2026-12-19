import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { INITIAL_STATE, RAKUDAI_INITIAL_STATE, createSchema } from '../世界书规则/MVU/schema.mjs';
import { installRakudaiNativeMvu, normalizeRecentPositions, positionContinuity, recentPositionHistory } from './rakudai-mvu-native.mjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const { z } = createRequire(import.meta.url)('../output/worldbook-calibration/dev/node_modules/zod');
const schema = createSchema(z, { normalizeRelationships: false });
const callbacks = new Map();
const chat = [];
const host = {
  SillyTavern: { getContext: () => ({ characterId: 0, chat }) },
  Mvu: { events: { VARIABLE_UPDATE_STARTED: 'start', VARIABLE_UPDATE_ENDED: 'end', COMMAND_PARSED: 'commands' } },
  waitGlobalInitialized: async () => {},
  eventOn: (type, fn) => {
    callbacks.set(type, fn);
    return { stop: () => callbacks.delete(type) };
  },
};
const listener = await installRakudaiNativeMvu(host);
assert.equal(listener.state, 'ready', listener.message);

function sample(world) {
  const state = structuredClone(world === 'asterisk' ? INITIAL_STATE : RAKUDAI_INITIAL_STATE);
  Object.assign(state.系统, { 作品: world, 开局状态: '已建档', 主角模式: '自定义角色' });
  Object.assign(state.场景, { 阶段: '进行中', 当前章: '第一章', 时间: '午后', 地点: '学园门口' });
  state.玩家.姓名 = '测试·玩家';
  if (world === 'asterisk') state.玩家.学战 = {
    学园ID: 'seidoukan', 能力身份: '星脉世代', 能力机制: '', 共通限制: '', 招式: {}, 星辰力: { 说明: '' },
    校内序列: { 状态: '未上榜', 名次: null }, 武装: { 类别: '不使用武装', 名称: '', 使用条件: '' },
  };
  return state;
}
const row = (姓名, 地点 = '学园门口', 时间 = '午后') => ({ 姓名, 地点, 时间 });
const bad = [
  null, '坏记录', row('玩家'), row('测试・ 玩家'), row('　'), row('·'), row('甲', null), row('乙', ' '),
  row('坏时间', '广场', 1), row('过长地点', '地'.repeat(129)), row('过长时间', '广场', '时'.repeat(65)),
  row('名'.repeat(49)), { ...row('附加属性'), 备注: '额外字段' }, { ...row('保留键'), constructor: '禁止' },
];
const input = [...bad, row(' 甲·乙 '), row('甲 ・ 乙', '旧址'), row('甲•乙'), row('丙'), row('丁'), row('戊'), row('己')];
const expected = [row('甲·乙'), row('丙'), row('丁'), row('戊')];
assert.strictEqual(normalizeRecentPositions(expected, '测试'), expected);
for (const world of ['rakudai', 'asterisk']) {
  const previous = { stat_data: sample(world) };
  const saved = structuredClone(previous);
  const legacy = structuredClone(previous);
  callbacks.get('end')(legacy, previous);
  assert.ok(!Object.hasOwn(legacy.stat_data.场景, '近期位置'));
  assert.ok(!Object.hasOwn(schema.parse(legacy.stat_data).场景, '近期位置'));
  for (const [rows, result] of [[input, expected], [null, []], [bad, []], [[], []]]) {
    const current = structuredClone(previous);
    Object.assign(current.stat_data.场景, { 地点: '新地点', 近期位置: rows });
    const original = structuredClone(current);
    assert.deepEqual(schema.parse(current.stat_data).场景.近期位置, result);
    assert.deepEqual(current, original);
    current.display_data = { 场景: { 近期位置: '原补丁' } };
    current.delta_data = { 场景: { 近期位置: '原补丁' } };
    callbacks.get('end')(current, previous);
    assert.deepEqual(current.stat_data.场景.近期位置, result);
    assert.equal(current.stat_data.场景.地点, '新地点');
    if (rows === input) {
      assert.equal(current.display_data.场景.近期位置, JSON.stringify(expected));
      assert.equal(current.delta_data.场景.近期位置, JSON.stringify(expected));
    }
    const list = current.stat_data.场景.近期位置;
    callbacks.get('end')(current, previous);
    assert.strictEqual(current.stat_data.场景.近期位置, list);
  }
  assert.deepEqual(previous, saved);
  const state = sample(world);
  state.场景.时间 = '2013-05-10 17:00';
  const here = row('甲', '学园门口', state.场景.时间);
  const elsewhere = row('乙', '学园广场', state.场景.时间);
  state.场景.近期位置 = [here, elsewhere];
  const reply = (i, data = state) => ({mes:'回复'+i, swipe_id:1, variables:[{stat_data:sample(world)}, {stat_data:structuredClone(data)}]});
  chat.splice(0, chat.length, reply(0), {is_user:true}, reply(1), {is_system:true}, reply(2), reply(3));
  const sandbox = { window:{ RakudaiMvuNative:{ recentPositionHistory, positionContinuity } } };
  vm.runInNewContext(readFileSync(new URL('./黑白ADV轮盘终端/terminal-atlas.js',import.meta.url),'utf8'), sandbox);
  const read = (id, data=state, pending=false) => JSON.parse(JSON.stringify(sandbox.recentAtlasPositions(
    {state:data, source:{messageId:id}, pending}, chat, world, x=>x, x=>x
  )));
  assert.equal(read(4)[0].here,true);
  assert.equal(read(4)[1].here,false);
  assert.deepEqual(read(5), [], '连续复制三次，不能自动续期');
  const current = {stat_data:structuredClone(state)};
  callbacks.get('commands')(current, [], '回复3');
  current.stat_data.场景.近期位置[1].时间='2013-05-10 17:05';
  callbacks.get('end')(current, {stat_data:state});
  assert.deepEqual(current.stat_data.场景.近期位置.map(p=>p.姓名), ['乙']);
  chat[2].swipe_id=0;
  assert.equal(read(5).length,2,'只取活动回复页');
  chat[2].swipe_id=1;
  chat[2].variables[1].stat_data.场景.地点='别处';
  assert.equal(read(4)[0].here,false,'折返原地点不得认定仍同场');
  assert.deepEqual(read(4,state,true),[]);
  const legacyState = structuredClone(state);
  delete legacyState.场景.近期位置;
  legacyState.场景.日程={约定:{状态:'进行中',地点:'学园门口',参与者:['不能猜']}};
  assert.deepEqual(read(4,legacyState),[]);
  const hidden = structuredClone(state);
  hidden.系统.已删除人物=['甲'];
  hidden.人际['乙']={名册隐藏:true};
  assert.deepEqual(read(4,hidden),[]);
  for(const time of ['2013-05-11 08:01','2013-05-10 16:50']) {
    const otherTime=structuredClone(state);
    otherTime.场景.时间=time;
    assert.deepEqual(read(4,otherTime),[]);
  }
  assert.equal(listener.lastRejected, undefined);
  const unknown = sample(world);
  unknown.场景.近期位置信息 = [];
  assert.equal(schema.safeParse(unknown).success, false);
}
listener.destroy();
assert.equal(callbacks.size, 0);
console.log('PASS: 近期位置在双作品 N04 与独立 schema 中限四人、去重、隔离坏记录，并兼容缺字段的旧档。');
