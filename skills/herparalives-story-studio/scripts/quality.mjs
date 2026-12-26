// Compare what is visible at the same position, independent of fork IDs.
// Use multisets so repeating a stock passage doesn't make it less visible.
const plain=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function signature(id,prose){
 const lines=prose.split(/\n+/u).map(plain).filter(Boolean), text=lines.join('');
 const chars=[...text],grams=new Map(),count=Math.max(0,chars.length-2);
 for(let i=0;i<count;i++){
  const key=chars.slice(i,i+3).join('');
  grams.set(key,(grams.get(key)??0)+1);
 }
 return {id,text,lines,grams,count};
}
function overlap(a,b){
 if(a.text===b.text)return 1;
 if(!a.count||!b.count)return 0;
 let shared=0;
 for(const [gram,n] of a.grams)shared+=Math.min(n,b.grams.get(gram)??0);
 return 2*shared/(a.count+b.count);
}
function comparisons(groups,label,threshold,block,paragraphs=false){
 let max=0,worst='',count=0;
 const seen=new Set();
 for(const group of groups)for(const [i,x] of group.entries())for(const y of group.slice(i+1)){
  const key=JSON.stringify([x.id,y.id].sort());
  if(seen.has(key))continue;
  seen.add(key);count++;
  const score=overlap(x,y),pair=x.id+' / '+y.id;
  if(score>max){worst=pair;max=score}
  const same=paragraphs?new Set(x.lines.filter(line=>y.lines.includes(line))).size:0;
  const denom=Math.max(x.lines.length,y.lines.length);
  if(score>=threshold||(same>=2&&same*2>=denom))
   block(label+'重复率过高 '+pair+'，三字片段 '+(100*score).toFixed(1)+'%'+(paragraphs?'，共用 '+same+'/'+denom+' 段':''));
 }
 return '- '+label+'核对 '+count+' 对'+(count?'，最高 '+(max*100).toFixed(1)+'% '+worst:'');
}
export function quality({r,g,source,meta,block}){
 const formal=source.endings.filter(e=>!e.fallback),all=[...g.groups.values()].map(x=>x.e).filter(e=>!e.fallback);
 const choices=r.nodes.flatMap(f=>f.options);
 const missing=choices.filter(o=>!Object.hasOwn(meta.longNotes??{},o.id));
 if(missing.length)block('longNotes 缺少选项 '+missing.map(o=>o.id).join('、'));
 const downs=choices.filter(o=>o.direction==='down');
 if(!downs.length)block('全部选项均为 up，至少写一个有实际代价的 down 选项');
 for(const o of downs)if(o.deltas?.[o.dimension]>0)block(o.id+' down 同维不能加分');
 for(const e of all){
  const absent=['protected','givenUp'].filter(k=>!e.analysis?.[k]?.length)
   .concat(['losses','unresolved'].filter(k=>!e[k]?.length));
  if(!e.analysis?.mirror)absent.push('mirror');
  if(absent.length)block(e.id+' 缺少结局字段 '+absent.join('、'));
 }
 // Two paths may meet at a different number of clicks. Propagate all depths.
 const positions=new Map(),depths=r.nodes.map(()=>new Set());depths[0].add(0);
 for(const i of g.order){
  const f=r.nodes[i],item=signature(f.id,f.scenes.join('\n'));
  for(const depth of depths[i]){
   const key=f.ch+'#'+depth;
   if(!positions.has(key))positions.set(key,[]);
   positions.get(key).push(item);
   for(const o of f.options)depths[r.next(i,o)]?.add(depth+1);
  }
 }
 const summaries=[
  '### 原创验收','',
  '- 主结局 '+formal.length+'，展开后正式结局 '+all.length+'，局部对照组 '+(meta.variants?.length??0),
  '- longNotes '+(choices.length-missing.length)+'/'+choices.length+'，down '+downs.length,
  comparisons(positions.values(),'同位置支线正文',.65,block),
  comparisons([formal.map(e=>signature(e.id,e.text))],'主结局正文',.55,block,true),''
 ];
 // The primary text is checked before any inserts; also catch duplicates
 // introduced by large insertions across different main endings.
 if(meta.variants?.length){
  const parent=new Map(meta.variants.flatMap(group=>group.options.map(o=>[o.id,group.ending])));
  const family=e=>parent.get(e.id)??e.id;
  const items=all.map(e=>signature(e.id,e.text));
  for(const [i,x] of items.entries())for(const y of items.slice(i+1))
   if(family(x)!==family(y)&&overlap(x,y)>=.55)block('跨主结局展开后正文重复率过高 '+x.id+' / '+y.id);
 }
 return summaries;
}

// Give a second reader traceable pairs. No lexical heuristic can certify
// that an object belongs to the right character, or even to this scene.
export function reviewRows(g,meta){
 const ids=new Map((meta.variants??[]).flatMap(group=>group.options.map(o=>[o.id,o.choiceId])));
 const rows=['### 独立审读清单（待核，不代表已通过）','',
  '按路径核对每个结局的正文与四段回望，特别检查 unspoken、说话人、你与她或他的指代。抽取相邻路线互换对读。记录 ID、原句和反例。',''];
 for(const {e,path} of g.groups.values()){
  if(e.fallback)continue;
  const m=e.analysis?.mirror;
  rows.push('- [ ] '+e.id+' · '+path+(ids.has(e.id)?' · '+ids.get(e.id):'')+' · '+(m?.unspoken??'缺回望'));
 }
 return rows.concat('');
}
