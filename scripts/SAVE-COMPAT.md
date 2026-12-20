# 双作品 v0.22 存档兼容

在黑白或六花轮盘进入 **设置 → 存档兼容**。手机端的剧情栏默认折叠，点标题仍能展开。

- v4 可以直接读档。没有作品键的已建档 v4 按落第读取，明确未选作品的档案保持待选择。缺少近期位置时，等后续当面互动再记录。
- 旧版落第第一卷 v3 先点「预览迁移差异」，核对楼层与回复页，再点「备份并迁移」。只修改最新助手回复当前页的结构版本，并给旧事件补第一卷卷号。其他回复保留原格式。迁移不会触发剧情结算。
- 「恢复备份」先预览，再确认。备份包含该回复的完整变量包和正文，保存在当前浏览器、当前酒馆地址的本地存储中。更换设备、换地址或清除网站数据后无法从该浏览器读取。必须仍在原回复且变量与迁移结果一致。继续游玩后不能覆盖新进度。
- v2、未知结构、资料不完整或生成中的回复不允许在线迁移。核对失败时先检查当前回复和文件，避免重复提交。

## 发布与核对

保留角色卡、主世界书、聊天的独立备份和 SHA-256。下列命令从项目根目录运行。终端自测沿用项目的 Zod 依赖。暂存工具使用本机 SillyTavern 自带的 PNG 读写器。

```powershell
npm ci --prefix output/worldbook-calibration/dev
node --test scripts/黑白ADV轮盘终端/save-compat-test.mjs
node scripts/check-copy-legacy-chat.mjs
node scripts/check-dual-419.mjs
node scripts/check-recent-positions.mjs
node scripts/stage-save-compat.mjs <酒馆安装目录> <备份目录> <全新暂存目录>
```

备份目录应含 `characters/落第x学战v0.22.png` 和 `worlds/落第x学战v0.21.json`。暂存只接入存档组件和手机布局，并在内外世界书 UID 10、41 各加一行。它验证两个 PNG 载荷、其余图片块、419 条书目及 217 条剧情。重复打包请重新从原始备份开始。部署前在隔离酒馆中验证，替换前再比对正式文件与原备份的哈希。

## 从旧角色复制整档

对已建档的 v4 聊天，先预览，再用预览给出的 SHA-256 确认。目标应是双作品角色已有的聊天目录。

```powershell
node scripts/copy-legacy-chat.mjs --source <旧聊天.jsonl> --target-dir <目标目录>
node scripts/copy-legacy-chat.mjs --source <旧聊天.jsonl> --target-dir <目标目录> --apply <SHA-256>
```

新副本的文件名含作品、章节顺序和源文件摘要。保留原文件和全部回复页，禁止覆盖同名存档。第一次在新角色中打开副本时，MVU 可能登记主世界书。对照卷章、阶段、人际及事件确认进度。切勿将聊天、私人备份、个性化角色卡或完整世界书提交到公开仓库。
