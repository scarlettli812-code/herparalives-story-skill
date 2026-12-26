# 从新作导出试玩与网站数据

正文源稿 story.json 始终遵守主站 storySchema，每个主结局都有自己的完整正文和四段 mirror，保持独立可读。日期和简评用 chronology.json，预设用 routes.json，长评与可选对照放 reader.json。绝不把 longNotes、variants 或自创字段混入 story.json。正文中有未知字段会报出位置，防止悄悄删掉作者内容。脚本只从已声明的字段装配标准数据。

## 最小试玩配置

```json
{
  "longNotes": {
    "borrow":"你把伞递给她，自己站到了檐下。",
    "share":"你挪出半边伞，等她跟上来。"
  }
}
```

这里和下例只展示相关字段。原创要给**全篇每个选项 ID**写一条非空评语，包括少走的分支与已经有 turningPoints 的选择。长评写这个动作让当下的关系或处境发生了什么，少重复按钮。不同前情都可作出的同一选择不能假设某个特定前情。时间线跟随实际按键，每章最多展示一条，优先结局转折，再看时间表简评，最后看长评，同级选靠后的。展开后保留全程及长评。

## 只在确有局部差别时增加 variants

如果一次决定改变了谁和她共同生活、她能做什么或必须付出什么，优先另写主结局。在同一种生活里，只有一个小场面因某次选择而不同，才在 reader.json 增加以下可选数组。纯独立结局省略该键。没有固定题号、分组数、选项数或道具。不得把整条主线塞进局部补段。

```json
{
  "variants": [{
    "ending":"after_rain",
    "label":"那场雨里，两个人怎么回的家",
    "after":1,
    "options":[
      {"choiceId":"borrow","id":"rain_alone","title":"等雨停","text":"阿兰走到桥头，回头看了两回。你还站在屋檐下。","mirror":{"unspoken":"你没开口叫她回来，也许还想在这里多站一会儿。"}},
      {"choiceId":"share","id":"rain_together","title":"湿袖子","text":"你们到家时，一人湿透了一只袖子。","mirror":{"unspoken":"你往她那边偏了偏，自己的袖子先湿了。","question":"下次一起出门，你会带几把伞？"}}
    ]
  }]
}
```

每组指向一个非兜底主结局。after 是插入前已有的非空段数，0 表示开头，各项可单独指定。options 覆盖同节点且去向相同的全部选择。每个 choiceId 必须产生独占标记，默认取第一个，必要时用 flag 明选。必须为每项写唯一 id、标题 title、专属正文 text 和对应 mirror.unspoken。其余回望字段沿用主结局，涉及局部场面的一并改写。可用 note 加入这次转折，或覆盖 protected、givenUp、losses、unresolved。验收用例写展开后的 ID。

导出把主结局条件与触发标记合并，插入专属段落并补齐分析，原位替换被展开的主结局，不额外保留会抢先命中的概括版本。在同一前情只切换该选择，回望和存档按新路径重算，可返回改选前。对照区只显示不同片段，不把几次局部改变计成几条全新人生。

## 一次生成

```sh
node "$STUDIO/scripts/story.mjs" story.json --reader reader.json --test tests.json --review --out release --ts
```

同一份已展开数据生成 release/play.html、release/story.json 和 release/故事ID.ts。网站只用后两者中的一个，不导入源稿、时间表或 reader.json。不要再次对展开文件叠加变体。审稿与读量文件留在后台。仅在可信、已安装依赖的主站目录可用时追加 `--site "$SITE_ROOT"`，Node 24 读取 lib/story-schema.ts 调用实际 storySchema.parse，失败会在写出前停止。这个选项会执行目标仓库的模块，避免用不可信路径。单独的离线结构检查不等同于主站实测。
若只拿到本版生成的试玩页，运行 `node "$STUDIO/scripts/story.mjs" play.html --out site` 即可取出标准 JSON 和 TS，也可追加 --site 核对。命令只解析本模板的数据行，忽略时间线和对照索引，不执行页面脚本。此时变体已展开，不需要 reader.json。它不能还原源稿或重新完成内容验收。
