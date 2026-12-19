# Pages OP 原片部署

网页继续使用 `https://eriribot.github.io/rakudai-knight/op.mp4`。构建时将 V6 原片放在这个路径，因此已导入的开局页面和旧卡无需修改视频地址。

V6 原片以 `rakudai-asterisk-v6-720p.mp4` 存放在 GitHub Release `mv-v6-original`。Git 仓库保留代码和配置；原片不进入普通 Git 对象。构建不转码，以 `pages-op.json` 中的 **116002353 字节和 SHA-256** 验证下载内容，保持原视频和音频的全部字节。本地 `op.mp4`、DLC 原片与其他素材均不会被构建脚本修改。

仓库 Settings → Pages 的部署来源应设为 **GitHub Actions**。推送 `main` 或手动运行 `Deploy Pages with original V6 OP` 后，工作流构建并部署 `_site/`。其他分支不能通过本工作流发布。

为控制站点大小，仅在部署产物中排除以下开发资料；它们仍保留在 Git 仓库和本地：

- `.agents/`、`.obsidian/`、`.playwright-cli/`：开发技能、编辑器状态和浏览器测试资料。
- `DLC/MV工程/`：剪辑工程、素材和检查截图。
- `DLC/学战研究/`：研究工作区及本地插图目录链接。
- `scratch/`：临时研究及脚本草稿。
- `39688/`：原始 EPUB 资料。
- `output/playwright/`：浏览器验证截图和检查页面。
- `output/imagegen/`：生成图研究与中间结果。
- `resource/knightavatars/research/`：头像考据原始资料。
- `output/asterisk-chapter-alignment-20261106/`：旧实机导出与排查资料。
- `output/asterisk-injector-v2-20261109/before/`、`output/asterisk-avatars-20261110/before/`、`output/bubble-ayato-alias-20261110/before/`：三次组件更新前的历史备份。
- `output/asterisk-avatar-audit-20261116/`：头像检索和核验记录。

2026-11-19 另按 `pages-op.json` 排除 **322 个已审计文件，约 60.76 MiB**：三处专用记录目录使用 `exclude_prefixes`，16 个旧终端包和 21 个原文 TXT 使用 `exclude_files`。这些文件继续由 Git 跟踪，仍可供本地构建、测试和回溯使用：

| 范围 | 文件数 | Pages 减少 |
| --- | ---: | ---: |
| MVU 历史构建记录 | 109 | 34.55 MiB |
| v1.3.0–v1.3.15 旧终端 JSON | 16 | 15.36 MiB |
| 正文气泡与终端验证记录 | 176 | 6.92 MiB |
| 根目录落第原文 TXT | 21 | 3.92 MiB |

三个目录为 `世界书规则/MVU/构建记录/`、`scripts/正文气泡/验证记录/`、`scripts/黑白ADV轮盘终端/验证记录/`，以后新增的记录也不发布。其余 37 项只匹配完整相对路径，不支持通配符，不会误伤以后新增的现行终端包。旧终端 v1.3.1、v1.3.6、v1.3.15 仍被检查器或历史打包器读取；根目录原文仍被 `check-story-catalogue.py` 使用，因此这里只停发 Pages，不取消 Git 跟踪。既有 Pages 下载或报告链接会失效，查看这些记录应改用 GitHub 仓库路径。

以 `1aef922` 的 Git 文件大小为基准，双界地图上线后又从 Pages 排除 **264 项，合计 66.52 MiB**。以下路径仍由 Git 跟踪。排除清单只减少站点发布体积，Git 仓库与历史提交大小不变。

| 范围 | 文件数 | Pages 减少 |
| --- | ---: | ---: |
| 骑士头像制作原稿、上色稿与合成中间图 | 36 | 26.98 MiB |
| 地图概念稿 `map/assets/concept-mockup.jpg` | 1 | 0.34 MiB |
| `output/` 中的源图、评审资料、测试截图和历史备份 | 227 | 39.19 MiB |

