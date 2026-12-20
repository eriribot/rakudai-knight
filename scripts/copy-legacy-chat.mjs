// 离线复制整份聊天。只用 schema 验证，绝不把解析结果、默认值或重算的人际数据写回。
// 依赖安装命令为 npm ci --prefix output/worldbook-calibration/dev
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createSchema } from '../世界书规则/MVU/schema.mjs';
import { resolveMvuWorld, hasAsteriskNativeContract } from './rakudai-mvu-structure.mjs';
import { storyPosition, asteriskStoryPosition, STORY_ORDER_BASE } from './rakudai-story-catalog.mjs';

const { z } = createRequire(new URL('../output/worldbook-calibration/dev/package.json', import.meta.url))('zod');
const schema = createSchema(z, { normalizeRelationships: false });
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function inspectLegacyChat(bytes) {
  let rows;
  try {
    rows = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trimEnd().split(/\r?\n/).map(JSON.parse);
  } catch {
    throw new Error('无法完整读取 UTF-8 JSONL，请核对源文件。');
  }
  if (!object(rows.shift()?.chat_metadata)) throw new Error('缺少聊天元数据。');
  let snapshots = 0;
  for (const [id, row] of rows.entries()) {
    if (!object(row) || typeof row.mes !== 'string' || typeof row.is_user !== 'boolean' ||
        (row.is_system !== undefined && typeof row.is_system !== 'boolean') ||
        (row.variables !== undefined && !Array.isArray(row.variables))) throw new Error(`楼层 ${id} 的消息格式不完整。`);
    for (const slot of row.variables ?? []) {
      if (!object(slot) || !Object.hasOwn(slot, 'stat_data')) continue;
      if (slot.stat_data?.系统?.结构版本 !== 4) throw new Error(`楼层 ${id} 存在非 v4 档案。v3 请先在终端预览迁移，其他版本请离线核对。`);
      if (!slot.schema || !schema.safeParse(slot.stat_data).success) throw new Error(`楼层 ${id} 的 MVU 变量包或 v4 数据不完整。`);
      snapshots++;
    }
  }
  // 只认最新助手楼层当前页，禁止用旧楼层或另一页的状态替代待写入的回复。
  const messageId = rows.findLastIndex(row => !row.is_user && !row.is_system);
  const reply = rows[messageId];
  if (!reply) throw new Error('没有助手回复。');
  const count = reply.swipes === undefined ? 1 : Array.isArray(reply.swipes) ? reply.swipes.length : 0;
  const swipeId = reply.swipe_id === undefined && count === 1 ? 0 : reply.swipe_id;
  if (!Number.isInteger(swipeId) || swipeId < 0 || swipeId >= count) throw new Error('活动回复页标识无效。');
  const state = reply.variables?.[swipeId]?.stat_data;
  if (!state) throw new Error('当前回复尚未完成 MVU 写入。');
  if (state.系统.开局状态 !== '已建档') throw new Error('开场档无需复制。');
  const world = resolveMvuWorld(state);
  if (!world || (world === 'asterisk' && !hasAsteriskNativeContract(state))) throw new Error('当前作品或玩家资料不完整。');
  const { 当前卷: volume, 当前章: chapter, 阶段: phase, 已发生事件: events } = state.场景;
  const position = world === 'asterisk' ? asteriskStoryPosition(chapter) : storyPosition(volume, chapter);
  if (position < 0) throw new Error('当前卷章未匹配剧情目录。');
  return { world, volume, chapter, phase, order: STORY_ORDER_BASE[world] + position,
    messageId, swipeId, messages: rows.length, snapshots,
    relationships: Object.keys(state.人际).length, events: Object.keys(events).length };
}

export function copyLegacyChat({ source, targetDir, apply }) {
  if (path.extname(source).toLowerCase() !== '.jsonl' || !fs.lstatSync(source).isFile()) throw new Error('请指定普通 .jsonl 源文件。');
  const dir = fs.realpathSync(targetDir);
  if (!fs.statSync(dir).isDirectory() || path.relative(fs.realpathSync(path.dirname(source)), dir) === '') {
    throw new Error('请指定另一角色已存在的聊天目录。');
  }
  const bytes = fs.readFileSync(source);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (apply !== undefined && apply !== sha256) throw new Error('源档与确认值不一致，请重新预览。');
  const summary = inspectLegacyChat(bytes);
  const name = `旧档-${summary.world === 'asterisk' ? '学战' : '落第'}-${summary.order}-${sha256.slice(0, 16)}.jsonl`;
  const output = path.join(dir, name);
  const result = { sha256, summary, output };
  // 即使旧副本被玩家改了名，同一份内容也不重复导入。
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.jsonl$/i.test(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (fs.statSync(file).size === bytes.length && fs.readFileSync(file).equals(bytes)) {
      return { ...result, output: file, status: 'already-present' };
    }
  }
  if (fs.lstatSync(output, { throwIfNoEntry: false })) throw new Error('该副本已被修改或同名文件已存在，拒绝覆盖。');
  if (apply === undefined) return { ...result, status: 'preview' };

  // 先在目标目录写独立的非聊天文件。校验后以原子、不可覆盖的方式发布，绝不硬链接源档。
  const temporary = path.join(dir, `.${randomUUID()}.tmp`);
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, bytes);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    if (!fs.readFileSync(temporary).equals(bytes) || !fs.readFileSync(source).equals(bytes)) {
      throw new Error('暂存副本校验失败或原档已变化，请重新预览。');
    }
    fs.linkSync(temporary, output);
  } finally { fs.unlinkSync(temporary); }
  return { ...result, status: 'copied' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const usage = 'node scripts/copy-legacy-chat.mjs --source <旧聊天.jsonl> --target-dir <双作聊天目录> [--apply <预览的完整 SHA-256>]';
  try {
    const { values } = parseArgs({ options: {
      source: { type: 'string' }, 'target-dir': { type: 'string' }, apply: { type: 'string' }, help: { type: 'boolean' },
    } });
    if (values.help) console.log(usage);
    else {
      if (!values.source || !values['target-dir']) throw new Error(usage);
      console.log(JSON.stringify(copyLegacyChat({ source: values.source, targetDir: values['target-dir'], apply: values.apply }), null, 2));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
