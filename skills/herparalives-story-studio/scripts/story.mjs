#!/usr/bin/env node
// Node 18+, no external dependencies. Only reads JSON inputs and bundled resources.
import {readFileSync as read, writeFileSync, mkdirSync, existsSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {compile} from './variants.mjs';
import {editorial} from './editorial.mjs';
import {buildHTML,fromPreview} from './export.mjs';
import {companion} from './replay.mjs';
import {engine} from './runtime.mjs';
const errors=new Set(),notes=new Set();
const fail=x=>errors.add(x),warn=x=>notes.add(x);
function check(ok,msg){if(!ok)throw Error(msg)}
const isObj=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const str=x=>typeof x==='string'&&x.trim().length>0;
const strings=x=>Array.isArray(x)&&x.every(str);
function texts(x,keys,where){
 check(isObj(x),where+' 需要对象');
 for(const k of keys.split(' ')) check(str(x[k]),where+'.'+k+' 缺少文字');
}
function fields(x,allowed,where){
 for(const k of Object.keys(x)) check(allowed.split(' ').includes(k),where+' 未识别字段 '+k+'，请检查拼写');
}
function unique(set,id,what){
 check(!set.has(id),what+' 重复 '+id);set.add(id);
}
function load(path){return JSON.parse(read(path,'utf8').replace(/^\uFEFF/,''))}
function shape(s,t){
 function optionalText(x,keys,where) {
  for(const k of keys.split(' ')) if(x[k]!==undefined)check(typeof x[k]==='string',where+'.'+k+' 应为字符串');
 }
 // Optional fields can be absent. Null and invented branching keys are not supported.
 function noNulls(x,where){
  if(!x||typeof x!=='object')return;
  for(const [k,v] of Object.entries(x)){
   check(v!==null,where+'.'+k+' 不能填 null，未使用的可选字段请省略');
   noNulls(v,where+'.'+k);
  }
 }
 noNulls(s,'story');
 fields(s,'id access aiAssisted card chapters closingQuestion disclaimer endings inspiredBy kind person qa situation status version','story');
 texts(s,'id closingQuestion','story');
 check(/^[a-z0-9-]+$/.test(s.id)&&['placeholder','draft','reviewed','published'].includes(s.status),'检查 id 和 status');
 check(['ordinary','inspired'].includes(s.kind)&&typeof s.aiAssisted==='boolean','检查 kind 和 aiAssisted');
 if(s.id.length>100)fail('主站存档的故事 ID 最长 100 个字符');
 if(s.version!=null)check(str(s.version),'version 必须为字符串');
 if(s.access!=null)check(['free','unlock','paid'].includes(s.access),'access 非法');
 if(s.inspiredBy!==undefined){fields(s.inspiredBy,'person note sources','inspiredBy');texts(s.inspiredBy,'person note','inspiredBy');check(strings(s.inspiredBy.sources),'检查 inspiredBy.sources')}
 if(s.kind==='inspired'&&!s.inspiredBy?.sources?.length)warn('核实真实原型与来源，审阅前暂缓发布');
 if(s.disclaimer!==undefined){
  fields(s.disclaimer,'text virtualInstitutions','disclaimer');texts(s.disclaimer,'text','disclaimer');
  if(s.disclaimer.virtualInstitutions!==undefined)check(typeof s.disclaimer.virtualInstitutions==='boolean','虚构机构标记应为布尔值');
 }
 if(s.qa!==undefined){
  check(isObj(s.qa)&&strings(s.qa.testCriteria??[])&&strings(s.qa.counterExamples??[]),'qa 非法');
  fields(s.qa,'reviewer date testCriteria counterExamples','qa');optionalText(s.qa,'reviewer date','qa');
 }
 if(s.person!==undefined){
  check(isObj(s.person),'person 需要对象');
  fields(s.person,'ageRange state stage occupation relations fixedFacts','person');optionalText(s.person,'ageRange state stage occupation','person');
 }

 fields(s.card,'name tagline theme question portrait intensity minutes','card');texts(s.card,'name tagline theme question','card');optionalText(s.card,'portrait','card');
 check(['轻','中','重'].includes(s.card.intensity)&&Number.isInteger(s.card.minutes)&&s.card.minutes>0,'检查卡片时长和强度');
 if((s.person?.state??'').length>40)fail('person.state 超过 40 个字符');
 if(!s.person?.ageRange||!s.person?.occupation||!(s.person?.state||s.person?.stage))warn('翻面人物资料未齐');
 for(const k of ['relations','fixedFacts'])if(s.person?.[k]!==undefined)check(strings(s.person[k]),'检查 person.'+k);
 fields(s.situation,'who wants resources constraints','situation');texts(s.situation,'who wants','situation');
 for(const k of ['resources','constraints'])check(strings(s.situation[k]),'检查 situation.'+k);
 check(isObj(t),'检查测试文件');
 fields(t,'layout categories cases pairs keep editorial','tests');
 if(t.categories)check(strings(t.categories)&&t.categories.every(k=>['identity','work','change','relationships','family'].includes(k)),'目录分类无效');
 if(!t.categories?.length)warn('尚未附故事馆分类');
 check(Array.isArray(s.chapters)&&s.chapters.length>=3&&s.chapters.length<=8,'策展故事需 3–8 章');
 if(t.layout)check(Array.isArray(t.layout)&&t.layout.length===s.chapters.length&&t.layout.every(x=>Number.isInteger(x)&&x>0),'layout 需与章节一一对应');
 const chapterIds=new Set(),forkIds=new Set(),choiceIds=new Set(),endIds=new Set(),known=new Set();
 const dims=['stability','freedom','achievement','relationship','self'];
 const flags=a=>strings(a??[])&&(a??[]).every(x=>/^[a-z0-9_]+$/.test(x));
 const visible=[s.card.question,s.situation.who,s.situation.wants,s.closingQuestion,...s.situation.resources,...s.situation.constraints];
 let incomplete=0;
 for (const c of s.chapters){
  fields(c,'coach coachDefault forks id title','chapter');
  texts(c,'id title coachDefault','chapter');unique(chapterIds,c.id,'章节 ID');
  check(isObj(c.coach)&&Object.entries(c.coach).every(([k,v])=>dims.includes(k)&&str(v)),c.id+' 回望配置错误');
  check(Array.isArray(c.forks)&&c.forks.length>0&&c.forks.length<=16,c.id+' 需容纳 1–16 个节点，含变体');
  if(!Object.keys(c.coach).length)warn(c.id+' 采用同一章末回望，请核对所有路径的共同事实');
  visible.push(c.title,c.coachDefault,...Object.values(c.coach));
  for(const f of c.forks){
   fields(f,'echoes id options prompt scenes',c.id);
   texts(f,'id prompt',c.id);unique(forkIds,f.id,'节点 ID');
   check(f.id!=='end'&&strings(f.scenes)&&f.scenes.length&&Array.isArray(f.options)&&f.options.length>=2&&f.options.length<=4,f.id+' 需正文、2–4 个选项，禁止用 end 命名节点');
   check(Array.isArray(f.echoes??[]),f.id+' echoes 非数组');
   visible.push(...f.scenes,f.prompt);
   const used=new Set();
   for(const e of f.echoes??[]){
    fields(e,'ifFlag text',f.id);texts(e,'ifFlag text',f.id);check(flags([e.ifFlag]),f.id+' 回响条件名无效');
    if(used.has(e.ifFlag))warn(f.id+' 同一回响标记重复，建议合并为一段');
    used.add(e.ifFlag);visible.push(e.text);
   }
   const optionLabels=new Set();
   for(const o of f.options){
    fields(o,'id text intent gain cost unknown outcome dimension direction reason deltas sets next',f.id);
    texts(o,'id text cost dimension direction reason',f.id);unique(choiceIds,o.id,'选项 ID');
    if(o.id.length>100)fail(f.id+' 主站存档的选项 ID 最长 100 个字符');
    unique(optionLabels,o.text.trim(),f.id+' 按钮文字');
    check(dims.includes(o.dimension)&&['up','down'].includes(o.direction)&&flags(o.sets),o.id+' 维度、方向或标记无效');
    check(isObj(o.deltas??{})&&Object.entries(o.deltas??{}).every(([d,n])=>dims.includes(d)&&Number.isInteger(n)&&n>=0&&n<=3),o.id+' deltas 限五维、0–3 的整数');
    if(o.direction==='down'&&o.deltas?.[o.dimension]>0)warn(o.id+' 方向向下但同维显示加分');
    if(o.next!==undefined)check(str(o.next),o.id+' next 应为节点 ID 或 end');
    for(const x of o.sets??[])known.add(x);
    for(const key of ['gain','unknown','outcome','intent'])if(o[key]!==undefined)check(typeof o[key]==='string',o.id+'.'+key+' 非字符串');
    if(!str(o.gain)||!str(o.unknown)||!str(o.outcome)||o.reason===o.outcome)incomplete++;
    visible.push(o.text,o.reason,o.gain,o.cost,o.unknown,o.outcome);
   }
   if(new Set(f.options.map(o=>o.outcome??o.reason)).size===1)warn(f.id+' 选项共用同一后果，请看下一屏是否承接');
  }
 }
 if(incomplete)warn(incomplete+' 个选项缺少独立后果、获得或未知，请逐项看页面');
 check(Array.isArray(s.endings)&&s.endings.filter(e=>e.fallback===true).length===1,'请保留一个兜底结局');
 for(const e of s.endings){
  fields(e,'analysis fallback gains id losses requires text title unresolved','ending');
  texts(e,'id title text','ending');unique(endIds,e.id,'结局 ID');
  check(flags(e.requires)&&[undefined,true,false].includes(e.fallback),e.id+' 条件格式无效');
  for(const x of e.requires??[])if(!known.has(x))fail(e.id+' 要求的标记从未产生 '+x);
  if(!e.fallback&&!e.requires?.length)warn(e.id+' 会匹配所有剩余路径');
  if(e.fallback&&e.requires?.length)warn(e.id+' 的兜底条件会被引擎忽略');
  for(const k of ['gains','losses','unresolved'])check(strings(e[k]??[]),e.id+' 检查 '+k);
  if(e.unresolved?.length&&!e.losses?.length)warn(e.id+' 页面不会展示未解决问题，请人工核查');
  visible.push(e.title,e.text,...(e.losses??[]),...(e.losses?.length?(e.unresolved??[]):[]));
  const a=e.analysis;
  if(a!==undefined){
   check(isObj(a)&&strings(a.protected??[])&&strings(a.givenUp??[])&&Array.isArray(a.turningPoints??[]),e.id+' 检查 analysis');
   const cited=new Set();
   for(const p of a.turningPoints??[]){fields(p,'choiceId note',e.id);texts(p,'choiceId note',e.id);check(choiceIds.has(p.choiceId),e.id+' 引用未知选项 '+p.choiceId);unique(cited,p.choiceId,e.id+' 重复引用的转折')}
   fields(a,'givenUp mirror protected turningPoints',e.id);
   if(a.mirror!==undefined){texts(a.mirror,'pattern tension unspoken question',e.id+'.mirror');fields(a.mirror,'pattern tension unspoken question',e.id+'.mirror')}
   visible.push(...(a.protected??[]),...(a.givenUp??[]),...(a.turningPoints??[]).map(x=>x.note),...Object.values(a.mirror??{}));
  }
 }
 check(strings(t.keep??[]),'keep 必须为字符串数组');
 for(const fragment of t.keep??[])if(!visible.some(x=>x?.includes(fragment)))fail('认可正文未保留 '+fragment);
}
// Collapse only histories indistinguishable to the ending selector. Recover facts
// guaranteed on every incoming history by intersection, and possible echoes by union.
function explore(s,t,r,review,source,variants=[]) {
 const parent=new Map(variants.flatMap(g=>g.options.map(v=>[v.id,g.ending])));
 const primary=variants.length?engine(source):r;
 const {nodes,next,ending}=r,N=nodes.length,stack=new Set(),seen=new Set(),order=[];
 const edges=nodes.map((f,i)=>f.options.map(o=>next(i,o)));
 function dfs(i){
  if(i===N||seen.has(i))return;
  check(!stack.has(i),'发现循环 '+nodes[i].id);stack.add(i);
  for(const j of edges[i]){
   if(j<N)check(nodes[j].ch>=nodes[i].ch,'跨章回跳 '+nodes[i].id+' → '+nodes[j].id);
   dfs(j);
  }
  seen.add(i);stack.delete(i);order.push(i);
 }
 dfs(0);order.reverse();
 nodes.forEach((f,i)=>{if(!seen.has(i))fail('不可达节点 '+f.id)});
 const watch=new Set(s.endings.filter(e=>!e.fallback).flatMap(e=>e.requires??[]));
 const layers=Array.from({length:N+1},()=>new Map()),groups=new Map();
 let states=0;
 function put(i,path,count,fl,always,maybe,inChapter){
  const key=[path.length,inChapter,...[...fl].sort()].join('|');
  const found=layers[i].get(key);
  if(!found){
   check(++states<=120000,'结构回查超过 12 万个等价状态，已中止，不能宣称覆盖全部路径');
   const value={path,count,fl,always,maybe,inChapter,previous:new Set(),kids:[],ends:new Set()};
   layers[i].set(key,value);return value;
  }
  found.count+=count;
  for(const id of found.always)if(!always.has(id))found.always.delete(id);
  for(const x of maybe)found.maybe.add(x);
  return found;
 }
 const root=put(0,'',1n,new Set(),new Set(),new Set(),0);
 for(const i of order){
  const f=nodes[i];
  for(const echo of f.echoes??[])if(![...layers[i].values()].some(v=>v.maybe.has(echo.ifFlag)))fail(f.id+' 回响无可达的前置选择 '+echo.ifFlag);
  for(const v of layers[i].values()){
   f.options.forEach((o,k)=>{
    const j=edges[i][k],cut=nodes[j]?.ch!==f.ch;
    if(cut&&t.layout&&v.inChapter+1!==t.layout[f.ch])fail(f.id+' 实走 '+(v.inChapter+1)+' 题，与第 '+(f.ch+1)+' 章约定不符');
    if(cut&&(nodes[j]?.ch??s.chapters.length)!==f.ch+1)(t.layout?fail:warn)(f.id+' 跨过章节，请核查进度和章末回望');
    const fl=new Set(v.fl),maybe=new Set(v.maybe);
    for(const x of o.sets??[]){maybe.add(x);if(watch.has(x))fl.add(x)}
    const child=put(j,v.path+'ABCD'[k],v.count,fl,new Set(v.always).add(o.id),maybe,cut?0:v.inChapter+1);
    child.previous.add(o.id);v.kids.push(child);
   });
  }
 }
 const lengths=new Set(),matched=new Set(),patterns=new Set(),questions=new Set();
 let total=0n;
 for(const v of layers[N].values()){
  const e=ending(v.fl);
  const hits=s.endings.filter(item=>!item.fallback&&(item.requires??[]).every(k=>v.fl.has(k)));
  for(const item of hits)matched.add(item.id);
  if(hits.length>1)(review?fail:warn)(v.path+' 同时满足多个正式结局 '+hits.map(x=>x.id).join('、'));
  v.ends.add(e.id);total+=v.count;lengths.add(v.path.length);
  // A smaller scene must never reroute a reader into a different main ending.
  v.tail=parent.get(e.id)??e.id;
  if(variants.length&&primary.ending(v.fl).id!==v.tail)fail(v.path+' 局部变体遗漏或改变主结局 '+primary.ending(v.fl).id);
  const g=groups.get(e.id)??{e,count:0n,path:v.path,common:new Set(v.always)};
  g.count+=v.count;for(const id of g.common)if(!v.always.has(id))g.common.delete(id);groups.set(e.id,g);
 }
 for(const e of s.endings){
  const g=groups.get(e.id);
  if(!g){if(!e.fallback)fail(e.id+(matched.has(e.id)?' 被前面的结局遮住':' 无法满足结局条件'));continue}
  for(const p of e.analysis?.turningPoints??[])if(!g.common.has(p.choiceId))fail(e.id+' 有路径没有选过回望引用的 '+p.choiceId);
  if(!e.analysis?.mirror)warn(e.id+' 终局退回通用提问');
  else if((e.analysis.turningPoints??[]).length<2)warn(e.id+' 终局证据较少，请核对能否支持它声称的模式');
  if(e.fallback)(review?fail:warn)('兜底结局在实走中命中 '+g.path);
  questions.add(e.analysis?.mirror?.question??s.closingQuestion);
  patterns.add(JSON.stringify(r.mirror(e)));
 }
 if([...lengths].some(x=>x>40))(review?fail:warn)('超过主站存档的 40 次选择上限');
 if(questions.size===1&&groups.size>1)warn('各结局的最终问题相同');
 let last=0;
 const finals=new Map(),finalChoiceConflicts=new Set();
 // Compare the mapping from remaining button presses to ending IDs at each
 // entry into the last chapter. Different routes may reach different nodes
 // without ever naming an early flag in requires. Leaves are strings and
 // internal subtrees are interned integers, so we never expand every path.
 const tailIds=new Map(),entryTails=new Set(),lastChapter=s.chapters.length-1;
 let endsBeforeLast=false;
 for(const i of [...order].reverse())for(const v of layers[i].values()){
  for(const kid of v.kids)for(const id of kid.ends)v.ends.add(id);
  if(nodes[i].ch===lastChapter){
   const key=JSON.stringify(v.kids.map(kid=>kid.tail));
   if(!tailIds.has(key))tailIds.set(key,tailIds.size);
   v.tail=tailIds.get(key);
   if(v.inChapter===0)entryTails.add(v.tail);
  }else if(v.kids.some(kid=>!kid.kids.length))endsBeforeLast=true;
  if(v.kids.length>1&&v.kids.every(x=>!x.kids.length)){
   const ids=[...v.ends].sort();
   if(ids.length<v.kids.length)finalChoiceConflicts.add(nodes[i].id+'，前情 '+v.path);
   for(const prev of v.previous.size?v.previous:['起点']){
    const label=prev+' → '+nodes[i].id;
    if(!finals.has(label))finals.set(label,new Map());
    finals.get(label).set(JSON.stringify(ids),ids);
   }
  }
  if(v.ends.size>1)last=Math.max(last,v.path.length+1);
 }
 if(root.ends.size===1)warn('所有路线进入同一结局，请审阅结尾前的差异');
 else if(last<Math.min(...lengths)-1)warn('结局条目最迟在第 '+last+' 题已确定，请查看后续重要决定如何兑现');
 const lastChapterOnly=lastChapter>0&&!endsBeforeLast&&entryTails.size===1;
 return {finals,finalChoiceConflicts,lastChapterOnly,order,watch,total,groups,lengths:[...lengths].sort((a,b)=>a-b),states,last,questions:questions.size,patterns:patterns.size};
}
function trace(path,r){
 check(str(path)&&/^[A-D]+$/.test(path),'path 用连续大写 ABCD 表示选项位置');
 const v=r.read(path);check(v.end,path+' 还未结束，下一节点 '+v.f?.id);
 const rows=v.history.map(h=>({scene:[...h.echo,...h.f.scenes],actions:[h.f.prompt,...h.f.options.map(o=>o.text)],feedback:r.response(h.o),recap:h.recap}));
 const finish=r.finish(v.end),coach=r.mirror(v.end).map(p=>p[1]);
 const body=[...rows.flatMap((o,i)=>[...o.scene,v.history[i].o.text,...o.feedback,o.recap]),...finish,...coach].filter(Boolean);
 return {path,v,rows,finish,coach,body};
}
function cases(t,r,graph){
 const cases=new Map(),pairs=[],picks=[];
 check(Array.isArray(t.cases??[])&&Array.isArray(t.pairs??[]),'cases 和 pairs 必须是数组');
 for(const c of t.cases??[]){
  texts(c,'name path','case');check(!cases.has(c.name),'用例名称重复 '+c.name);
  fields(c,'name path picked ending has not proof',c.name);
  const a=trace(c.path,r);cases.set(c.name,a);
  if(c.ending!==undefined&&a.v.end.id!==c.ending)fail(c.name+' 预期结局 '+c.ending+' 实际 '+a.v.end.id);
  for(const key of ['picked','has','not'])check(strings(c[key]??[]),c.name+' 的 '+key+' 须为文字数组');
  if(!c.ending&&!c.picked?.length&&!c.has?.length&&!c.not?.length)warn(c.name+' 只回放了路径，未提供断言');
  for(const id of c.picked??[])if(!a.v.history.some(h=>h.o.id===id))fail(c.name+' 没有选过 '+id);
  for(const part of c.has??[])if(!a.body.some(x=>x.includes(part)))fail(c.name+' 未见 '+part);
  for(const part of c.not??[])if(a.body.some(x=>x.includes(part)))fail(c.name+' 出现禁用事实 '+part);
  picks.push(c.name+'　'+a.path+' → '+a.v.end.id);
 }
 const diff=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
 for(const p of t.pairs??[]){
  check(strings(p)&&p.length===2&&p.every(x=>cases.has(x)),'pairs 必须是两个有效用例名组成的数组');
  const [a,b]=p.map(x=>cases.get(x));
  const d=[...a.path].flatMap((x,i)=>x===b.path[i]?[]:[i]);
  check(a.path.length===b.path.length&&d.length===1,p.join(' / ')+' 需要同长度且只改一题');
  const k=d[0],later=key=>a.rows.flatMap((o,i)=>i>k&&diff(o[key],b.rows[i][key])?[i+1]:[]);
  const verdict=x=>x?'变化':'相同';
  const future=later('scene'),actions=later('actions');
  const changedAfter=a.rows.some((o,i)=>i>k&&a.v.history[i].o.text!==b.v.history[i].o.text);
  const change=diff(a.v.end.text,b.v.end.text),coach=diff(a.coach,b.coach);
  pairs.push([p.join(' / '),k+1,verdict(diff(a.rows[k].feedback,b.rows[k].feedback)),future.join('、')||'无',actions.join('、')||'无',verdict(change),verdict(coach),changedAfter?'后续动作也不同':'后续动作一致'].join(' | '));
 }
 if(!cases.size)warn('未附内容用例，语义一致性未验证');
 else {
  const hit=new Set([...cases.values()].map(a=>a.v.end.id));
  const missing=[...graph.groups.keys()].filter(id=>!hit.has(id));
  if(missing.length)warn('下列可达结局还没有内容用例 '+missing.join('、'));
 }
 if(!pairs.length)warn('未附单题改选对照');
 return {picks,pairs};
}
function report(s,t,g,test,r,ed){
 const lines=['# 《'+s.card.tagline+'》路径检查','',
  '结构推算共 '+g.total+' 条选择序列，合并为 '+g.states+' 个计算状态。每条路径的选择数可能为 '+g.lengths.join('、')+'。可达 '+g.groups.size+' 个结局条目、'+g.patterns+' 版终局回望、'+g.questions+' 道终局问题。'+(g.last?'最迟到第 '+g.last+' 题，结局条目已经确定。':'结局条目没有分化。'),
  '','结构推算只覆盖当前图与结局条件。正文对照仅覆盖列出的用例，未测试真人感受、存档、登录、正式网页或付费。','',
  ...ed.lines,'## 结局依据','','| 结局 | 选择序列数 | 示例 | 所有进入路径共有的选项 ID |','|---|---:|---|---|'];
 for(const [id,gp] of g.groups){
  const {e,path,count,common}=gp;
  check(r.read(path).end.id===id,'路径复算不一致 '+id);
  lines.push('| '+id+(e.fallback?'（兜底）':'')+' | '+count+' | '+path+' | '+([...common].join('、')||'无')+' |');
 }
 lines.push('','## 编辑复核','',...(notes.size?[...notes].map(x=>'- '+x):['结构与声明用例通过。请继续核对情节、对话和回望。']),'','## 用例','',...test.picks.map(x=>'- '+x));
 if(test.pairs.length)lines.push('','| 对照 | 改选题 | 即时文字 | 后续场景变化题号 | 后续提问或选项变化题号 | 结局正文 | 终局回望 | 控制情况 |','|---|---:|---|---|---|---|---|---|',...test.pairs.map(x=>'| '+x+' |'),'','对照只比较文字。后续动作不同意味着同序号按键可能选择了不同的事。');
 lines.push('','## 按屏核对','');
 for(const c of t.cases??[]){
  const {v}=trace(c.path,r);
  lines.push('### '+c.name+' · '+c.path,'');
  v.history.forEach((h,i)=>{
   lines.push('**'+(i+1)+' · '+h.f.id+' / '+h.o.id+'**','',...[...h.echo,...h.f.scenes,h.f.prompt,...h.f.options.map((o,k)=>'ABCD'[k]+'. '+o.text),'选择 '+h.key,...r.response(h.o),h.recap?'章末（'+r.labels[h.fragment]+'） '+h.recap:''].filter(Boolean).map(x=>x+'\n'));
  });
  lines.push('**结局 · '+v.end.id+'**','',...r.finish(v.end).map(x=>x+'\n'),...r.mirror(v.end).map(([a,b])=>'**'+a+'**　'+b+'\n'));
 }
 return lines.join('\n')+'\n';
}
async function main(){
 const argv=process.argv.slice(2),src=argv.shift();
 if(!src||src==='--help'){console.log('node story.mjs play.html --out site [--site trusted_site_root]\nnode story.mjs story.json [--reader reader.json] [--site trusted_site_root] [--test tests.json] [--timeline chronology.json] [--routes routes.json] [--review] [--baseline source.json] [--metrics new.json] [--out empty_directory] [--ts]');return}
 let timeline,routes,reader,site,testFile,out,baseFile,metrics,review=false,ts=false;
 while(argv.length){
  const x=argv.shift();
  if(x==='--reader'||x==='--site'){
   check(argv.length&&!argv[0].startsWith('--'),x+' 缺路径');
   if(x==='--reader')reader=load(argv.shift());else site=argv.shift();
   continue;
  }
  if(x==='--timeline'||x==='--routes'){
   check(argv.length&&!argv[0].startsWith('--'),x+' 缺文件名');
   if(x==='--timeline')timeline=load(argv.shift());else routes=load(argv.shift());
   continue;
  }
  if(x==='--ts'){ts=true;continue}
  if(x==='--review'){review=true;continue}
  if(x==='--baseline'||x==='--metrics'){
   check(argv.length>0,x+' 缺文件名');
   if(x==='--baseline')baseFile=argv.shift();else metrics=argv.shift();
   continue;
  }
  check((x==='--out'||x==='--test')&&argv.length>0,'参数无效 '+x);
  if(x==='--out')out=argv.shift();else testFile=argv.shift();
 }
 check(!ts||out,'--ts 必须与 --out 同用');
 const preview=/\.html?$/iu.test(src);
 if(preview){
  check(out&&!review&&!testFile&&!metrics&&!reader&&!timeline&&!routes&&!baseFile,'试玩页仅支持 --out、--ts 和 --site。内容验收请使用源稿');
  ts=true;
 }
 const source=preview?fromPreview(read(src,'utf8')):load(src),t=testFile?load(testFile):{};
 shape(source,reader===undefined?t:{...t,keep:[]});
 const {story:s,offline}=compile(source,reader);
 if(reader!==undefined)shape(s,t);
 const r=engine(s),extras=companion(r,timeline,routes);
 Object.assign(extras.meta,offline);
 const g=explore(s,t,r,preview||review||t.editorial!==undefined||!!baseFile,source,offline.variants),test=cases(t,r,g);
 if(preview)for(const e of s.endings)if(!e.fallback&&!e.analysis?.mirror)fail(e.id+' 缺少完整回望');
 const ed=preview||errors.size?null:editorial({s,source,t,r,g,meta:extras.meta,review,base:baseFile?load(baseFile):undefined,fail,warn});
 for(const msg of errors)console.error('错误 · '+msg);
 for(const msg of notes)console.error('复核 · '+msg);
 check(!errors.size,'有 '+errors.size+' 个错误，未导出');
 if(site){
  // Only an explicitly supplied, trusted checkout can execute code.
  const {storySchema}=await import(pathToFileURL(resolve(site,'lib/story-schema.ts')).href);
  storySchema.parse(s);
  console.log('主站 storySchema 校验通过');
 }
 let md;
 if(!preview){
  md=report(s,t,g,test,r,ed);
  if(metrics)writeFileSync(metrics,JSON.stringify(ed.measured,null,2)+'\n',{encoding:'utf8',flag:'wx'});
  console.log(ed.summary);
  console.log(md.split('\n')[2]+' 声明用例 '+test.picks.length+' 个，改选对照 '+test.pairs.length+' 组。');
  if(!out)return;
 }
 if(existsSync(out))check(readdirSync(out).length===0,'请换用空的输出目录，保留已有版本');else mkdirSync(out,{recursive:true});
 const save=(name,data)=>writeFileSync(join(out,name),data,{encoding:'utf8',flag:'wx'});
 save('story.json',JSON.stringify(s,null,2)+'\n');
 if(preview)console.log('已从试玩页导出标准数据。未重做内容验收。');
 else{
  save('play.html',buildHTML(s,extras));save('audit.md',md);save('reading.json',JSON.stringify(ed.measured,null,2)+'\n');
 }
 if(ts)save(s.id+'.ts','import { storySchema } from "../../lib/story-schema.ts";\n\nexport const story = storySchema.parse('+JSON.stringify(s,null,2)+');\n');
}
try{await main()}catch(e){console.error(e.message);process.exitCode=1}
