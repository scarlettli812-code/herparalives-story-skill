import {quality,reviewRows} from './quality.mjs';
import {replayChecks} from './replay.mjs';
// All counts use the reader's path. Exclude menus, choices, panel labels,
// summaries, score explanations and Coach. Never infer intent from flags.
const str=x=>typeof x==='string'&&x.trim().length>0;
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const pos=x=>Number.isSafeInteger(x)&&x>0;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
// Changing the plan cannot silently opt a five-chapter original out of QA.
const fullBook=cfg=>cfg.mode==='original'&&cfg.plan?.length===5;
export function routeFloor({mode,plan,minRoute}){
 if(minRoute!==undefined){
  ensure(pos(minRoute),'minRoute 须为正整数');
  return fullBook({mode,plan})?Math.max(9500,minRoute):minRoute;
 }
 return fullBook({mode,plan})?9500:0;
}
const plain=x=>(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const units=x=>(x?.match(/\p{Script=Han}|[A-Za-z0-9]+/gu)??[]).length;
const size=xs=>sum(xs.map(units));
const after=o=>[o.reason,o.outcome===o.reason?'':o.outcome].filter(Boolean);
function ensure(ok,msg){if(!ok)throw Error('编辑检查 · '+msg)}
function keys(v,list,loc){
 ensure(obj(v),loc+' 应为对象');
 for(const k of Object.keys(v))ensure(list.split(' ').includes(k),loc+' 未识别 '+k);
}
const clean=xs=>xs.map(plain).filter(Boolean).join('');
const eq=(x,y)=>clean(x)===clean(y);
const range=a=>a.length?[Math.min(...a),Math.round(sum(a)/a.length),Math.max(...a)].join(' / '):'未测';
const blocks=v=>v.history.map(h=>({
  scene:[...h.echo,...h.f.scenes],main:h.f.scenes,after:after(h.o),
  choices:h.f.options.map(o=>o.text),recap:[h.recap].filter(Boolean)
}));
function measure(v,parts,n){
 const chapters=Array(n).fill(0),post=Array(n).fill(0);
 parts.forEach((x,i)=>{
   const ch=v.history[i].f.ch;
   chapters[ch]+=size(x.scene)+size(x.after);post[ch]+=size(x.after);
 });
 const end=units(v.end.text);
 chapters[v.history.at(-1).f.ch]+=end;
 return {chapters,post,end};
}
// Backward liveness permits exact path minima without enumerating all clicks.
// Each merged group retains separate minimum and maximum witnesses per chapter.
function extremes(r,order,n,flag,block){
 const {nodes,next,ending}=r,N=nodes.length, letters='ABCD';
 const live=Array.from({length:N+1},()=>new Set());
 for(const key of r.watch)live[N].add(key);
 for(const i of [...order].reverse()){
  for(const e of nodes[i].echoes??[])live[i].add(e.ifFlag);
  for(const o of nodes[i].options)for(const k of live[next(i,o)])live[i].add(k);
 }
 const layers=Array.from({length:N+1},()=>new Map());
 // Extra additive scores compare each late chapter with the first-three
 // mean ON THE SAME WALK, even after branches merge. Negative prefixes matter.
 const width=n+1+(n===5?2:0);
 const zero=Array.from({length:width},()=>({lo:0,hi:0,path:'',long:''}));
 layers[0].set('',{flags:new Set(),ranges:zero});
 let states=1;
 for(const i of order){
  const f=nodes[i],base=size(f.scenes),extras=(f.echoes??[]).map(e=>[e.ifFlag,units(e.text)]);
  const actions=f.options.map((o,k)=>({o,k,j:next(i,o),plus:size(after(o))}));
  for(const a of layers[i].values()){
   const active=(f.echoes??[]).filter(e=>a.flags.has(e.ifFlag));
   if(active.length>=3)flag(f.id+' 同屏 '+active.length+' 段回响，复读 '+active.map(e=>e.ifFlag).join('、'));
   if(active.length){
    const full=[...active.map(e=>e.text),f.scenes[0]];
    for(let k=1;k<full.length;k++){
     const prev=plain(full[k-1].trim().split(/\n+/).at(-1)),next=plain(full[k].trim().split(/\n+/)[0]);
     const loc=f.id+' 回响衔接 '+active[k-1].ifFlag;
     if(prev.length>=18&&prev===next)block(loc+' 重复整段');
     else if(near(prev,next))flag(loc+' 疑似重复，核查先后顺序');
    }
   }
   let before=base;
   for(const [flag,len] of extras)if(a.flags.has(flag))before+=len;
   for(const {o,k,j,plus} of actions){
    const flags=new Set([...a.flags,...(o.sets??[])].filter(x=>live[j].has(x)));
    const id=[...flags].sort().join('|');
    let b=layers[j].get(id);
    if(!b){
     if(++states>40000)return null;
     b={flags,ranges:Array.from({length:width},()=>({lo:Infinity,hi:-Infinity,path:'',long:''}))};
     layers[j].set(id,b);
    }
    const add=before+plus+(j===N?units(ending(flags).text):0);
    a.ranges.forEach((p,ch)=>{
     const weight=ch<=n?Number(ch===n||ch===f.ch):f.ch<3?-7:f.ch===ch-n+2?30:0;
     const d=weight*add,t=b.ranges[ch];
     if(p.lo+d<t.lo){t.lo=p.lo+d;t.path=p.path+letters[k]}
     if(p.hi+d>t.hi){t.hi=p.hi+d;t.long=p.long+letters[k]}
    });
   }
  }
  layers[i].clear();
 }
 const ranges=zero.map((_,i)=>{
  let lo=Infinity,hi=-Infinity,path='',long='';
  for(const v of layers[N].values()){
   const t=v.ranges[i];
   if(t.lo<lo){lo=t.lo;path=t.path}
   if(t.hi>hi){hi=t.hi;long=t.long}
  }
  return {lo,hi,path,long};
 });
 return {states,ranges:ranges.slice(0,n+1),balance:ranges.slice(n+1)};
}
function near(a,b){
 if(Math.min(a.length,b.length)<18)return false;
 const grams=s=>new Set(Array.from({length:s.length-2},(_,i)=>s.slice(i,i+3)));
 const x=grams(a),y=grams(b);
 let common=0;
 for(const t of x)if(y.has(t))common++;
 return common/Math.min(x.size,y.size)>=0.45;
}
function checkProse(r,ends,flag,block){
 const scoped=(lines,loc)=>{
  let prev='';
  for(const text of lines.filter(Boolean).flatMap(x=>x.split(/\n+/))){
   const p=plain(text);
   if(p.length>=18&&p===prev)block(loc+' 相邻长段完全重复');
   else if(near(prev,p))flag(loc+' 相邻段疑似重讲同一动作，核对「'+text.slice(0,23)+'」');
   if(p)prev=p;
  }
 };
 const style=/以.{1,7}的身份|给.{1,6}留(?:出)?(?:空间|位置)|把关系留在|保持.{0,4}可能性|重新审视|人生阶段|共同探索|尊重.{0,4}边界|坦诚地?表达|适合.{0,8}生活方式|彼此不等|下一阶段|重新评估|重新分配|延迟满足|负责.{0,5}主责|两份新责任|主动权|兼顾|规划未来|接受不确定|交还给自己|确认关系定位|明确.{0,3}边界/;
 for(const f of r.nodes){
  scoped(f.scenes,f.id);
  const labels=f.options.map(o=>plain(o.text));
  if(new Set(labels).size<labels.length)block(f.id+' 按钮仅标点或空白不同');
  for(const o of f.options){
   scoped(after(o),o.id);
   if(style.test(o.text)||units(o.text)>34||o.text.split(/[。！？；]/).filter(x=>plain(x)).length>=3)
    flag(o.id+' 朗读按钮，检查抽象总结、承诺打包或代替人物解释动机「'+o.text.slice(0,45)+'」');
   if(eq([o.text],after(o)))flag(o.id+' 点击后只复述按钮');
  }
  if(new Set(f.options.map(o=>clean(after(o)))).size===1)flag(f.id+' 所有选项的选后正文相同，核对后续实质差异');
 }
 for(const e of ends){
  scoped([e.text],e.id);
  const m=e.analysis?.mirror;
  if(m&&/你(一向|就是|永远|总是|从来|注定)|你是.{0,8}型(人|人格)|说明你|证明你|潜意识里|原生家庭导致/.test(Object.values(m).join(' ')))flag(e.id+' 回望可能把一次选择推断为人格或病因');
 }
}
function proof(c,a,r,fail,location){
 ensure(Array.isArray(c.proof??[]),c.name+' proof 应为数组');
 for(const b of c.proof??[]){
  keys(b,'step part has not min order once',c.name+' proof');
  const segment=['mirror.pattern','mirror.tension','mirror.unspoken','mirror.question'].includes(b.part);
  const terminal=segment||['ending','mirror','story'].includes(b.part);
  ensure(terminal?b.step===undefined:pos(b.step)&&b.step<=a.parts.length,c.name+' 检查 proof 的 step');
  const field=segment?[a.v.end.analysis?.mirror?.[b.part.slice(7)]].filter(str):b.part==='story'?[...a.parts.flatMap(p=>[...p.scene,...p.after]),a.v.end.text]:terminal?(b.part==='ending'?[a.v.end.text]:r.mirror(a.v.end).map(x=>x[1])):a.parts[b.step-1][b.part];
  ensure((segment||['scene','main','after','recap','choices','ending','mirror','story'].includes(b.part))&&Array.isArray(field)&&field.length,c.name+' 缺少指定文字区域 '+b.part);
  const id=terminal?a.v.end.id:a.v.history[b.step-1].o.id;
  const tag=c.name+' '+c.path+' '+(location.get(id)??'')+id+' '+b.part;
  for(const k of ['has','not']){
   ensure(Array.isArray(b[k]??[])&&(b[k]??[]).every(str),tag+' 短语需用数组');
   for(const x of b[k]??[]){
    if(field.some(t=>t.includes(x))!==(k==='has'))fail(tag+(k==='has'?' 缺少 ':' 串入 ')+x);
   }
  }
  if(b.order!==undefined){
   ensure(Array.isArray(b.order)&&b.order.length>=2&&b.order.every(str),tag+' order 至少两个非空短语');
   const prose=field.join('\n');
   let from=0;
   for(const token of b.order){
    const at=prose.indexOf(token,from);
    if(at<0){fail(tag+' 事件缺失或次序错误「'+token+'」');break}
    from=at+token.length;
   }
  }
  if(b.once!==undefined){
   ensure(Array.isArray(b.once)&&b.once.length&&b.once.every(str),tag+' once 需要非空短语数组');
   for(const token of b.once){
    const hits=field.reduce((n,text)=>n+text.split(token).length-1,0);
    if(hits!==1)fail(tag+'「'+token+'」应只出现一次，实际 '+hits+' 次');
   }
  }
  if(b.min!==undefined){
   ensure(pos(b.min)&&['scene','main','after','ending'].includes(b.part),tag+' min 限正文正整数');
   if(size(field)<b.min)fail(tag+' 仅 '+size(field)+'，预设至少 '+b.min);
  }
  ensure(b.min||b.has?.length||b.not?.length||b.order?.length||b.once?.length,tag+' 需要证据');
 }
}
// Compare only text from playable story blocks. IDs, menu copy and score
// annotations alone cannot prove that an event changed.
function effect(a,b,k){
 const indexes=a.parts.flatMap((_,i)=>i>k?[i]:[]);
 const later=type=>indexes.some(i=>!eq(a.parts[i][type],b.parts[i][type]));
 return {now:!eq(a.parts[k].after,b.parts[k].after),scene:later('scene'),main:later('main'),
  options:later('choices'),response:later('after'),end:!eq([a.v.end.text],[b.v.end.text])};
}
function evidence(a,b,k){
 return (a.c.proof??[]).some(p=>{
  const final=p.part==='ending';
  if(!final&&(!['scene','main','after'].includes(p.part)||p.step<=k+1))return false;
  const other=final?[b.v.end.text]:b.parts[p.step-1][p.part];
  return p.has?.some(x=>plain(x).length>=2&&!clean(other).includes(plain(x)));
 });
}
function protect(base,now,n,fail,flag){
 keys(base,'label routes scenes outcomes endings','基准');
 ensure(str(base.label)&&obj(base.routes)&&Object.keys(base.routes).length,'请先从原稿记录可比路线');
 const floor=(tag,current,source,factor)=>{
  ensure(pos(source),tag+' 基准需为正整数');
  if(current<Math.ceil(source*factor))fail(tag+' 从 '+source+' 变成 '+current+'，低于基准 '+Math.round(100*factor)+'%');
 };
 for(const [key,ref] of Object.entries(base.routes)){
  const cur=now.routes[key];
  ensure(cur,'缺少同名可比路线 '+key+'。按动作匹配，先完成新旧路径映射');
  keys(ref,'chapters post end',key);
  ensure(Array.isArray(ref.chapters)&&ref.chapters.length===n&&ref.chapters.every(pos),key+' 章节数与基准不符');
  floor(key+' 全篇',sum(cur.chapters),sum(ref.chapters),.85);
  ref.chapters.forEach((len,i)=>floor(key+' 第'+(i+1)+'章',cur.chapters[i],len,.75));
  if(ref.post!==undefined){
   ensure(Array.isArray(ref.post)&&ref.post.length===n&&ref.post.every(pos),key+' post 需逐章给出正整数');
   floor(key+' 选后总量',sum(cur.post),sum(ref.post),.7);
   ref.post.forEach((len,i)=>{if(len>=100)floor(key+' 第'+(i+1)+'章选后',cur.post[i],len,.65)});
  }else flag(key+' 原稿没有选后分项，另查改写时删掉的后果');
  if(ref.end!==undefined)floor(key+' 尾声',cur.end,ref.end,.65);
 }
 for(const group of ['scenes','outcomes','endings']){
  ensure(obj(base[group]??{}),group+' 应为按 ID 索引的字数');
  for(const [id,count] of Object.entries(base[group]??{})){
   ensure(pos(count),group+' '+id+' 基准需为正整数');
   const x=now[group][id];
   if(x===undefined)fail('旧稿 '+group+' '+id+' 没有对应处。先核实迁移并转录映射');
   else if(count>=100)floor(group+' '+id,x,count,.7);
   else if(x<count*.5)flag(group+' '+id+' 已少于原来一半');
  }
 }
}
export function editorial({s,source=s,t,r,g,meta={},review,base,fail,warn}){
 const n=s.chapters.length,config=t.editorial,strict=review||config!==undefined||base!==undefined;
 const issues=new Set(),flag=x=>issues.add(x),block=strict?fail:flag;
 const arr=t.cases??[],records=new Map(),hit=new Set(),picks=new Set(),echoes=new Set(),seenEnds=new Set();
 const location=new Map();
 for(const [i,g] of (meta.variants??[]).entries())for(const [j,o] of g.options.entries())
  location.set(o.id,'reader.variants['+i+'].options['+j+'] ');
 const measured={label:s.card.tagline+' · '+(s.version??s.id),routes:Object.create(null),
  scenes:Object.create(null),outcomes:Object.create(null),endings:Object.create(null)};
 const endings=[...g.groups.values()].map(x=>x.e);
 checkProse(r,endings,flag,block);
 for(const f of r.nodes){
  measured.scenes[f.id]=size(f.scenes);
  for(const o of f.options)measured.outcomes[o.id]=size(after(o));
 }
 for(const e of endings)measured.endings[e.id]=units(e.text);
 for(const c of arr){
  const v=r.read(c.path),parts=blocks(v),m=measure(v,parts,n);
  measured.routes[c.name]=m;
  const a={v,parts,c};records.set(c.name,a);hit.add(c.path);seenEnds.add(v.end.id);
  proof(c,a,r,fail,location);
  const active=new Set();
  v.history.forEach(h=>{
   picks.add(h.o.id);
   for(const [i,e] of (h.f.echoes??[]).entries())if(active.has(e.ifFlag))echoes.add(JSON.stringify([h.f.id,i]));
   for(const mark of h.o.sets??[])active.add(mark);
  });
 }
 const replay=replayChecks({s,r,g,meta,flag,fail,strictOriginal:strict&&config?.mode==='original'});
 const primary=new Map((meta.variants??[]).flatMap(group=>group.options.map(o=>[o.id,group.ending])));
 const family=e=>primary.get(e.id)??e.id;
 if(strict&&config?.mode==='original')replay.push(...quality({r,g,source,meta,block}),...reviewRows(g,meta));
 const ex=extremes({...r,watch:g.watch},g.order,n,flag,block);
 if(ex)for(const [i,item] of ex.ranges.entries()){
  const w=r.read(item.long),mx=measure(w,blocks(w),n);
  ensure((i===n?sum(mx.chapters):mx.chapters[i])===item.hi,'最长路线复算不一致 '+item.long);
  const v=r.read(item.path),m=measure(v,blocks(v),n);
  ensure((i===n?sum(m.chapters):m.chapters[i])===item.lo,'最短路线复算不一致 '+item.path);
 }
 if(!ex)flag('精确篇幅计算超过状态上限。只报告已声明路径，需按主线拆分补验');
 if(ex)measured.ranges=ex.ranges;
 const perPath=Object.values(measured.routes);
 const sizes=perPath.map(x=>sum(x.chapters)),amounts=perPath.map(x=>sum(x.post));
 const lens=ex?.ranges??[],total=lens[n];
 const pairs=new Map(),effects=new Map(),sames=[];
 for(const pair of t.pairs??[]){
  const [a,b]=pair.map(x=>records.get(x));
  const k=[...a.c.path].findIndex((x,i)=>b.c.path[i]!==x);
  const d=effect(a,b,k);
  pairs.set(JSON.stringify(pair.slice().sort()),{a,b,k,d});
  const type=d.main||d.options?'后续正文或按钮变化':d.response?'后续选后正文变化':d.end?'尾声变化':d.scene?'仅有条件文字变化':d.now?'只有当场剧情变化':'剧情及按钮均相同';
  effects.set(type,1+(effects.get(type)??0));
  if(type==='剧情及按钮均相同')sames.push(pair.join(' / '));
 }
 if(config?.mode==='original'){
  const early=[...pairs.values()].some(({a,b,k,d})=>a.v.history[k]?.f.ch<n-1&&family(a.v.end)!==family(b.v.end)&&d.end&&
   !eq(r.mirror(a.v.end).map(x=>x[1]),r.mirror(b.v.end).map(x=>x[1]))&&
   [a,b].every((x,i)=>x.c.proof?.some(p=>p.part==='ending'&&p.has?.some(q=>plain(q).length>=2&&!plain((i?a:b).v.end.text).includes(plain(q))))));
  if(!early)fail('原创需至少一组前中章单题改选：尾声正文与终局回望均有不同，双边 ending proof 证明独有后果');
 }
 if(sames.length)flag(sames.length+' 组改选在正文中没有区别，例 '+sames[0]);
 const options=Object.entries(measured.outcomes),countEcho=r.nodes.reduce((v,f)=>v+(f.echoes?.length??0),0);
 const uncovered=options.filter(([id])=>!picks.has(id));
 if(arr.length&&uncovered.length)flag('没有手写用例的选项 '+uncovered.map(([id])=>id).join('、'));
 if(arr.length&&echoes.size<countEcho)flag('尚有条件文字未在用例中读到');
 const distinct=k=>new Set(endings.map(e=>plain(e.analysis?.mirror?.[k])).filter(Boolean)).size;
 if(endings.length>=4&&distinct('unspoken')*2<endings.length)flag('多条结尾共用同一解释，交叉替换后核查是否只靠最后一题判断');
 const obligations=[];
 let floor=0;
 if(strict){
  ensure(obj(config),'请在 tests.json 提供 editorial 约定和场景 proof，单跑结构可去掉 --review 和 --baseline');
  keys(config,'mode plan minRoute pivots promises','editorial');
  ensure(Array.isArray(config.promises??[]),'promises 须为数组');
  for(const rule of config.promises??[])obligations.push(checkPromise(rule,r,g,fail));
  if(!config.promises?.length)flag('未指定跨线承诺，重点复查到期约定和互斥经历');
  ensure(['rewrite','original','excerpt'].includes(config.mode),'mode 应为 rewrite、original 或 excerpt');
  if(!arr.length||!t.pairs?.length)fail('内容验收需要真实路径和单题改选');
  if(seenEnds.size<g.groups.size)fail('内容验收缺少可达结局用例');
  if(config.mode==='rewrite')ensure(obj(base),'改写须用 --baseline 指定独立原稿读数');
  if(base!==undefined)protect(base,measured,n,fail,flag);
  if(config.mode!=='rewrite'||config.plan!==undefined){
   const p=config.plan;
   ensure(Array.isArray(p)&&p.length===n&&p.every(pos),'请用 plan 提供写作前确定的逐章正文目标');
   if(sizes.length&&((total?.lo??Math.min(...sizes))<.85*sum(p)))(fullBook(config)?flag:fail)('最短路线低于计划总量 85% '+(total?.path??'见抽样'));
   p.forEach((x,i)=>{
    const min=lens[i]?.lo??Math.min(...perPath.map(m=>m.chapters[i]));
    if(min<.75*x)(fullBook(config)?flag:fail)('第'+(i+1)+'章最短 '+min+'，低于计划 '+x+' 的 75% '+(lens[i]?.path??'见抽样'));
   });
  }
  floor=routeFloor(config);
  if(floor){
   if(!total)fail('未算出全部路线的正文下限，无法验证 minRoute '+floor+'，请按主线拆分补验');
   else if(total.lo<floor)fail('最短路线正文 '+total.lo+'，低于单线下限 '+floor+'，路径 '+total.path);
  }
  if(fullBook(config)&&total){
   if(total.hi>13500)fail('最长路线正文 '+total.hi+'，超过单线上限 13500，路径 '+total.long);
   for(const [i,item] of ex.balance.entries()){
    const v=r.read(item.path),ch=measure(v,blocks(v),n).chapters;
    const start=sum(ch.slice(0,3));
    ensure(30*ch[3+i]-7*start===item.lo,'后半程复算不一致 '+item.path);
    if(item.lo<0)fail('第'+(4+i)+'章缩水，'+ch[3+i]+' 字低于同线前三章均值 '+Math.round(start/3)+' 的 70%，路径 '+item.path);
   }
  }
  ensure(Array.isArray(config.pivots)&&config.pivots.length,'至少指定一组关键决定 pivots');
  for(const p of config.pivots){
   ensure(Array.isArray(p)&&p.length===3&&p.every(str),'pivots 应为两条路线名与差异位置');
   const pair=pairs.get(JSON.stringify(p.slice(0,2).sort()));
   ensure(pair,p.join(' / ')+' 需先列入 pairs');
   const {a,b,k,d}=pair;
   ensure(['main','options','response','end','scene'].includes(p[2]),'关键差异限 main/options/response/end/scene');
   if(!d[p[2]])fail(p.join(' / ')+' 未兑现所声明的差异');
   if(!evidence(a,b,k)||!evidence(b,a,k))fail(p.join(' / ')+' 两边都要由后续剧情或尾声的独有原文举证，按钮、面板、回望及当场复述不能作证');
  }
  if(!arr.some(c=>c.proof?.some(b=>b.part==='after'&&b.has?.length)))fail('至少给一个选择写当场回应 proof');
  if(!arr.some(c=>c.proof?.some(b=>b.not?.length)))fail('补一条禁止串线的分区反例');
 }
 const lines=['## 阅读量与改选','',
  strict?'已按内容约定检查。仍需逐场审稿。':'仅作草稿。未提供完整的篇幅基准和剧情证据，不代表内容已验收。',
  '只算玩家沿途读到的场景、命中的条件文字、选后正文和尾声。汉字逐字计，连续英文或数字计一单位。选项、提示、得失、章末和回望另查。','',
  ...(floor?['每条路线的正文下限为 '+floor+'。','']:[]),
  ...(config&&fullBook(config)?['单线上限 13500，第四、五章各至少为同线前三章均值的 70%。','']:[]),
  '不同按键路径 '+hit.size+'，触发选项 '+picks.size+'/'+options.length+'，条件文字 '+echoes.size+'/'+countEcho+'，可达结局条目 '+seenEnds.size+'/'+endings.length+'。各条目可能只差局部文字。',
  '声明用例正文最短 / 平均 / 最长为 '+range(sizes)+'，选后正文合计为 '+range(amounts)+'。','',
  ...(ex?['逐条路径的篇幅界限由结构推算，按键示例可复现最短和最长值。没有逐字审读所有排列。','','| 范围 | 最短 | 最长 | 最短示例 | 最长示例 |','|---|---:|---:|---|---|',...lens.map((x,i)=>'| '+(i===n?'全篇':'第'+(i+1)+'章')+' | '+x.lo+' | '+x.hi+' | '+x.path+' | '+x.long+' |')]:['未计算全部路径的字数范围。']),
  '','每章按全部选项变体分别统计。短回应仅供编辑定位，结合后文判断。','',
  '| 章节 | 选后最短 / 平均 / 最长 | 不足百字 | 最短选项 |','|---|---|---|---|',
  ...s.chapters.map((c,i)=>{
   const entries=c.forks.flatMap(f=>f.options).map(o=>[o.id,measured.outcomes[o.id]]).sort((a,b)=>a[1]-b[1]);
   return '| '+(i+1)+' | '+range(entries.map(a=>a[1]))+' | '+entries.filter(v=>v[1]<100).length+' / '+entries.length+' | '+entries[0][0]+' |';
  }),'','各组改选按表中最先命中的差异归类。只比较可见文字，不能推出因果强弱。',...Array.from(effects,([k,v])=>'- '+k+' '+v+' 组'),'',
  '回望中有 '+distinct('pattern')+' 种行为描述、'+distinct('tension')+' 种矛盾、'+distinct('unspoken')+' 种解释和 '+distinct('question')+' 个问题。','',
  ...(obligations.length?['### 指定承诺与禁用经历','',...obligations.map(x=>'- '+x),'']:[]),
  ...replay,'### 待人工复读','',...(issues.size?[...issues].map(x=>'- '+x):['未命中表层提示。仍须核实人物、场面、因果和措辞。']),''];
 if(issues.size)warn(issues.size+' 项编辑复核。'+[...issues].slice(0,2).join('。'));
 if(!strict)warn('只完成结构检查，未按完整内容约定验收');
 return {lines,measured,strict,summary:(strict?'内容约定已核对':'结构草稿')+'。'+(total?'单轮正文 '+total.lo+'–'+total.hi+'。':'仅统计用例。')+'需人工复读。'};
}

// One finite-state check per promise. Keep only flags affecting the specified
// phrases or a relevant ending. The witness is a path prefix to the first fault.
function checkPromise(rule,r,g,fail){
 keys(rule,'after before release need avoid','promises');
 const ids=new Set(r.nodes.flatMap(f=>f.options.map(o=>o.id)));
 const {after:trigger,before,release=[],need=[],avoid=[]}=rule;
 ensure(ids.has(trigger),'未知承诺选项 '+trigger);
 ensure(before===undefined||r.byId.has(before),'未知期限节点 '+before);
 for(const a of [release,need,avoid])ensure(Array.isArray(a)&&a.every(str),'承诺字段要求非空短语数组');
 ensure(need.length+avoid.length>0&&release.every(x=>ids.has(x)&&x!==trigger),'承诺缺少证据或解除选项无效');
 const hit=(xs,phrases)=>phrases.find(p=>xs.some(x=>x.includes(p)));
 const relevant=[...need,...avoid],watch=new Set();
 if([...g.groups.values()].some(({e})=>hit([e.text],relevant)))for(const x of g.watch)watch.add(x);
 for(const f of r.nodes)for(const e of f.echoes??[])if(hit([e.text],relevant))watch.add(e.ifFlag);
 const done=new Set(),N=r.nodes.length;
 let bad='',started=false;
 function run(i,status,flags,path){
  if(bad)return;
  const k=i+'_'+status+'_'+[...flags].sort().join('|');
  if(done.has(k))return;
  done.add(k);
  ensure(done.size<=100000,'承诺 '+trigger+' 超出十万状态，按节点拆小再测');
  function test(text,buttons=[]){
   const banned=hit([...text,...buttons],avoid);
   if(banned)bad='出现「'+banned+'」';
   if(status===1&&hit(text,need))status=2;
  }
  if(i===N){
   if(status)test([r.ending(flags).text]);
   if(!bad&&status===1)bad='至尾声未兑现 '+need.join(' / ');
   if(bad)bad+='，路径 '+path;
   return;
  }
  const f=r.nodes[i];
  if(status&&f.id===before){
   if(status===1)bad='进入 '+before+' 前未兑现 '+need.join(' / ')+'，路径 '+path;
   return;
  }
  if(status)test([...f.scenes,...(f.echoes??[]).filter(x=>flags.has(x.ifFlag)).map(x=>x.text)],f.options.map(o=>o.text));
  if(bad){bad+='，位置 '+f.id+'，路径 '+path;return}
  const entered=status;
  for(const [idx,o] of f.options.entries()){
   status=entered;
   const nextPath=path+'ABCD'[idx];
   if(status&&release.includes(o.id))continue;
   if(status)test(after(o));
   if(bad){bad+='，位置 '+o.id+'，路径 '+nextPath;return}
   if(o.id===trigger){started=true;status=need.length?1:2}
   const fl=new Set(flags);
   for(const x of o.sets??[])if(watch.has(x))fl.add(x);
   run(r.next(i,o),status,fl,nextPath);
   if(bad)return;
  }
 }
 run(0,0,new Set(),'');
 ensure(started,'未触发承诺 '+trigger);
 if(bad)fail('承诺 '+trigger+' · '+bad);
 return trigger+' 检查 '+done.size+' 个状态';
}
