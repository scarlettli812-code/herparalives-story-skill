# 主站接口核对

使用 Node 24，在本工具仓库根目录执行 `SITE_ROOT=/path/to/site bash tools/smoke.sh`。或在作品导出命令中提供 `--reader reader.json --site /path/to/site --ts`，再用 `node tools/verify-reader.mjs story.json tests.json release/play.html chronology.json routes.json /path/to/site reader.json` 测试。时间表与预设可以用 - 占位。验证器对照导出目录下 JSON、TS 的数据字面量和可信模板，调用真实 storySchema，并逐条对照 journey。不会执行输入 HTML 或生成的 TS。只运行离线检查时报告中的 storySchema 与 journey 为 false。

接入只取 release 下的展开文件。离线试玩的长评、局部对照、改选还原和阅读进度不会随故事数据改变主站界面。

只读对照 [herparalives-v2 的 efe28662](https://github.com/y1234567x-source/herparalives-v2/tree/efe28662bc67f02eb58f7383a274a2d509c315fb)。以下结论限该提交。每次接入前核对目标分支和 schema。

| 代码 | 接入时的注意事项 |
|---|---|
| lib/story-schema.ts、lib/dimensions.ts | 故事馆用 storySchema，3–8 章，每章可容纳 1–16 个含变体的节点，每节点 2–4 项。五维增量限整数 0–3。个人故事另外允许负数。direction 和代价分开核实 |
| lib/journey.ts | 按 next 或默认顺序行走，flags 决定结局。主站取首个匹配，完整稿检查要求恰好一个正式结局。主站 maxPathLength 会重复遍历汇合后的子图，长篇接入前单独测量性能 |
| lib/fragments.ts | 每次真实跨章结算一枚碎片。按出现次数，若最高并列则取最后所选的维度。章末 coach 缺项用 coachDefault |
| lib/local-library.ts、app/experience.tsx | 当前本地存档只按 storyId 和实际 choiceIds 逐屏恢复，ID 最长 100 个字符，至多 40 项。迁移前保留旧 ID 和路径语义，升级版本号本身不会迁移记录 |
| app/story-reading.tsx、app/story-stages.tsx、app/story-card.tsx | 主站与独立页各自排版。主站有创作来源、维度反馈和转折评语的显示逻辑。aiAssisted 记录实际来源，独立页不自动显示分数、箭头和来源。显式免责声明仍保留 |
| content/stories/catalog.ts | 故事数据导入、分类和上架需由主站维护者单独处理。时间表和跳读入口只交给本地编辑 |

## 验证范围

在受信任、版本明确的本地主站副本上，使用 Node.js 24 执行下面命令。缺少时间表或预设时用一个短横线代替相应参数。

```sh
node tools/verify-reader.mjs story.json tests.json release/play.html chronology.json routes.json /path/to/site
```

它先按当前模板重建并逐字核对 HTML，在模拟 DOM 中点击每条用例，再与主站旅程逐步比对节点、累计五维、章末碎片和结局。最后一个参数省略时只跑独立阅读器。该参数会导入那个目录的旅程模块，请只使用已检查过的本地工程。

这项测试不运行主站完整构建、Zod 解析、登录、数据库读写或正式部署。导出的 .ts 是按该目录层级生成的接入候选。在目标工程检查依赖、分类和旧存档，确认最慢路线的首屏、回退、改选、结局和移动端显示后再讨论发布。
