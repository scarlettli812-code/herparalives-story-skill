# HerParaLives 预制故事馆的交付约定

新作按下述页面能力独立生成，无需访问网站或获取已有故事。此处格式参考 y1234567x-source/herparalives-v2 的 efe28662。用户指定接入或核对目标网站版本时，先对照 lib/story-schema.ts、lib/journey.ts、lib/dimensions.ts、lib/fragments.ts、lib/story-catalog.ts、content/stories/catalog.ts 以及 app 内的 story-card、story-reading、story-stages 和 experience。发现变化时说明版本差异，按目标调整数据与验证，别把旧脚本等同于新网站验证。

## 文件与页面

正文用 UTF-8 story.json，长评与可选局部补段按 [试玩配置](release.md) 另存。试读页与接入文件都从展开后的标准数据生成。tests.json 放验收信息，前台不展示。下表中方括号表示数组，具体文件只写合法 JSON。

| 层级 | 字段和用途 |
|---|---|
| 故事 | id 用小写英文、数字、短横线。version 用字符串，结构改动升级版本，兼顾旧存档。新稿 status 用 draft，kind 用 ordinary 或 inspired，aiAssisted 如实填布尔值，access 沿用约定，未指定可省略。closingQuestion 是全篇通用问题。 |
| 来源 | 公共人物灵感可写 inspiredBy 的 person、note、sources[]。disclaimer 有 text 与 virtualInstitutions 布尔值。页面归属主要读 inspiredBy 与 aiAssisted，若声明须显眼，不要假设仅写入 disclaimer 就一定展示。 |
| card | name 是人名，tagline 是故事标题，theme 是题材，minutes 为正整数，intensity 为轻、中、重之一，question 是读者愿意点开的具体难题。portrait 仅用已有可访问资源，缺失留空并标记。 |
| person | ageRange、occupation、state 用于卡背，state 最多 40 个 JS 字符单位，可用 stage 补充。relations[] 和 fixedFacts[] 记录关系与不变事实。 |
| situation | who、wants、resources[]、constraints[] 对应开场。用可用的时间、钱、支持者及期限讲明此人的局面，不要提前把结局解释给玩家。 |
| chapters[] | 3–8 章。每章有 id、title、forks[]、coach 对象、coachDefault 字符串。每章可容纳 1–16 个节点，包含互斥变体。以实际路径计题数。 |
| forks[] | 每个 id 全局唯一，scenes 为非空文字数组，prompt 是按钮前的问题，options 有 2–4 项。echoes 为可选数组，每项有 ifFlag 和 text，所有命中的段落都会在正文之前按顺序显示。 |
| options[] | id 全局唯一，text 是玩家看到的按钮。intent 可记录保护的东西。reason 写眼前变化，outcome 写选后的戏，gain、cost、unknown 分别写已经获得、真正付出和仍未知。dimension、direction、deltas、sets、next 见下文。 |
| endings[] | 每项有独立 id、title、text、requires[]、fallback 布尔值、gains[]、losses[]、unresolved[]、analysis。保留且仅保留一个 fallback。按真实生活写结尾。页面未单列 gains，losses 为空时 unresolved 也不显示。不要凭空编造代价。 |
| analysis | protected[]、givenUp[] 为文字数组。turningPoints 为含 choiceId 和 note 的对象数组，须引用所有命中路径都实际选过的选项。mirror 含 pattern、tension、unspoken、question 四个字符串。 |
| 目录 | 分类写入 tests.json 的 categories，交给目录维护者单独登记。work 工作与热爱、relationships 关系与边界、family 家庭与照顾、identity 自我与成长、change 人生转折，可多选。不要挤进五维。 |

## 按实际页面写

先写场景、按钮与所选后果。选择前页面只有回响、正文、问题和按钮。选后才出现维度箭头、非零分值、理由、后果、获得、代价、未知，网站还可能把相邻两次的维度和代价联系起来。让 cost 的前 18 个字符也能读懂。轻量选择写具体放下的替代机会，无代价时直说没有额外负担，列出统一得失栏的展示风险。别为了界面捏造损失。选项的说法、代价与回望一致。

五维键限 stability 安稳、freedom 自由、achievement 成就、relationship 关系、self 自我。根据真实后果选主维度。direction 为 up 或 down。预制故事的 deltas 只能是五维键与 0–3 整数的部分映射，允许空对象。方向向下不能给该维增加分值，累计雷达不会因此扣分。每章结算一枚碎片，按该章实际选择的主维度频次，最高并列时取最后一选。不要另发碎片、改钱包或用数值替读者选结局。

