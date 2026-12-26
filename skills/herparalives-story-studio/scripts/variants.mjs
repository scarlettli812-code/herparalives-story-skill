// The site consumes ordinary, self-contained endings. Reader-only annotations
// and the relationship between siblings live outside the exported story.
const text=x=>typeof x==='string'&&x.trim().length;
const normalized=x=>x.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'');
function requireThat(test,message){if(!test)throw Error('试玩配置 · '+message)}
function object(value,keys,loc){
 requireThat(value&&typeof value==='object'&&!Array.isArray(value),loc+' 应为对象');
 if(keys)for(const k of Object.keys(value))requireThat(keys.split(' ').includes(k),loc+' 未识别字段 '+k);
}
export function compile(source,reader={}){
 object(reader,'longNotes variants','reader');
 const {longNotes={},variants=[]}=reader;
 object(longNotes,null,'longNotes');
 requireThat(Array.isArray(variants),'variants 应为数组');
 const forks=source.chapters.flatMap(c=>c.forks),options=forks.flatMap(f=>f.options);
 const ids=new Set(options.map(o=>o.id)),owners=new Map();
 for(const [id,line] of Object.entries(longNotes))
  requireThat(ids.has(id)&&text(line),'longNotes 无效记录 '+id);
 for(const o of options)for(const key of o.sets??[])owners.set(key,owners.has(key)?null:o.id);
 const groups=new Map(),index=[];
 const taken=new Set(source.endings.map(e=>e.id));
 for(const g of variants){
  object(g,'ending label after options','variants');
  const e=source.endings.find(e=>e.id===g.ending&&!e.fallback);
  requireThat(e&&!groups.has(e.id),'未知或重复的主结局 '+g.ending);
  requireThat(text(g.label)&&Array.isArray(g.options)&&g.options.length>=2,e.id+' 缺少对照标题或局部选项');
  const fields='pattern tension unspoken question';
  requireThat(fields.split(' ').every(k=>text(e.analysis?.mirror?.[k])),e.id+' 主结局须有完整 mirror');
  const paras=e.text.split(/\n+/u).filter(x=>x.trim());
  const valid=i=>Number.isInteger(i)&&i>=0&&i<=paras.length;
  requireThat(g.after===undefined||valid(g.after),e.id+' after 超出段落范围');
  const fork=forks.find(f=>f.options.some(o=>o.id===g.options[0]?.choiceId));
  requireThat(fork&&fork.options.length===g.options.length&&new Set(fork.options.map(o=>o.next)).size===1,
   e.id+' 局部对照须覆盖同一节点、去向一致的所有选项');
  const seen=new Set(),scenes=new Set(),rows=[];
  const expanded=g.options.map(v=>{
   object(v,'id choiceId flag title text after mirror note protected givenUp losses unresolved',e.id);
   const o=fork.options.find(o=>o.id===v.choiceId);
   requireThat(o&&!seen.has(o.id),e.id+' 未知或重复的对照选项 '+v.choiceId);seen.add(o.id);
   requireThat(text(v.id)&&!taken.has(v.id)&&text(v.title)&&text(v.text),o.id+' 缺少独立的 id、title 或 text');
   taken.add(v.id);
   const flag=v.flag??o.sets?.find(x=>owners.get(x)===o.id);
   requireThat(owners.get(flag)===o.id&&!e.requires?.includes(flag),o.id+' 需要独占标记且不能已被主结局要求');
   const fragment=normalized(v.text);
   requireThat(fragment&&!scenes.has(fragment),v.id+' 局部场面重复或为空');scenes.add(fragment);
   object(v.mirror,fields,v.id+'.mirror');
   requireThat(text(v.mirror.unspoken)&&Object.values(v.mirror).every(text),v.id+' 缺少专属 unspoken 或回望为空');
   const after=v.after===undefined?g.after:v.after;
   requireThat(valid(after),v.id+' after 超出段落范围');
   const parts=[...paras];parts.splice(after,0,v.text);
   const analysis={...e.analysis,mirror:{...e.analysis.mirror,...v.mirror}};
   if(v.note!==undefined){
    requireThat(text(v.note),v.id+' note 须为非空文本');
    analysis.turningPoints=[...(analysis.turningPoints??[]),{choiceId:o.id,note:v.note}];
   }
   const item={...e,id:v.id,title:v.title,text:parts.join('\n\n'),requires:[...(e.requires??[]),flag],analysis};
   for(const k of ['protected','givenUp'])if(v[k]!==undefined)analysis[k]=v[k];
   for(const k of ['losses','unresolved'])if(v[k]!==undefined)item[k]=v[k];
   rows.push({id:v.id,after,choiceId:o.id,count:v.text.split(/\n+/u).filter(x=>x.trim()).length});
   return item;
  });
  groups.set(e.id,expanded);
  index.push({ending:e.id,label:g.label,fork:fork.id,options:rows});
 }
 const story=groups.size?{...source,endings:source.endings.flatMap(e=>groups.get(e.id)??[e])}:source;
 const offline={};
 if(reader.longNotes!==undefined)offline.longNotes=longNotes;
 if(index.length)offline.variants=index;
 return {story,offline};
}
