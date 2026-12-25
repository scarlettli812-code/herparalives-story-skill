import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {story,checks,dates,routes} from '../examples/rain.mjs';
import {engine} from '../skills/herparalives-story-studio/scripts/runtime.mjs';
import {routeFloor} from '../skills/herparalives-story-studio/scripts/editorial.mjs';
import {companion} from '../skills/herparalives-story-studio/scripts/replay.mjs';
import {reader,replay} from '../test-support/ui.mjs';

const scripts=fileURLToPath(new URL('../skills/herparalives-story-studio/scripts/',import.meta.url));
function run(name,args){
 const p=spawnSync(process.execPath,[join(scripts,name),...args],{encoding:'utf8'});
 return {ok:p.status===0,log:p.stderr+p.stdout};
}
function fixture(t,change=()=>{},review=true){
 const folder=mkdtempSync(join(tmpdir(),'story-')),out=join(folder,'out');
 t.after(()=>rmSync(folder,{recursive:true,force:true}));
 const data=structuredClone({story,checks,dates,routes});
 change(data.story,data.checks,data.dates,data.routes);
 const paths={};
 for(const [key,val] of Object.entries(data)){
  paths[key]=join(folder,key+'.json');writeFileSync(paths[key],JSON.stringify(val));
 }
 const args=[paths.story,'--timeline',paths.dates,'--routes',paths.routes,'--out',out,'--ts'];
 if(review)args.push('--test',paths.checks,'--review');
 const result=run('story.mjs',args);
 return {...result,args,out,paths,data,read:file=>readFileSync(join(out,file),'utf8')};
}
test('all eight walks and the site tie rule',t=>{
 const f=fixture(t);assert(f.ok,f.log);
 const r=engine(story);
 assert.equal(r.fragment(['self','self','freedom','freedom','relationship']),'relationship');
 const {ranges}=JSON.parse(f.read('reading.json'));
 assert.equal(ranges.length,4);
 assert.deepEqual([ranges[3].lo,ranges[3].hi],[117,126]);
 for(let i=0;i<8;i++){
  const path=i.toString(2).padStart(3,'0').replaceAll('0','A').replaceAll('1','B');
  replay(reader(f.read('play.html')),path,r);
 }
 assert(!run('story.mjs',f.args).ok);
});
test('ordered notes, edit, nested backtrack, restore, resume and escaped content',t=>{
 const payload='</script><script>throw Error(42)</script>$&';
 const f=fixture(t,(s,c,d)=>{s.card.question=payload;d.lines.play='次选说明';d.lines.ask=payload});
 assert(f.ok,f.log);
 assert(!f.read(story.id+'.ts').includes('次选说明'));
 const html=f.read('play.html'),ui=reader(html);
 assert(ui.view.text.includes(payload));
 ui.go('AD');assert.equal(ui.state().mode,'card');
 ui.click('大字');assert.equal(ui.view.style.fontSize,'110%');
 ui.go(' baB ');ui.click('听听最后');
 assert(!ui.view.text.includes('次选说明'));
 assert(ui.view.text.indexOf('她想听听')<ui.view.text.indexOf('老蔡也听见'));
 assert(ui.view.text.includes('入夜')&&ui.view.text.includes(payload));
 ui.click('她想听听');assert.equal(ui.state().path,'');
 ui.click('架到梁上');ui.click('本章回望');ui.click('翻开下一章');
 assert(!ui.view.text.includes('咳嗽'));
 ui.click('改选上一次');ui.click('返回改选前');
 assert.equal(ui.state().path,'BAB');assert.equal(ui.state().mode,'coach');
 ui.click('改选上一次');ui.click('连盒子');ui.click('本章回望');ui.click('走向结局');
 assert(ui.view.text.includes('编号七'));ui.click('返回改选前');assert(ui.view.text.includes('老蔡也听见'));
 const fresh=reader(html);fresh.go('BAB');assert(fresh.view.text.includes('左耳'));
 fresh.click('回到封面');fresh.click('从梯子上听雨');assert.equal(fresh.state().path,'A');
});
test('fallback with no analysis is playable only in preview',t=>{
 const change=s=>{s.endings=s.endings.slice(2)};
 const f=fixture(t,change,false);assert(f.ok,f.log);
 const ui=reader(f.read('play.html'));ui.go('BBB');ui.click('听听最后');assert(ui.view.text.includes(story.closingQuestion));
 assert.match(fixture(t,change).log,/兜底结局在实走中命中/);
});
test('timeline, choices, data and text follow only the selected route',t=>{
 const f=fixture(t);
 const txt=join(f.out,'phone.txt'),args=[f.paths.story,'AAA',txt,f.paths.dates];
 assert(run('manuscript.mjs',args).ok);assert(!run('manuscript.mjs',args).ok);
 const text=readFileSync(txt,'utf8');assert(text.includes('解下话筒')&&!text.includes('咳嗽'));
 assert(!run('manuscript.mjs',[f.paths.story,'AA',txt+'x']).ok);
 assert.throws(()=>companion(engine(story),{when:{fake:'周六'}}));
 assert.throws(()=>companion(engine(story),{},[{name:'断路',path:'ABBBA'}]));
});
test('replay flags repeated prose and derives reachable coach entries from paths',t=>{
 const f=fixture(t,s=>{
  const c=s.chapters[0];c.coach={freedom:'此路不通'};
  for(const o of c.forks[0].options)o.outcome+='\n他们望着院子的雨等了很久。';
  s.endings[1].title=s.endings[0].title;
  s.endings[1].text=s.endings[0].text;
 },false);
 assert(f.ok,f.log);const md=f.read('audit.md');
 for(const phrase of ['章末无法触发 freedom','同组回应共用收尾','共用标题','共用开头','共用收束'])assert(md.includes(phrase),phrase);
});
test('three simultaneous echoes are separated and never fabricated by the union of incompatible histories',t=>{
 const f=fixture(t,s=>{
  s.chapters[0].forks[0].options[0].sets.push('x','y');
  s.chapters[2].forks[0].echoes.push({ifFlag:'x',text:'一\n二'},{ifFlag:'y',text:'三'});
 },false);
 assert(f.ok,f.log);assert.match(f.read('audit.md'),/同屏 3 段/);assert.doesNotMatch(f.read('audit.md'),/同屏 4 段/);
 const ui=reader(f.read('play.html'));ui.go('AA');assert.equal(ui.view.tree.filter(e=>e.className==='echo').length,3);
});
for(const [label,change,expected] of [
 ['cycle',s=>s.chapters[1].forks[0].options[0].next='high',/发现循环/],
 ['missing edge',s=>s.chapters[1].forks[0].options[0].next='gone',/不存在的节点/],
 ['unreachable fork',s=>s.chapters[0].forks[0].options[1].next='high',/不可达节点/],
 ['length',(s,c)=>c.layout[2]=2,/实走/],
 ['unknown echo',s=>s.chapters[2].forks[0].echoes[1].ifFlag='zzz',/无可达/],
 ['overlap',s=>s.endings[1].requires=['roof'],/同时满足多个/],
 ['false memory',s=>s.endings[1].analysis.turningPoints[0].choiceId='wrap',/没有选过/],
 ['late shrink',(s,c)=>c.editorial.plan[2]=200,/低于计划/],
 ['wrong story fact',(s,c)=>c.editorial.promises[0].need=['卷帘门'],/承诺 roof/],
 ['negative score',s=>s.chapters[0].forks[0].options[1].deltas.self=-1,/0–3/]
])test('reject '+label,t=>{
 const f=fixture(t,change);assert(!f.ok);assert.match(f.log,expected);assert(!existsSync(f.out));
});

