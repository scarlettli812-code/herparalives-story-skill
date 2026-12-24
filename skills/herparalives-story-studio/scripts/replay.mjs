// Companion files are optional. Never add private navigation or dates to the site schema.
export function companion(r,meta={},presets=[]){
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 if(!obj(meta)||Object.keys(meta).some(k=>!['when','lines'].includes(k)))throw Error('时间表只接受 when 和 lines');
 for(const [key,ids] of [['when',r.byId],['lines',new Set(r.nodes.flatMap(f=>f.options.map(o=>o.id)))]]){
  const list=meta[key]===undefined?{}:meta[key];
  if(!obj(list))throw Error(key+' 应是映射');
  for(const [id,line] of Object.entries(list)){
   if(!ids.has(id)||typeof line!=='string'||!line.trim())throw Error(key+' 无效记录 '+id);
  }
 }
 if(!Array.isArray(presets))throw Error('试读路线应为数组');
 const names=new Set();
 for(const item of presets){
  if(!obj(item)||typeof item.name!=='string'||!item.name.trim()||names.has(item.name)||
    typeof item.path!=='string'||!/^[A-D]+$/.test(item.path)||Object.keys(item).some(k=>!['name','path'].includes(k)))
    throw Error('试读路线需要不重名的 name 和 path');
  r.read(item.path);
  names.add(item.name);
 }
 return {meta,presets};
}

