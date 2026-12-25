# 她的平行人生 · 原创互动故事

写给负责故事馆上新的作者和编辑。从一句灵感开始，先写成小说，再做成可以重玩的故事。创作由读取说明的模型和作者完成。Node 脚本负责核对、导出与回放。成品可离线选择，游玩时无需调用模型。

**开始创作**　让创作助手读取 [SKILL.md](skills/herparalives-story-studio/SKILL.md) 和它指向的参考资料，或把整个 [herparalives-story-studio](skills/herparalives-story-studio) 目录交给支持该格式的工具，保留目录结构。可以直接发这句话。

> 给她的平行人生写一篇全新的女性互动故事。其他由你决定，给我完整试玩版、手机顺读稿和网站故事数据。

也可以加一个具体处境，如“台风天，全镇的婚席都挤到了她家的小饭馆”。只给一个主题也能写。用户明确要求改写、评审或接站时再进入对应流程。

五章原创长篇按每位读者实际走到的路线验收。计划合计一万字及以上时，最短路线默认也要达到一万字。短篇、样稿或另有字数约定的作品见[篇幅设置](skills/herparalives-story-studio/references/reading.md)。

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
| story.json | 故事唯一正文来源。选择、回响、尾声、回望都在其中 |
| tests.json | 章节预期、单题改选、必须出现与禁止串入的经历、各章篇幅目标 |
| chronology.json、routes.json | 可选。事件时间与补充评语、快速进入某段前情的入口，留在本地 |
| play.html、手机 TXT | 从同一份正文导出的交互书和指定路线顺读稿 |
| audit.md、reading.json | 编辑复读清单、逐屏记录和可复现的最短最长路线 |
| 故事 ID.ts | 传入主站 storySchema.parse 的候选模块，需在目标工程再验证和登记 |

新稿放在被忽略的 `work/` 下。将示例命令的路径替换为新作品目录，把 `editorial.mode` 设为 `original`，填入自己的章节计划和情节证据。详见[创作与复读](skills/herparalives-story-studio/references/replay.md)、[读量与用例格式](skills/herparalives-story-studio/references/reading.md)、[站点核对](docs/site.md)、[变更记录](CHANGELOG.md)。

工作流只用仓库自造的小样。小说全文、个人素材、生成页和审读结果留在仓库外。仓库分支的变化不会更新已安装的副本，也不会向主站发布内容。

### 在 Chrome 中检查窄屏

GitHub Actions 还会用无头 Chrome 在 375×812 与 1280×900 两个视口运行自造小样，检查最大字号、长回响、多段间隔、横向溢出、选项、回望、回退、改选恢复、自动续读及手动续读。视口检查不能替代真实手机的触控和文件打开测试。装有 Chrome 时，本地运行 `node tools/browser-smoke.mjs`。默认程序名 google-chrome，其他安装位置可通过 CHROME_BIN 指向 Chrome 可执行文件。

私稿也可以在本地用相同方法检查，如 `node tools/browser-smoke.mjs work/rain/story.json AAA work/rain/chronology.json work/rain/routes.json`。替换成完整按键和相应数据。工具从 JSON 重建本地临时页面，不加载外来的 HTML，不上传作品。
