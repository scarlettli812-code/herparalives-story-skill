// Shared by the local reader and check runner. Input is data, never evaluated code.
export function engine(s) {
  const labels = {stability:'安稳',freedom:'自由',achievement:'成就',relationship:'关系',self:'自我'};
  const nodes = s.chapters.flatMap((c,ch)=>c.forks.map(f=>({...f,ch,chapter:c})));
  const byId = new Map(nodes.map((f,i)=>[f.id,i]));
  function next(i,o) {
    if(o.next==='end') return nodes.length;
    if(!o.next) return i+1;
    if(!byId.has(o.next)) throw Error(o.id+' 指向不存在的节点 '+o.next);
    return byId.get(o.next);
  }
  function ending(flags) {
    return s.endings.find(e=>!e.fallback && (e.requires??[]).every(x=>flags.has(x))) || s.endings.find(e=>e.fallback);
  }
  function fragment(dims) {
    const count = new Map();
    for(const d of dims) count.set(d,1+(count.get(d)??0));
    const most = Math.max(...count.values());
    const tied = [...count.keys()].filter(d=>count.get(d)===most);
    return tied.length===1?tied[0]:dims.at(-1);
  }
  function read(path) {
    const flags = new Set(), history=[], totals=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));
    let i=0, dims=[];
    const echoes = f=>(f.echoes??[]).filter(e=>flags.has(e.ifFlag)).map(e=>e.text);
    for(const key of path) {
      const f=nodes[i],o=f?.options['ABCD'.indexOf(key)];
      if(!o) throw Error('第 '+(history.length+1)+' 次选择 '+key+' 在 '+(f?.id??'已结束的路径')+' 不可用');
      const h={f,o,echo:echoes(f),key};
      for(const x of o.sets??[]) flags.add(x);
      for(const [k,n] of Object.entries(o.deltas??{})) totals[k]+=n;
      dims.push(o.dimension);
      i=next(i,o);
      if(nodes[i]?.ch!==f.ch) {
        h.fragment=fragment(dims);
        h.recap=f.chapter.coach[h.fragment]??f.chapter.coachDefault;
        dims=[];
      }
      history.push(h);
    }
    const f=nodes[i];
    return {history,totals,flags,f,echo:f?echoes(f):[],end:f?null:ending(flags)};
  }
  function mirror(e) {
    const a=e.analysis, m=a?.mirror;
    return m ? [['我看到的模式',m.pattern],['这里有一处矛盾',m.tension],['你大概没有说出口的',m.unspoken],['留给自己的问题',m.question]]
      : [['留给自己的问题',s.closingQuestion],...['protected','givenUp'].flatMap((k,i)=>a?.[k]?.length?[[i?'你反复放下的':'你反复回到的那件事',a[k].join('、')]]:[])];
  }
  function finish(e) {
    return [e.title,e.text,...(e.analysis?.protected??[]),...(e.analysis?.givenUp??[]),...(e.losses??[]),
      ...(e.losses?.length?(e.unresolved??[]):[]),...(e.analysis?.turningPoints??[]).map(t=>t.note),s.closingQuestion];
  }
  function response(o) {
    return [o.reason,o.outcome!==o.reason?o.outcome:null,o.gain,o.cost,o.unknown].filter(Boolean);
  }
  function timeline(v,meta={}) {
    const notes=new Map((v.end?.analysis?.turningPoints??[]).map(x=>[x.choiceId,x.note]));
    const get=(dict,k)=>dict&&Object.hasOwn(dict,k)?dict[k]:undefined;
    return v.history.map(({f,o},index)=>({
      index, choiceId:o.id, text:o.text, when:get(meta.when,f.id)??f.chapter.title,
      note:notes.get(o.id)??get(meta.lines,o.id),
      longNote:get(meta.longNotes,o.id),priority:notes.has(o.id)?2:get(meta.lines,o.id)?1:0
    }));
  }
  return {timeline,labels,nodes,next,byId,ending,fragment,read,mirror,finish,response};
}
