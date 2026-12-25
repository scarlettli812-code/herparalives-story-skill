// 极小的接口示例，三章各一题。只验证结构，篇幅不代表完整作品。
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
function option(id,text,reason,outcome,gain,cost,unknown,dimension,next){
 return {id,text,reason,outcome,gain,cost,unknown,dimension,direction:'up',deltas:{[dimension]:1},sets:[id],next};
}
function chapter(id,title,forks,coachDefault){return {id,title,forks,coachDefault,coach:{}}}
function end(id,title,text,pattern,question,choiceId,note){
 return {id,title,text,requires:[choiceId],analysis:{turningPoints:[{choiceId,note}],
  mirror:{pattern,tension:'拥有这卷带子和愿意让人听，是两件事。',unspoken:'你也许还没想好，要把当晚的声音留给谁。',question}}};
}
export const story={
 id:'rain-on-tin',kind:'ordinary',status:'draft',aiAssisted:true,
 card:{name:'阿冬',tagline:'铁皮顶',theme:'声音',minutes:2,intensity:'轻',question:'拆棚前的最后一场雨，录音机里还有九十秒。'},
 person:{ageRange:'三十岁',occupation:'音效师',state:'等这场雨等了半个月'},
 situation:{who:'阿冬在旧戏棚后门架起话筒。',wants:'她想留下戏棚的声音。',resources:['一卷旧磁带'],constraints:['明早拆棚']},
 chapters:[
  chapter('one','起风',[{id:'gate',scenes:['雨追着场务老蔡进门，他正把最后一叠凳子往台上搬。'],prompt:'话筒摆哪儿？',options:[
   option('roof','架到梁上去。','老蔡扶住梯子。','铁皮像一张刚绷好的鼓面。','近处的雨声','占用老蔡的时间','收音会不会太响','achievement','high'),
   option('crowd','搁凳子底下吧。','她在凳脚贴了一截红胶布。','老蔡见了，特意绕开那条凳子。','棚里的人声','脚步的杂音','还能不能听清雨','relationship','low')
  ]}],'你先挑了想听的位置。'),
  chapter('two','雨急',[
   {id:'high',scenes:['第一颗雨点直接砸在话筒罩上。'],prompt:'还要爬一回吗？',options:[
    option('lift','再垫块布。','梯子又支开了。','录音里多了一阵衣料的窸窣声。','小一些的音量','衣料声','布会不会滑开','stability','last'),
    option('stay','就这么录。','她站在梯子下边。','耳机里滚过一长串闷雷。','原声','爆音','可用的时长','freedom','last')]},
   {id:'low',scenes:['凳子底下传来一声很轻的咳嗽。'],prompt:'老蔡弯腰看她。',options:[
    option('ask','“蔡叔，能录你搬凳子吗？”','他说行。','他蹑手蹑脚地走起了台步。','得到许可','动作变了','会录下什么','relationship','last'),
    option('mute','先关掉。','她压下暂停键。','等他搬完了，雨已经小了。','安静','错过大雨','尾声够不够','self','last')]}
  ],'录音里有你留下的空处。'),
  chapter('three','停雨',[{id:'last',scenes:['磁带转到了头。'],echoes:[{ifFlag:'roof',text:'老蔡帮她从梁上解下话筒。'},{ifFlag:'crowd',text:'红胶布在凳脚留了点胶。'}],prompt:'带子怎么收？',options:[
   option('wrap','连盒子包进防潮袋。','她压紧封口。','塑料袋鼓了个包。','保留原件','暂时听不到','下次打开是什么时候','stability','end'),
   option('play','倒回去，跟蔡叔一起听。','两个人一人戴一边耳机。','她把音量往下调了一格。','多一位听众','赶不上末班车','他听见了什么','relationship','end')
  ]}],'带子停了，棚子里还有动静。')
 ],
 endings:[
  end('box','编号七','她在袋上写了日期。回到工作室，那个鼓包还在。','你先收好了原件。','想给这卷带子留个什么名字？','wrap','她把试听留到以后。'),
  end('ear','左耳','老蔡戴反了耳机，指着左边说，那儿也漏。','你请在场的人一起听。','下回你会先问他哪一句？','play','老蔡也听见了这场雨。'),
  {id:'other',fallback:true,title:'散场','text':'雨停了。'}
 ],closingQuestion:'明天棚子没了，你还想听见什么？'
};
export const dates={when:{gate:'傍晚',high:'入夜',low:'入夜',last:'夜里'},lines:{roof:'她把话筒送上梁。',crowd:'她想听听棚子里的人。'}};
export const routes=[{name:'从梯子上听雨',path:'A'},{name:'凳子下的声音',path:'B'}];
export const checks={
 categories:['work'],layout:[1,1,1],
 cases:[
  {name:'梁上',path:'AAA',ending:'box',proof:[{step:1,part:'after',has:['扶住梯子']},{step:2,part:'main',has:['话筒罩'],not:['咳嗽']}]},
  {name:'凳子',path:'BAA',ending:'box',proof:[{step:2,part:'main',has:['咳嗽'],not:['话筒罩']}]},
  {name:'回放',path:'AAB',ending:'ear'},{name:'等雨',path:'BBB',ending:'ear'},{name:'原声',path:'ABA',ending:'box'}],
 pairs:[['梁上','凳子'],['梁上','回放']],
 editorial:{mode:'excerpt',plan:[50,25,25],pivots:[['梁上','凳子','main']],
  promises:[{after:'roof',need:['解下话筒'],avoid:['留了点胶']},{after:'crowd',need:['留了点胶'],avoid:['解下话筒']}]}
};
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const dir=process.argv[2]??'work/rain';
 mkdirSync(dir,{recursive:true});
 for(const [name,data] of Object.entries({story,tests:checks,chronology:dates,routes}))
  writeFileSync(resolve(dir,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
}