新增 12 个专用目录前缀覆盖 186 项，另按完整文件名排除 78 项，详见 `pages-op.json`。混有发布包的目录只排除已核对的备份、测试副本和截图。保留 `output/chapter-v4/` 的正式卡、世界书、更新包及迁移说明引用的原卡备份和验收副本。后续请把正式资源放在排除目录之外。

核对仓库历史中的卡包、网页与 14 版骑士头像清单后，保留了全部在用的 `imageUrl`、`prepared/`、头像外框、开局图及旧地图运行资源。镰仓场景、四季图和 `resource/bicycle-images-v2/` 也保留原地址，兼顾仓库外旧卡。被排除的制作资料在 Pages 上不再提供，头像说明中的原稿链接请在 GitHub 仓库内打开。

另有 **25 本 DLC 学战及外传 EPUB，约 127.77 MiB**，改为本地研究资料并停止 Git 跟踪；文件本身保留在本机。它们不进入上述 322 项名单，因为 Pages 只复制 Git 已跟踪文件。干净克隆不再含这 25 本书，需要重新做原书研究或提取时，另行准备本地原书。原 EPUB 的 GitHub 当前分支下载和 Pages 地址不再提供，既有历史提交仍可能保存旧版本。运行开局使用独立图片资源，不从 EPUB 在线读取内容。

`.git`、`.github` 元数据也不发布。其余已跟踪文件按原路径复制，并保留 `.nojekyll`。运行时头像、背景音乐、`DLC/插图/` 和应用页面不变；研究文档指向保留在 Git 的资料应在 GitHub 仓库中查看。站点体积以每次构建的摘要为准，计划体积超过 **950 MiB** 时构建直接失败。目录前缀和精确文件名单先按路径判定，之后只检查实际发布输入的符号链接与越界路径。

部署使用 `actions/deploy-pages@v5.0.1`（Node.js 24）。2026-11-10 的失败发生在 GitHub 端 `syncing_files` 阶段：构建与上传成功，但同步超过 10 分钟。精简上述开发目录和历史备份约 51.45 MiB，以减少同步负担；不将此认定为已经证明的超时根因。GitHub Pages 本身有 10 分钟部署限制，不靠调大 Action 的等待时间绕过。

## 新旧卡的图片地址

`media-webp.json` 的 `paths` 将旧图片地址映射到 `media/<WebP 文件 SHA-256 前 20 位>.webp`。相同内容共用一个新地址。新开局、头像清单、画廊与对战页面使用新地址。源 PNG/JPEG 和卡内原始引用继续发布，`legacy` 额外记录当前卡中无需转码的旧路径。构建会检查旧地址存在、新文件大小更小、文件头和内容哈希正确。不要直接替换哈希文件，也不要把承载卡数据的 PNG 当成插图。

本次使用 cwebp 的 `-lossless -exact -metadata icc` 生成候选，比较完整解码 RGBA、分辨率、ICC 和方向。只提交运行页面使用的无损 WebP。更新图片时先保留旧图和旧 WebP，再将新文件的路径同步到清单与使用方。画廊保留原始 rel_path、size、filename 供旧工具使用，新增 webp、webp_bytes 供浏览。手机播放原版 OP 时只加载主视频，静态背景与开局复用同一张图。

本地先检查计划（不复制、不下载）：

```bash
python scripts/build-pages.py --dry-run
```

用本地 V6 原片执行完整构建：

```bash
python scripts/build-pages.py --output _site --op-file "DLC/学战都市×落第骑士英雄谭_联合MV_V6_动作帧修复720p.mp4"
```

输出目录必须不存在或为空；脚本不会清空目录。构建失败后可换一个新的输出目录重试。普通构建不传 `--op-file`，会下载并核验 Release 原片。

更换 OP 时先上传新的 Release 附件，再更新 `pages-op.json` 的 URL、字节数和 SHA-256；不要只替换附件而继续沿用旧校验值。