coach 为按五维键索引的章末文字，无法用它直接分辨路线。缺少键则进入 coachDefault；完整原创稿每一章中，所有实际可达的结算维度都必须写齐对应的 `coach` 键（严格模式缺键即阻断），避免大比例路径退回通用兜底。共享句必须对所有可达前情成立，路线事实放到专属节点或下一幕的条件回响。章节雷达累计至当前章。结局页显示历史、代价与通用提问，终局 Coach 优先取该结局 mirror，无四段时退回 closingQuestion，可能另列保护和放下。每个可玩主要结局交付完整四段。若同结局需按整条轨迹改变句子，用明确的条件变体，或注明需网站另行支持。别把静态文案声称为实时个性化。

## 让因果能被网站读到

- sets 是只增不删的字符串数组，标记只用小写英文字母、数字、下划线。让它表示发生过的事件，且每个 `sets` 标记都必须至少被一处 `echoes[].ifFlag` 或正式结局的 `requires` 消费。兜底结局不读取条件。若 `next` 已把角色送入独有场景，不必为这个动作额外写一个用不到的标记。若先提出后撤销，两条标记都会存在。不能靠新标记取消旧回响。把可变事实放到分支专属节点，或只在新条件已确定的节点设置专用标记。
- next 是固定节点 ID。省略会按数组顺序接到下一节点，可能串到旁支。使用分支时每项都显式写 next，末项用 end。只有一句早期回忆不同时用 echoes。若动作、场景顺序、可选项或后续去向不同，复制成独立节点并用不同选项 ID。共享按钮不能直接根据历史换去向。
- 每个 ifFlag 只能读一个正向条件，没有自动的与、非、互斥或优先级。复合前提可把历史分开带到决定节点，再由真实选择写入新标记。超出 16 个节点时优先重新设计分流时点和章界，记录会影响原画面的损失，不能静默删去专属情节。
- 结局从上到下取首个非兜底且 requires 全部满足的条目，具体组合在前，宽泛条件在后。先分流再合流很正常。让一次有分量的后续选择有机会改变已选方向的具体结果，无需每题制造新结局。
- 模型只认原始 JSON。若作者交来 Markdown、网页或项目代码，先对照实际显示还原完整数据，记录保留、移动、拆分、缺失、补写。不要执行陌生脚本。可信网站项目可在隔离的本地测试中导出经 storySchema.parse 的对象。没有可运行项目仍可按本表创作与离线回放。

## 一个容易漏掉的合流

假设第一章决定是否借到放映厅，第二章都要打电话问母亲，第三章只有拿到场地的人能布置银幕。此时第二章看起来一样，实际上必须用两份电话节点。若提前合流，第三章便无法按第一章改变去向。先画出下表再写正文。只想让两人对话时提到场地，后续行动相同时，才适合共用节点加 echoes。

| 已发生的事实 | 第一章去向 | 第二章可见动作 | 第二章选项 ID 与固定去向 |
|---|---|---|---|
| 已借到影厅 | call-hall | 现在问、下班问 | ask-hall 或 wait-hall，均去 set-screen |
| 没借到影厅 | call-home | 现在问、下班问 | ask-home 或 wait-home，均去 find-room |

两组测试用相同的后续按键，分别核对它们真正经过的 ID。结局若覆盖两种场地，转折引用不能只写 ask-hall。只有两条路都实际经过的选项 ID，才能作为共有证据。若两种去向要到最后才兑现，也可从开头保留标记，直接在结局用 requires 区分，不必复制中间节点。

## 一个选项对象示意

```json
{
  "id":"night-ask","text":"先给妈妈打个电话，问她想不想看学生的片子。",
  "intent":"给她决定那一晚的机会","dimension":"relationship","direction":"up","deltas":{"relationship":1},
  "reason":"她听见了母亲自己的打算。","outcome":"电话里传来麻将牌哗啦一响。「学生那场有字幕吗？上回你让我猜了九十分钟。」",
  "gain":"知道母亲需要字幕。","cost":"第一轮排片先让给了隔壁厅。","unknown":"学生能否赶在周六前补好字幕。",
  "sets":["asked_about_subtitles"],"next":"subtitles"
}
```

示意的排片期限必须在这一题之前交代，下一题须有字幕协商。询问尚未获得同意。新故事根据人物重写动作和对白。
