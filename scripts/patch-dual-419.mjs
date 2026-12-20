// Narrow patch for the paired v0.22 PNG and its v0.21 primary worldbook.
// No I/O, no new book name, no replacement of complete MVU templates.
const primary = '落第x学战v0.21';
const rules = [
  {
    uid: 10, comment: '[MVU]变量更新规则', order: 498,
    anchor: '【剧情、事件与日程】', marker: '地图定位',
    line: '地图定位只记近3轮与玩家当面互动且位置明确的NPC，最近优先，最多4人。仅新增、移动、离场或到期后再次互动时整表更新，未变者保留原时间。离场去向不明删去，明确去向只记已到达处。转场不默认跟随，不从通讯、提及、日程或名册推断。无变化省略。',
  },
  {
    uid: 41, comment: '[MVU]变量更新格式', order: 497,
    anchor: '- 时间、地点、切入说明：字符串。', marker: '近期位置',
    line: '- /场景/近期位置（选填）: [{姓名,地点,时间}]，三项均为非空字符串。地点写完整场景名，时间用确认时的场景时间。首次 add，之后 replace，清空用 []。',
  },
];

function insertLine(content, { uid, anchor, line, marker }) {
  // Keep the existing line endings, including a possible mix of CRLF and LF.
  const lines = content.split(/(?<=\n)/);
  const anchors = lines.filter(row => row === anchor + '\n' || row === anchor + '\r\n');
  if (anchors.length !== 1) throw new Error(`UID ${uid} 插入位置缺失或不唯一`);
  const index = lines.indexOf(anchors[0]) + 1;
  if (content.includes(marker)) {
    if (content.split(marker).length !== 2 || lines[index]?.replace(/\r?\n$/, '') !== line) {
      throw new Error(`UID ${uid} 已有不同或重复的定位约定`);
    }
    return content;
  }
  lines.splice(index, 0, line + anchors[0].slice(anchor.length));
  return lines.join('');
}

/** Validate both complete parsed objects before applying either in-memory edit. */
export function patchDual419(card, book) {
  const data = card?.data, embedded = data?.character_book;
  if (data?.name !== '落第x学战v0.22' || data.extensions?.world !== primary || embedded?.name !== primary) {
    throw new Error('角色或主世界书绑定不符');
  }
  const rows = book?.entries, copies = embedded.entries;
  if (!rows || Array.isArray(rows) || Object.keys(rows).length !== 419 || !Array.isArray(copies) || copies.length !== 419) {
    throw new Error('需要内外各 419 条世界书');
  }
  const entries = Object.values(rows);
  for (const [i, row] of entries.entries()) {
    const copy = copies[i];
    if (!Number.isInteger(row?.uid) || rows[row.uid] !== row || copy?.id !== row.uid ||
        typeof row.comment !== 'string' || row.comment !== copy.comment ||
        !Number.isInteger(row.order) || row.order !== copy.insertion_order ||
        typeof row.disable !== 'boolean' || copy.enabled !== !row.disable ||
        typeof row.content !== 'string' || typeof copy.content !== 'string' ||
        (!rules.some(rule => rule.uid === row.uid) && row.content !== copy.content)) {
      throw new Error(`内外世界书第 ${i + 1} 项数据不符`);
    }
  }
  const plot = entries.filter(row => row.comment.startsWith('[剧情]'));
  if (plot.length !== 217 || ![102, 105, 201, 212].every(order => plot.filter(row => row.order === order).length === 1)) {
    throw new Error('双作品剧情条目数量或章节顺序不符');
  }
  const pending = [];
  const report = { changed: [], external: [], embedded: [], entries: entries.length, plot: plot.length };
  for (const rule of rules) {
    const { uid, comment, order } = rule, row = rows[uid];
    if (row?.comment !== comment || row.order !== order || row.disable ||
        entries.filter(entry => entry.comment === comment).length !== 1) {
      throw new Error(`UID ${uid} 的标题、顺序或开关不符`);
    }
    const copy = copies.find(entry => entry.id === uid);
    const content = insertLine(row.content, rule);
    if (insertLine(copy.content, rule) !== content) throw new Error(`UID ${uid} 存在定位约定以外的差异`);
    if (row.content !== content || copy.content !== content) report.changed.push(uid);
    for (const [key, entry] of [['external', row], ['embedded', copy]]) {
      if (entry.content === content) continue;
      report[key].push(uid);
      pending.push({ entry, content });
    }
  }
  for (const { entry, content } of pending) entry.content = content;
  return report;
}
