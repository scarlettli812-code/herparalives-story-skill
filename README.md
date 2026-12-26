# 她的平行人生 · 原创互动故事

写给负责故事馆上新的作者和编辑。从一句灵感开始，先写成小说，再做成可以重玩的故事。创作由读取说明的模型和作者完成。Node 脚本负责核对、导出与回放。成品可离线选择，游玩时无需调用模型。

**开始创作**　让创作助手读取 [SKILL.md](skills/herparalives-story-studio/SKILL.md) 和它指向的参考资料，或把整个 [herparalives-story-studio](skills/herparalives-story-studio) 目录交给支持该格式的工具，保留目录结构。可以直接发这句话。

> 给她的平行人生写一篇全新的女性互动故事。其他由你决定，给我完整试玩版。

也可以加一个具体处境，如“台风天，全镇的婚席都挤到了她家的小饭馆”。只给一个主题也能写。用户明确要求改写、评审或接站时再进入对应流程。

v0.3.0 默认只交付一份试玩成品。五章原创每条路线以 10,000–12,000 字为目标，验收范围 9,500–13,500。后两章分别至少为同线前三章平均的 70%。[脚本验收](skills/herparalives-story-studio/references/qa.md)处理可计算的问题，[独立审稿](skills/herparalives-story-studio/references/review.md)核对现场、角色和回望，最多两轮定向返修。每篇自行决定分歧点和结局数量。

## 在电脑上试跑

建议使用 Node.js 24。仓库根目录执行 `node --test` 和 `bash tools/smoke.sh` 即可离线复测，无需 npm 安装、密钥或网站权限。以下命令会保留一份三章微型示例，适合第一次了解文件格式。再次运行请换新目录。

```bash
STUDIO=skills/herparalives-story-studio
node examples/rain.mjs work/rain
node "$STUDIO/scripts/story.mjs" work/rain/story.json --test work/rain/tests.json --review \
  --timeline work/rain/chronology.json --routes work/rain/routes.json --out work/rain/release --ts
node tools/verify-reader.mjs work/rain/story.json work/rain/tests.json work/rain/release/play.html \
  work/rain/chronology.json work/rain/routes.json
node "$STUDIO/scripts/manuscript.mjs" work/rain/story.json AAA,BBB work/rain/read.txt work/rain/chronology.json
```

打开 `work/rain/release/play.html`，读完后点回某次决定，换个回答，再点「返回改选前」。在封面输入页脚的字母序列可恢复到下一次决定，跨设备只需保存这串字母。没有自动云存档。手机文件预览器可能不运行脚本，可改读 `read.txt`。

## 每篇新作的文件

| 文件 | 用途 |
|---|---|
| story.json | 标准故事源稿，含主结局的完整正文和回望 |
| reader.json | 全选项 longNotes，可选局部对照 variants，详见[格式](skills/herparalives-story-studio/references/release.md) |
| tests.json | 章节预期、单题改选、必须出现与禁止串入的经历、各章篇幅目标 |
| chronology.json、routes.json | 可选。事件时间与补充评语、快速进入某段前情的入口，留在本地 |
| play.html、手机 TXT | 从同一份正文导出的交互书和指定路线顺读稿 |
| audit.md、reading.json | 编辑复读清单、逐屏记录和可复现的最短最长路线 |
| release/story.json、故事 ID.ts | 同一份展开后的主站数据，剥离本地评语和导航。接入用其中一份 |

### 测试局部对照与标准导出

第二个小样故意使用三章、每次二选、仅一个主结局有局部场景。运行以下命令即可同时生成带对照的试玩页与不含私有字段的 JSON、TS。

```bash
STUDIO=skills/herparalives-story-studio
node examples/with-variants.mjs work/mixed
node "$STUDIO/scripts/story.mjs" work/mixed/story.json --reader work/mixed/reader.json --test work/mixed/tests.json --review --out work/mixed/release --ts
```

在封面输入 AAA 看局部对照，BAA 看独立结局。仅有新版试玩页时，用 `node "$STUDIO/scripts/story.mjs" play.html --out site` 即可取出标准 JSON 和 TS。手边有已装依赖的可信主站目录时，在导出命令后追加 `--site "$SITE_ROOT"`，或执行 `SITE_ROOT=/path/to/trusted/site bash tools/smoke.sh`。后者还核对两种导出文件和主站行程逻辑，不需要把主站代码放进这里。

新稿放在被忽略的 `work/` 下。完整原创使用第二个命令示例，替换为新作品目录，把 `editorial.mode` 设为 `original`，填入自己的章节计划和情节证据。详见[创作与复读](skills/herparalives-story-studio/references/replay.md)、[读量与用例格式](skills/herparalives-story-studio/references/reading.md)、[站点核对](docs/site.md)、[变更记录](CHANGELOG.md)。

工作流只用仓库自造的小样。小说全文、个人素材、生成页和审读结果留在仓库外。仓库分支的变化不会更新已安装的副本，也不会向主站发布内容。

### 在 Chrome 中检查窄屏

GitHub Actions 还会用无头 Chrome 在 375×812 与 1280×900 两个视口运行自造小样，检查最大字号、长回响、多段间隔、横向溢出、选项、回望、回退、改选恢复、自动续读及手动续读。视口检查不能替代真实手机的触控和文件打开测试。装有 Chrome 时，本地运行 `node tools/browser-smoke.mjs`。默认程序名 google-chrome，其他安装位置可通过 CHROME_BIN 指向 Chrome 可执行文件。

私稿也可以在本地用相同方法检查，如 `node tools/browser-smoke.mjs work/rain/story.json AAA work/rain/chronology.json work/rain/routes.json`。替换成完整按键和相应数据。工具从 JSON 重建本地临时页面，不加载外来的 HTML，不上传作品。