test('save limits and compressed long graph',t=>{
 const build=(s,n=5)=>{
  s.chapters=Array.from({length:n},(_,c)=>({
   id:'ch'+c,title:'合流',coachDefault:'走完这一章。',coach:{},
   forks:Array.from({length:n===5?3:6},(_,i)=>({
    id:'p'+c+'_'+i,prompt:'手里的东西呢？',scenes:['她回身望了一眼。'],
    options:['桌上','椅上','窗边'].map((text,k)=>({
     id:'o'+c+'_'+i+'_'+k,text,cost:'沾了灰',dimension:['self','freedom','stability'][k],
     direction:'up',reason:'放在'+text+'。',sets:['x'+k]
    }))
   }))
  }));
  s.endings=[{id:'plain',title:'散场',text:'场地空了。',requires:[]},s.endings.at(-1)];
 };
 const make=(count)=>fixture(t,(s,c,d,n)=>{
  build(s,count);delete d.when;delete d.lines;n.length=0;
 },false);
 const f=make(5);
 assert(f.ok,f.log);assert.match(f.log,/14348907 条选择序列，合并为 16 个计算状态/);
 assert.match(make(7).log,/40 次选择上限/);
 assert.match(fixture(t,s=>s.id='a'.repeat(101)).log,/故事 ID 最长/);
});
test('prose proof detects inverted or repeated events even if all phrases are present',t=>{
 const sequence=['第一颗雨点','解下话筒','磁带转到了头'];
 const check=(order,once)=>fixture(t,(s,c)=>c.cases[0].proof.push({part:'story',order,once}));
 const accepted=check(sequence,['解下话筒']);assert(accepted.ok,accepted.log);
 assert.match(check([...sequence].reverse(),['解下话筒']).log,/次序错误/);
 assert.match(check(sequence,['她']).log,/应只出现一次/);
 assert.match(check(sequence,['架到梁上去']).log,/实际 0 次/);
});