// A chapter can be entered from different nodes. Keep exactly the within-chapter
// histogram and last dimension, since both influence the site's tie rule.
export function reachableCoaches(s,r,order){
 const reached=s.chapters.map(()=>new Set()), inputs=r.nodes.map(()=>new Map());
 inputs[0].set('',[]);
 const dims=Object.keys(r.labels);
 let count=1;
 for(const i of order){
  const f=r.nodes[i];
  for(const prior of inputs[i].values())for(const o of f.options){
   const j=r.next(i,o), seq=prior.concat(o.dimension);
   const same=r.nodes[j]?.ch===f.ch;
   if(!same)reached[f.ch].add(r.fragment(seq));
   if(!r.nodes[j])continue;
   const key=same?dims.map(d=>seq.filter(x=>x===d).length).join(',')+'|'+o.dimension:'';
   if(!inputs[j].has(key)){
    if(++count>120000)throw Error('章末状态超过 12 万，拆分后复查');
    inputs[j].set(key,same?seq:[]);
   }
  }
  inputs[i].clear();
 }
 return reached;
}
const paragraphs=t=>(t??'').split(/\n+/u).map(x=>x.trim()).filter(Boolean);
const clean=t=>t.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'');
function record(map,key,value){
 if(!map.has(key))map.set(key,new Set());
 map.get(key).add(value);
}
export function replayChecks({s,r,g,meta,flag,fail,strictOriginal=false}){
 const block=strictOriginal&&fail?fail:flag;
 const coaches=reachableCoaches(s,r,g.order), copies=new Map(), options=r.nodes.flatMap(f=>f.options);
 const results=['### 复玩与章末','','章末按实际可达的维度序列推算。并列时取本章最后一次选择。',''];
 s.chapters.forEach((c,i)=>{
  results.push('- '+c.id+'　'+[...coaches[i]].map(x=>r.labels[x]+(c.coach[x]?'':'（通用）')).join('、'));
  for(const key of Object.keys(c.coach))if(!coaches[i].has(key))flag(c.id+' 章末无法触发 '+key);
  const missing=[...coaches[i]].filter(x=>!c.coach[x]);
  if(missing.length)block(c.id+' 章末缺少可达维度回望：'+missing.join('、'));
 });
 const flagChapters=new Map(), usedFlags=new Set(), choiceChapter=new Map();
 for(const f of r.nodes){
  for(const e of f.echoes??[])usedFlags.add(e.ifFlag);
  for(const o of f.options){
   choiceChapter.set(o.id,f.ch);
   for(const x of o.sets??[]){
    if(!flagChapters.has(x))flagChapters.set(x,new Set());
    flagChapters.get(x).add(f.ch);
   }
  }
 }
 for(const e of s.endings)for(const x of e.requires??[])usedFlags.add(x);
 const deadFlags=[...flagChapters.keys()].filter(x=>!usedFlags.has(x));
 if(deadFlags.length)block('存在未被引用的死标记（未进入回响或结局）：'+deadFlags.join('、'));
 const lastCh=s.chapters.length-1;
 const reachableFormal=[...g.groups.values()].map(x=>x.e).filter(e=>!e.fallback);
 if(lastCh>=1){
  const hasEarlyEndingFlag=reachableFormal.some(e=>(e.requires??[]).some(x=>[...(flagChapters.get(x)??[])].some(ch=>ch<lastCh)));
  if(!hasEarlyEndingFlag)block('全部正式结局仅由最后一章决定，前中章关键选择未进入结局判定');
  if(s.chapters.length>=4){
   const hasEarlyTP=reachableFormal.some(e=>(e.analysis?.turningPoints??[]).some(tp=>(choiceChapter.get(tp.choiceId)??lastCh)<lastCh));
   if(!hasEarlyTP)block('终局回望只引用末章选择，缺少前中章行动呼应');
  }
 }
 if(options.every(o=>o.direction==='up'))flag('全部选项均为 up。检查代价是否在实际情节里发生，主站可能显示分值');
 if(meta.when){
  const missing=r.nodes.filter(f=>!Object.hasOwn(meta.when,f.id));
  if(missing.length)flag('时间表未覆盖 '+missing.map(f=>f.id).join('、')+'，使用章名');
 }
 for(const f of r.nodes){
  const tails=new Map();
  for(const o of f.options){
   const last=paragraphs(o.outcome||o.reason).at(-1);
   if(last&&clean(last).length>=8)record(tails,clean(last),o.id);
   for(const line of [...paragraphs(o.reason),...paragraphs(o.outcome)])if(clean(line).length>=40)record(copies,clean(line),o.id);
  }
  for(const group of tails.values())if(group.size>1)flag(f.id+' 同组回应共用收尾 '+[...group].join('、'));
  for(const line of f.scenes.flatMap(paragraphs))if(clean(line).length>=40)record(copies,clean(line),f.id);
 }
 const duplicates=new Map();
 for(const [line,group] of copies)if(group.size>1)duplicates.set([...group].join('、'),line.slice(0,16));
 for(const [group,first] of duplicates)flag('长段复用 '+group+'「'+first+'…」核实共享条件');
 const ends=new Map(s.endings.map(e=>[e.id,e]));
 for(const location of g.finalChoiceConflicts??[])block('末次改选仍命中同一结局：'+location);
 results.push('','按相同前情可切换的末次决定核对。第一屏指首段前 60 个字，收束指尾段最后 60 个字。','');
 for(const [key,groups] of g.finals)for(const ids of groups.values()){
  const items=ids.map(id=>ends.get(id));
  results.push('- '+key+' → '+ids.join('、'));
  if(items.length===1)flag(key+' 末次改选共用同一结局，复读当场回应');
  for(const [label,field] of [['标题',e=>e.title],['开头',e=>paragraphs(e.text)[0].slice(0,60)],['收束',e=>paragraphs(e.text).at(-1).slice(-60)]]){
   const groups=new Map();
   for(const e of items)record(groups,clean(field(e)),e.id);
   for(const group of groups.values())if(group.size>1)flag(key+' 末次改选共用'+label+' '+[...group].join('、'));
  }
  for(let a=0;a<items.length;a++){
   const pa=paragraphs(items[a].text).map(clean).filter(Boolean);
   const setA=new Set(pa);
   for(let b=a+1;b<items.length;b++){
    const pb=paragraphs(items[b].text).map(clean).filter(Boolean);
    const shared=new Set(pb.filter(x=>setA.has(x))).size;
    const denom=Math.max(pa.length,pb.length);
    if(clean(r.mirror(items[a]).map(x=>x[1]).join(''))===clean(r.mirror(items[b]).map(x=>x[1]).join('')))block(key+' 末次改选共用终局回望 '+items[a].id+' / '+items[b].id);
    if(clean(items[a].text)===clean(items[b].text)||(shared>=2&&denom>0&&shared/denom>=0.5)){
     block(key+' 末次改选结局正文重合过高 '+items[a].id+' / '+items[b].id+'（共用 '+shared+'/'+denom+' 段），避免只换首尾两段');
    }
   }
  }
 }
 return results.concat('');
}
