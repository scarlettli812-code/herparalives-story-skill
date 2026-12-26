// Tiny regression fixture. Use for the file protocol, not as a literary example.
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {story,checks,dates,routes} from './rain.mjs';
export function prepare(s,c,extra){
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
  for(const e of s.endings.slice(0,-1)){
   e.analysis.protected=['当晚的声音'];e.analysis.givenUp=['干净的录音'];
   e.losses=['有人没赶上末班车'];e.unresolved=['磁带能留多久'];
  }
  const options=s.chapters.flatMap(ch=>ch.forks.flatMap(f=>f.options));
  extra.longNotes=Object.fromEntries(options.map(o=>[o.id,o.reason]));
  options.at(-1).direction='down';options.at(-1).deltas={};
}
export function addComparison(s,c,extra){
 extra.longNotes.lift='你爬第二次梯子，给雨声垫了一层布。';
 extra.variants=[{ending:'box_roof',label:'听听两种录法',after:1,options:[
  {id:'box_cloth',choiceId:'lift',title:'布角',text:'一块蓝布露在盒外。',note:'你又垫了一块布。',mirror:{
   unspoken:'蓝布露出的一角，或许是你留给老蔡的记号。'}},
  {id:'box_thunder',choiceId:'stay',after:2,title:'满格',text:'电平针打到红格，停在那里。',mirror:{
   unspoken:'你听见了闷雷，也记得指针抵在红格上。',question:'你还想听那一声雷吗？'}}
 ]}];
 c.cases[0].ending='box_cloth';
 c.cases[0].proof.push({part:'ending',has:['蓝布'],not:['红格']},{part:'mirror.unspoken',has:['蓝布'],not:['红格']});
 c.cases.push({name:'雷声',path:'ABA',ending:'box_thunder',proof:[
  {part:'ending',has:['红格'],not:['蓝布']},{part:'mirror.unspoken',has:['红格'],not:['蓝布']}]});
 c.pairs.push(['梁上','雷声']);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const dir=process.argv[2]??'work/comparison',data=structuredClone({story,tests:checks,chronology:dates,routes,reader:{}});
 prepare(data.story,data.tests,data.reader);
 addComparison(data.story,data.tests,data.reader);
 mkdirSync(dir,{recursive:true});
 for(const [name,obj] of Object.entries(data))
  writeFileSync(resolve(dir,name+'.json'),JSON.stringify(obj,null,2)+'\n',{flag:'wx'});
}
