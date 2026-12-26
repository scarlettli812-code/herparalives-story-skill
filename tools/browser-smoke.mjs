#!/usr/bin/env node
// Integration test for the bundled reader only. Uses a temporary Chrome profile,
// an iframe with its own viewport and data from local JSON. Nothing is served.
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {compile} from '../skills/herparalives-story-studio/scripts/variants.mjs';
import {buildHTML} from '../skills/herparalives-story-studio/scripts/export.mjs';
import {engine} from '../skills/herparalives-story-studio/scripts/runtime.mjs';
import {companion} from '../skills/herparalives-story-studio/scripts/replay.mjs';
import {story,dates,routes} from '../examples/rain.mjs';

const [src,code='AAA',dateFile,routeFile,readerFile]=process.argv.slice(2);
const json=p=>p&&p!=='-'?JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,'')):undefined;
const {story:sample,offline}=compile(json(src)??structuredClone(story),json(readerFile));
if(!src){
 // Stress multiple conditional paragraphs and a long uninterrupted line.
 sample.chapters[0].forks[0].options[0].sets.push('wind','dog');
 sample.chapters[2].forks[0].echoes.push(
  {ifFlag:'wind',text:'风吹散了长椅上的一沓戏单。'.repeat(45)+'\n有人跑回来捡。'},
  {ifFlag:'dog',text:'门附近的小狗连打了两个喷嚏。'}
 );
}
const r=engine(sample);
const extras=companion(r,src?json(dateFile):dates,src?json(routeFile):routes);
Object.assign(extras.meta,offline);
const v=r.read(code);
if(!v.end)throw Error('请提供一条完整的选择序列');
const alternate=code.slice(0,-1)+(code.endsWith('A')?'B':'A');
const other=r.read(alternate);
const expected={code,heading:v.end.title,other:other.end?.title,echo:v.history.map(x=>x.echo.length),
 panel:offline.variants?.some(g=>g.options.some(o=>o.id===v.end.id))??false,
 notes:r.timeline(v,extras.meta).flatMap(x=>[x.note,x.longNote]).filter(Boolean)};
const serialize=data=>JSON.stringify(data).replaceAll('<','\\u003c');
function verify(html,expected){
 const result=document.getElementById('result');
 const sizes=[[375,812],[1280,900]];
 let screens=0;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 async function load(width,height){
  const frame=document.createElement('iframe');
  frame.width=String(width);frame.height=String(height);
  const loaded=new Promise(resolve=>{frame.onload=resolve});
  frame.srcdoc=html;document.body.append(frame);await loaded;
  return frame;
 }
 async function run(width,height){
  const first=await load(width,height);
  const doc=first.contentDocument,view=doc.getElementById('view');
  check(first.contentWindow.innerWidth===width,'wrong viewport');
  const fit=()=>{
   check(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1,'horizontal overflow '+width+' / '+screens);
   for(const b of doc.querySelectorAll('button')){
    const rect=b.getBoundingClientRect();
    if(rect.width>0)check(rect.left>=-1&&rect.right<=width+1,'button clipped '+b.textContent.slice(0,12));
   }
   screens++;
  };
  function click(label){
   const b=[...doc.querySelectorAll('button')].find(e=>e.textContent.includes(label)&&e.getClientRects().length);
   check(b,'missing control '+label);b.click();fit();
  }
  function choose(key){
   const button=doc.querySelectorAll('button.opt')['ABCD'.indexOf(key)];
   check(button,'missing option '+key);button.click();fit();
   doc.querySelector('#view details summary').click();fit();
   doc.querySelector('#view button.primary').click();fit();
   if(view.textContent.includes('章末回望　·')){doc.querySelector('#view button.primary').click();fit()}
  }
  fit();click('认识');click('走进这段人生');
  const size=parseFloat(first.contentWindow.getComputedStyle(view).fontSize);
  for(let n=0;n<5;n++)click('大字');
  check(parseFloat(first.contentWindow.getComputedStyle(view).fontSize)>size,'font unchanged');
  for(const [i,key] of [...expected.code].entries()){
   check(view.querySelectorAll('section.echo').length===expected.echo[i],'echo count '+i);
   choose(key);
  }
  check(view.querySelector('h1').textContent===expected.heading,'incorrect ending');
  const panel=view.querySelector('details.comparison');
  check(!!panel===expected.panel,'conditional comparison visibility');
  if(panel){
   panel.querySelector('summary').click();fit();
   click('沿这个选择重读结局');
   check(view.querySelector('h1').textContent!==expected.heading,'local change failed');
   click('返回改选前');check(view.querySelector('h1').textContent===expected.heading,'local restore failed');
  }
  click('听听最后的回望');
  for(const note of expected.notes)check(view.textContent.includes(note),'missing timeline note');
  const before=view.textContent;
  click('改选上一次');
  choose(expected.code.endsWith('A')?'B':'A');
  if(expected.other)check(view.querySelector('h1').textContent===expected.other,'incorrect alternate ending');
  click('返回改选前');check(view.textContent===before,'restore failed');
  first.remove();
  const second=await load(width,height),root=second.contentDocument;
  const resume=[...root.querySelectorAll('button')].find(b=>b.textContent.includes('继续上次进度'));
  check(resume,'missing automatic resume');resume.click();
  check(root.getElementById('view').textContent===before,'automatic resume should restore Coach');
  [...root.querySelectorAll('button')].find(b=>b.textContent==='回到封面').click();
  root.querySelector('details summary').click();
  root.querySelector('input').value=expected.code;
  [...root.querySelectorAll('button')].find(b=>b.textContent==='接着读').click();
  check(root.querySelector('h1').textContent===expected.heading,'resume failed');
  second.remove();
 }
 (async()=>{
  for(const [w,h] of sizes)await run(w,h);
  result.textContent='PASS '+screens;
 })().catch(e=>{result.textContent='FAIL '+e.message});
}
const temp=mkdtempSync(join(tmpdir(),'story-viewport-'));
try{
 const page=join(temp,'screen.html');
 writeFileSync(page,'<!doctype html><meta charset=utf-8><pre id="result">PENDING</pre><script>('+
  verify.toString()+')('+serialize(buildHTML(sample,extras))+','+serialize(expected)+')</script>');
 const chrome=spawnSync(process.env.CHROME_BIN||'google-chrome',[
  '--headless','--no-first-run','--disable-background-networking','--disable-gpu',
  '--user-data-dir='+join(temp,'profile'),'--virtual-time-budget=15000','--dump-dom',pathToFileURL(page).href
 ],{encoding:'utf8',maxBuffer:8*1024*1024,timeout:60000});
 if(chrome.error)throw chrome.error;
 const outcome=chrome.stdout.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
 if(chrome.status!==0||!outcome?.startsWith('PASS '))throw Error(outcome||chrome.stderr.slice(-600));
 console.log('Chrome 375×812 and 1280×900, layout checkpoints: '+outcome);
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:3})}
