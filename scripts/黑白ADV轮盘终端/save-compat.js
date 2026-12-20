// The v3 discriminator predates 作品. This entry is available before business
// selection. Never issue a story transition, MVU command or native settlement.
export function createSaveCompatibility({ context, snapshot, busy, helper, storage, prepare, refresh }) {
  let writing = false;
  const json = JSON.stringify;
  const equal = (a, b) => json(a) === json(b);
  const stale = () => { throw new Error('聊天、回复页或变量已变化，请重新检测。'); };
  function read() {
    if (busy()) throw new Error('请等待生成与变量更新结束，再检测存档。');
    const ctx = context(), snap = snapshot(), source = snap?.source;
    const id = source?.messageId, swipe = source?.swipeId, row = ctx?.chat?.[id];
    const char = ctx?.characters?.[ctx.characterId], chatId = ctx?.getCurrentChatId?.() ?? ctx?.chatId;
    if (!row || snap.pending || !char?.avatar || !chatId || ctx.groupId != null ||
        source.chatId !== chatId || !Number.isInteger(id) || !Number.isInteger(swipe) || swipe < 0 ||
        row.is_user || row.is_system || (row.swipe_id ?? 0) !== swipe || !Array.isArray(row.variables)) {
      throw new Error('请在单人聊天的最新助手回复保存完成后重试。');
    }
    const pack = structuredClone(row.variables[swipe]);
    // Early native exports use this literal sentinel. Keep it byte-for-byte.
    const knownSchema = pack?.schema === '没有用别管这个' ||
      (pack?.schema && typeof pack.schema === 'object' && !Array.isArray(pack.schema));
    if (!pack?.stat_data?.系统 || !knownSchema) {
      throw new Error('当前回复缺少完整的 MVU 变量包，已保持原样。');
    }
    const key = 'rk:save:v3:' + json([char.avatar, chatId, id, swipe]);
    return { ctx, char, chatId, id, swipe, row, key, pack, length: ctx.chat.length,
      text: row.mes, date: row.send_date, count: row.swipes?.length ?? 1 };
  }
  function check(s, expected = s.pack) {
    const now = read();
    if (now.ctx.chat !== s.ctx.chat || now.row !== s.row || now.key !== s.key ||
        now.length !== s.length || now.text !== s.text || now.date !== s.date ||
        now.count !== s.count || !equal(now.pack, expected)) stale();
  }
  function upgraded(pack) {
    const next = structuredClone(pack), state = next.stat_data;
    if (state?.系统?.结构版本 !== 3 || state.系统.开局状态 !== '已建档' ||
        Object.hasOwn(state.系统, '作品') || state.场景?.当前卷 !== 1) throw new Error('只支持已建档的落第第一卷 v3。');
    state.系统.结构版本 = 4;
    for (const event of Object.values(state.场景.已发生事件)) {
      if (Object.hasOwn(event, '卷号')) throw new Error('旧档已有卷号，请离线核对。');
      event.卷号 = 1;
    }
    return next;
  }
  function backup(s) {
    return { key: s.key, date: s.date, text: s.text, pack: s.pack };
  }
  function getRestore(s) {
    const saved = JSON.parse(storage().getItem(s.key) || 'null');
    if (!saved) return null;
    if (saved.key !== s.key || saved.text !== s.text || saved.date !== s.date ||
        !equal(upgraded(saved.pack), s.pack)) throw new Error('当前回复已变化，不能用旧备份覆盖后续进度。');
    return saved.pack;
  }
  function describe(s) {
    const state = s.pack.stat_data, system = state.系统, scene = state.场景;
    const label = '第 ' + s.id + ' 楼 · 回复 ' + (s.swipe + 1) + ' · ';
    if (system.开局状态 === '待建档') return label + '尚未建档，保留开场设置。';
    if (system.开局状态 !== '已建档') return label + '未识别的开局状态，仅可查看。';
    if (system.结构版本 === 3) return label + '旧版 v3，请先预览迁移差异。';
    if (system.结构版本 !== 4) return label + '旧版或未知结构，请离线核对。';
    const world = resolveTerminalWorld(state);
    if (!world) return label + 'v4 · 作品尚未确定，保留原值。';
    return label + 'v4 · ' + (world === 'asterisk' ? '学战' : '落第') + ' · ' +
      (scene.当前卷 ? '第 ' + scene.当前卷 + ' 卷 · ' : '') + scene.当前章 + ' · ' + scene.阶段 +
      '\n可直接续玩，无需迁移。' + (scene.近期位置 === undefined ? '人物位置将在后续互动时记录。' : '');
  }
  async function preview(restore = false) {
    const s = read(), state = s.pack.stat_data;
    const current = describe(s);
    if (!restore && state.系统.结构版本 !== 3) return { text: current + '\n没有需要写入的变更。' };
    if (s.id !== s.length - 1 || !Array.isArray(s.row.swipes) || s.row.swipes[s.swipe] !== s.text) {
      throw new Error('请在没有待处理消息的最新助手回复页操作。');
    }
    let target;
    if (restore) {
      target = getRestore(s);
      if (!target) throw new Error('本浏览器没有这条回复的迁移备份。');
    } else {
      // Use the existing controller for strict legacy validation only. Its
      // normalized candidate would also rewrite chapter aliases and schema.
      const valid = await prepare(s.id);
      check(s);
      if (valid.status !== 'migration-required' || !equal(valid.before, state)) stale();
      target = upgraded(s.pack);
    }
    const count = Object.keys(state.场景.已发生事件).length;
    const detail = restore ? '恢复 v3 原始变量包，撤销本次升级。'
      : 'v3 → v4，给 ' + count + ' 条旧事件补上第 1 卷卷号。备份保存在本浏览器。';
    return { text: '第 ' + s.id + ' 楼 · 回复 ' + (s.swipe + 1) + '\n' + detail +
      '\n保留卷章、阶段、人际关系和其他回复。', restore, commit: () => write(s, target, restore) };
  }
  async function verifyDisk(s, expected) {
    const file = s.chatId + '.jsonl';
    const rows = (await helper('getChatHistoryDetail')([{ file_name: file, ch_name: s.char.name, avatar_url: s.char.avatar }], false))?.[file];
    check(s, expected);
    if (rows?.length !== s.length || !rows.every((row, i) => {
      const live = s.ctx.chat[i];
      return row.mes === live.mes && (row.swipe_id ?? 0) === (live.swipe_id ?? 0) &&
        equal(row.swipes, live.swipes) && equal(row.variables, live.variables);
    })) throw new Error('酒馆文件与当前聊天不一致，请先核对存档。');
  }
  async function write(s, target, restore) {
    if (writing) throw new Error('正在处理存档，请稍候。');
    writing = true;
    let submitted = false;
    try {
      check(s);
      const update = helper('updateVariablesWith');
      if (!update || !helper('getChatHistoryDetail') || typeof s.ctx.saveChat !== 'function') {
        throw new Error('缺少同步更新或酒馆回读接口，已停止。');
      }
      await verifyDisk(s, s.pack);
      check(s);
      if (restore) {
        if (!equal(getRestore(s), target)) stale();
      } else {
        const value = json(backup(s)), store = storage(), previous = store.getItem(s.key);
        if (previous && previous !== value) throw new Error('已有其他迁移备份，已停止以防覆盖。');
        store.setItem(s.key, value);
        if (store.getItem(s.key) !== value) throw new Error('备份校验失败，未迁移。');
      }
      const result = update(current => {
        check(s);
        if (!equal(current, s.pack)) stale();
        submitted = true;
        return structuredClone(target);
      }, { type: 'message', message_id: s.id });
      if (result?.then) throw new Error('请使用同步变量接口。');
      check(s, target);
      await s.ctx.saveChat();
      check(s, target);
      await verifyDisk(s, target);
      refresh(restore ? '已恢复 v3 备份并核对酒馆存档。' : '已迁移至 v4 并核对酒馆存档。');
    } catch (error) {
      if (!submitted) throw error;
      const reason = '已提交，未能确认保存。备份已保留，请核对后再操作。';
      refresh(reason);
      throw new Error(reason);
    } finally { writing = false; }
  }
  return { detect: () => describe(read()), preview };
}