function original(t,mutate){
 return fixture(t,(s,c,d,n)=>{
  c.editorial.mode='original';
  s.chapters[0].coach={achievement:'先往高处听。',relationship:'先看棚里人。'};
  s.chapters[1].coach={stability:'再垫一层。',freedom:'留着原声。',relationship:'先问过再录。',self:'先停一下。'};
  s.chapters[2].coach={stability:'收进袋子。',relationship:'一起回听。'};
  s.chapters[2].forks[0].echoes.push(
   {ifFlag:'lift',text:'布角还搭在罩子上。'},
   {ifFlag:'stay',text:'耳朵还嗡嗡响。'},
   {ifFlag:'ask',text:'蔡叔笑着点了点头。'},
   {ifFlag:'mute',text:'带子中间静了一拍。'}
  );
  s.endings=[
   {...s.endings[0],id:'box_roof',requires:['roof','wrap'],text:'第一段雨停了。\n\n第二段屋檐滴水。\n\n第三段她收好磁带。'},
   {...s.endings[0],id:'box_crowd',requires:['crowd','wrap'],text:'第一段凳子排齐了。\n\n第二段老蔡关了灯。\n\n第三段她在袋上写日期。'},
   {...s.endings[1],id:'ear_roof',requires:['roof','play'],text:'第一段梁上还在滴水。\n\n第二段老蔡戴反耳机。\n\n第三段两人听完闷雷。'},
   {...s.endings[1],id:'ear_crowd',requires:['crowd','play'],text:'第一段红胶布还粘着。\n\n第二段老蔡听见台步。\n\n第三段棚子空了下来。'},
   s.endings.at(-1)
  ];
  for(const e of s.endings.slice(0,-1)){
   const early=e.requires[0];e.analysis=structuredClone(e.analysis);
   e.analysis.turningPoints.unshift({choiceId:early,note:early==='roof'?'她把话筒举上梁。':'她把话筒留在凳下。'});
   e.analysis.mirror.pattern+=(early==='roof'?'从梁上开始。':'从凳下开始。');
  }
  c.cases=[
   {name:'梁上',path:'AAA',ending:'box_roof',proof:[{step:1,part:'after',has:['扶住梯子']},{step:2,part:'main',has:['话筒罩'],not:['咳嗽']},{part:'ending',has:['屋檐滴水']}]},
   {name:'凳子',path:'BAA',ending:'box_crowd',proof:[{step:2,part:'main',has:['咳嗽'],not:['话筒罩']},{part:'ending',has:['凳子排齐']}]},
   {name:'回放',path:'AAB',ending:'ear_roof'},
   {name:'等雨',path:'BBB',ending:'ear_crowd'}
  ];
  c.pairs=[['梁上','凳子'],['梁上','回放']];
  mutate(s,c,d,n);
 });
}
test('full-length original defaults do not affect excerpts, short plans or rewrites',()=>{
 const plan=[2050,2100,2200,2150,2300];
 const full={mode:'original',plan};
 assert.equal(routeFloor(full),10000);
 assert.equal(routeFloor({...full,plan:Array(5).fill(2000)}),10000);
 assert.equal(routeFloor({...full,plan:[1999,2000,2000,2000,2000]}),0);
 assert.equal(routeFloor({...full,plan:[6000,6000]}),0);
 assert.equal(routeFloor({...full,minRoute:9500}),9500);
 assert.equal(routeFloor({mode:'excerpt',plan}),0);
 assert.equal(routeFloor({mode:'rewrite'}),0);
});
test('shortest route must meet the floor even if never sampled',t=>{
 const check=minRoute=>original(t,(s,c)=>{
  // All declared paths start with AA or B. Only AB misses both extra passages.
  const [high,low]=s.chapters[1].forks;
  high.options[0].outcome+='她下了梯子，又把那块湿布拧了一把，水顺着裤脚一直淌进鞋里。';
  low.scenes.push('老蔡在门口跺了好几下脚，等脚底的泥掉干净了才肯进来。');
  c.editorial.minRoute=minRoute;
 });
 const f=check();
 assert.ok(f.ok,f.log);
 const {ranges,routes}=JSON.parse(f.read('reading.json'));
 const {lo,path}=ranges.at(-1);
 assert.match(path,/^AB/);
 assert.ok(Object.values(routes).every(r=>r.chapters.reduce((a,b)=>a+b,0)>lo));
 const pass=check(lo);
 assert.ok(pass.ok,pass.log);
 assert.ok(pass.read('audit.md').includes('正文下限为 '+lo));
 const short=check(lo+1);
 assert.ok(!short.ok);
 assert.ok(short.log.includes('低于单线下限 '+(lo+1)+'，路径 '+path),short.log);
 for(const invalid of [0,null,1.5,'100'])assert.match(check(invalid).log,/minRoute 须为正整数/);
});
test('strict original blocks missing coach dims, dead flags, last-chapter-only endings, and copied sibling endings',t=>{
 const makeOrig=mutate=>original(t,mutate);
 const clean=makeOrig(()=>{});
 assert(clean.ok,clean.log);
 const missCoach=makeOrig(s=>{delete s.chapters[0].coach.achievement});
 assert(!missCoach.ok);assert.match(missCoach.log,/章末缺少可达维度回望/);
 const noEarlyProof=makeOrig((s,c)=>{c.cases[0].proof=c.cases[0].proof.filter(p=>p.part!=='ending')});
 assert(!noEarlyProof.ok);assert.match(noEarlyProof.log,/原创需至少一组前中章单题改选/);
 const deadFlag=makeOrig(s=>{s.chapters[0].forks[0].options[0].sets.push('unused_flag')});
 assert(!deadFlag.ok);assert.match(deadFlag.log,/存在未被引用的死标记.*unused_flag/);
 const lateOnly=makeOrig((s,c)=>{
  s.endings=[
   {...s.endings[0],id:'box',requires:['wrap']},
   {...s.endings[2],id:'ear',requires:['play']},
   s.endings.at(-1)
  ];
  for(const e of s.endings.slice(0,-1))e.analysis.turningPoints=e.analysis.turningPoints.filter(x=>!['roof','crowd'].includes(x.choiceId));
  c.cases[0].ending='box';c.cases[1].ending='box';c.cases[2].ending='ear';c.cases[3].ending='ear';
 });
 assert(!lateOnly.ok);assert.match(lateOnly.log,/全部正式结局仅由最后一章决定/);
 const copyEnd=makeOrig(s=>{
  const shared='共享中间第一段，字数足够长用来检测复用。\n\n共享中间第二段，几乎完全一样没有变化。';
  s.endings[0].text='开头甲。\n\n'+shared+'\n\n结尾甲。';
  s.endings[2].text='开头乙。\n\n'+shared+'\n\n结尾乙。';
 });
 assert(!copyEnd.ok);assert.match(copyEnd.log,/末次改选结局正文重合过高/);
});
test('an earlier decision can select a different last chapter by next alone',t=>{
 const f=original(t,s=>{
  const last=s.chapters[2].forks[0],low=structuredClone(last);
  low.id='low_last';
  s.chapters[2].forks.push(low);
  for(const o of s.chapters[1].forks[1].options)o.next=low.id;
  last.echoes=last.echoes.filter(e=>['roof','lift','stay'].includes(e.ifFlag));
  low.echoes=low.echoes.filter(e=>['crowd','ask','mute'].includes(e.ifFlag));
  for(const o of low.options){o.id+='_low';o.sets=[o.id]}
  for(const e of s.endings.filter(e=>!e.fallback)){
   const [early,late]=e.requires;
   const choice=early==='crowd'?late+'_low':late;
   e.requires=[choice];
   e.analysis.turningPoints.find(p=>p.choiceId===late).choiceId=choice;
  }
 });
 assert(f.ok,f.log);
 assert.doesNotMatch(f.read('audit.md'),/全部正式结局仅由最后一章决定/);
});
test('adding the same early flag to every ending cannot fake a branch',t=>{
 const f=fixture(t,s=>{
  for(const o of s.chapters[0].forks[0].options)o.sets.push('recorded');
  for(const e of s.endings.filter(e=>!e.fallback))e.requires.push('recorded');
 });
 assert(f.ok,f.log);
 assert.match(f.read('audit.md'),/全部正式结局仅由最后一章决定/);
});
test('conditions ignored by the fallback do not consume flags',t=>{
 const f=original(t,s=>{
  s.chapters[0].forks[0].options[0].sets.push('ignored');
  s.endings.at(-1).requires=['ignored'];
 });
 assert(!f.ok);assert.match(f.log,/未被引用的死标记.*ignored/);
});
test('reader removes generic fiction label and shows progress bar and dimension',t=>{
 const f=fixture(t);assert(f.ok,f.log);
 const ui=reader(f.read('play.html'));
 ui.click('认识');
 assert(!ui.view.text.includes('原创虚构人物'));
 ui.click('走进这段人生');
 assert(ui.view.tree.some(e=>e.className==='progress'));
 assert(ui.status.text.includes('1/3'));
 ui.click('架到梁上');
 assert(ui.view.text.includes('倾向维度')&&ui.view.text.includes('成就'));
});

test('automatically resume exact result and chapter, preserve cover, reset on new story',t=>{
 const f=fixture(t),store=new Map(),open=()=>reader(f.read('play.html'),store);
 let ui=open();ui.click('认识');ui.click('走进这段人生');ui.click('架到梁上');
 ui=open();ui.click('继续上次进度');assert.equal(ui.state().mode,'result');assert(ui.view.text.includes('老蔡扶住梯子'));
 ui.click('本章回望');ui=open();ui.click('继续上次进度');assert.equal(ui.state().mode,'chapter');
 ui.click('翻开下一章');ui.click('回到封面');ui.click('继续上次进度');assert.equal(ui.state().path,'A');
 ui.click('回到封面');ui.click('认识');ui.click('走进这段人生');
 ui=open();ui.click('继续上次进度');assert.equal(ui.state().path,'');assert.equal(ui.state().mode,'read');
});
