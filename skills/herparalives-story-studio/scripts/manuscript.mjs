#!/usr/bin/env node
import {readFileSync,writeFileSync} from 'node:fs';
import {engine} from './runtime.mjs';
import {companion} from './replay.mjs';

function load(filename){return JSON.parse(readFileSync(filename,'utf8').replace(/^\uFEFF/,''))}
function main(){
 const [src,paths,out,dates,...extra]=process.argv.slice(2);
 if(!out||extra.length)throw Error('用法：node manuscript.mjs story.json ABC,BCA out.txt [chronology.json]');
 const s=load(src),r=engine(s),{meta}=companion(r,dates?load(dates):undefined);
 const list=paths.split(','),lines=['《'+s.card.tagline+'》',s.card.question,
  '手机顺读稿 · 收录 '+list.length+' 条完整路线。每条只写你实际走过的剧情，其他走法见互动版。',...list];
 for(const code of list){
  if(!/^[A-D]+$/.test(code))throw Error('无效按键 '+code);
  const v=r.read(code);
  if(!v.end)throw Error(code+' 尚未读到结局');
  lines.push('—— '+code+' ——',s.situation.who);
  let chapter=-1;
  for(const h of v.history){
   const {f,o}=h;
   if(chapter!==f.ch){chapter=f.ch;lines.push('第 '+(chapter+1)+' 章　'+f.chapter.title)}
   lines.push(...h.echo,...f.scenes,'〔'+h.key+'〕'+o.text,o.reason);
   if(o.outcome&&o.outcome!==o.reason)lines.push(o.outcome);
  }
  lines.push('尾声　'+v.end.title,v.end.text,'回头看这一路');
  for(const row of r.timeline(v,meta))if(row.note||row.longNote)lines.push(row.when+'　'+row.text+'\n'+(row.note??row.longNote));
  for(const [title,text] of r.mirror(v.end))lines.push(title+'\n'+text);
 }
 writeFileSync(out,'\uFEFF'+lines.join('\n\n')+'\n',{flag:'wx'});
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