let saveCompatPanel, saveCompatOwner;
function mountSaveCompatibility(parent) {
  const doc = parent.ownerDocument;
  const owner = HW.SillyTavern?.getContext?.().chat?.at(-1);
  if (saveCompatPanel?.ownerDocument === doc && saveCompatOwner === owner) {
    parent.prepend(saveCompatPanel);
    return;
  }
  saveCompatOwner = owner;
  const service = createSaveCompatibility({
    context: () => HW.SillyTavern.getContext(), snapshot: readSnapshot,
    busy: () => SS.destroyed || !SS.visible || SS.iframe?.contentDocument !== doc || generationPending ||
      correctionMainBusy() || correctionJob || correctionAutoTurn || limeNativeStarting || panelBusy || rosterEditBusy,
    helper: fn, prepare: messageId => stateService().prepareMigration({ messageId }),
    storage: () => HW.localStorage,
    refresh: text => {
      terminalStateReader?.clear();
      emit({ type: 'vars' });
      notify({ title: '存档兼容', body: text });
    },
  });
  const box = doc.createElement('details');
  saveCompatPanel = box;
  box.id = 'rk-save-compat';
  box.className = parent.id === 'ax-content' ? 'ax-panel' : 'card1';
  box.innerHTML = `<style>
    /* During the slide-in, focus must not scroll the entire screen stack sideways. */
    #stack:has(#rk-save-compat){overflow:clip}
    #rk-save-compat{min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;margin-bottom:14px}
    #rk-save-compat summary{cursor:pointer;font-weight:600;font-size:16px;line-height:1.6;min-height:44px;padding:9px 0;box-sizing:border-box}
    #rk-save-compat p{color:inherit;font-size:14px;line-height:1.65;white-space:pre-line;margin:6px 0 14px}
    #rk-save-compat div{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr))}
    #rk-save-compat button[data-save="restore"]{grid-column:1/-1}
    #rk-save-compat button{min-width:0;min-height:44px;padding:9px 5px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:1.5;white-space:normal;cursor:pointer;touch-action:manipulation}
    #rk-save-compat button[hidden]{display:none}
    #rk-save-compat button:disabled{opacity:.52}
    #rk-save-compat button[data-save="confirm"]{background:var(--ax-accent,var(--ink,#d9eef8));color:var(--card,#0a1c29)}
  </style><summary>存档兼容</summary><p role="status" aria-live="polite">只检查当前回复，预览不会改动存档。</p>
    <div><button type="button" data-save="detect">检测当前存档</button>
    <button type="button" data-save="preview">预览迁移差异</button>
    <button type="button" data-save="restore">恢复备份</button>
    <button type="button" data-save="confirm" hidden>备份并迁移</button>
    <button type="button" data-save="cancel" hidden>取消</button></div>`;
  const status = box.querySelector('p'), buttons = [...box.querySelectorAll('button')];
  let plan = null, pending = false;
  function render(next, text) {
    plan = next;
    status.textContent = text;
    for (const button of buttons) {
      button.hidden = ['cancel', 'confirm'].includes(button.dataset.save) !== Boolean(plan);
      if (button.dataset.save === 'confirm') button.textContent = plan?.restore ? '确认恢复 v3' : '备份并迁移';
    }
  }
  function detect() {
    try { render(null, service.detect()); }
    catch (error) { render(null, error.message); }
  }
  box.addEventListener('toggle', () => {
    if (box.open && statePanel && preferDrawer()) statePanel.open = false;
    if (!pending) detect();
  });
  box.addEventListener('click', async event => {
    const action = event.target.closest('button')?.dataset.save;
    if (!action || pending) return;
    pending = true;
    buttons.forEach(b => { b.disabled = true; });
    try {
      if (action === 'confirm' && plan) {
        status.textContent = '正在核对酒馆存档…';
        await plan.commit();
        detect();
      } else if (action === 'restore' || action === 'preview') {
        const next = await service.preview(action === 'restore');
        render(next.commit ? next : null, next.text);
      } else detect();
    } catch (error) {
      render(null, String(error.message || '无法处理该存档。').slice(0, 180));
    } finally {
      pending = false;
      buttons.forEach(b => { b.disabled = false; });
    }
  });
  parent.prepend(box);
}
