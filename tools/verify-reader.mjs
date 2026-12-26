// Node 24. Rebuild the expected HTML from JSON and our trusted template. Do not
// run code extracted from an arbitrary book or from an untrusted site checkout.
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {reader,replay} from '../test-support/ui.mjs';
import {engine} from '../skills/herparalives-story-studio/scripts/runtime.mjs';
import {companion} from '../skills/herparalives-story-studio/scripts/replay.mjs';
import {compile} from '../skills/herparalives-story-studio/scripts/variants.mjs';
import {buildHTML} from '../skills/herparalives-story-studio/scripts/export.mjs';

const [source,tests,preview,chrono,nav,root,readerFile]=process.argv.slice(2);
if(!preview)throw Error('需要 story.json tests.json play.html [chronology.json|-] [routes.json|-] [可信主站根目录|-] [reader.json]');
const load=p=>!p||p==='-'?undefined:JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const {story:s,offline}=compile(load(source),load(readerFile));
const cases=load(tests).cases,r=engine(s);
const extras=companion(r,load(chrono),load(nav));
Object.assign(extras.meta,offline);
const html=buildHTML(s,extras);
assert(html===readFileSync(preview,'utf8'),'导出文件与数据、模板或前情表不一致');
const trusted=root&&root!=='-';
const site=trusted?await import(pathToFileURL(resolve(root,'lib/journey.ts')).href):null;
const exported=load(resolve(dirname(preview),'story.json'));
assert.deepEqual(exported,s,'导出的标准 JSON 和试玩版不一致');
if(trusted){
 const {storySchema}=await import(pathToFileURL(resolve(root,'lib/story-schema.ts')).href);
 const parsed=storySchema.parse(exported);
 assert.partialDeepStrictEqual(parsed,exported,'主站丢弃了数据字段');
 const ts=readFileSync(resolve(dirname(preview),s.id+'.ts'),'utf8');
 const prefix='import { storySchema } from "../../lib/story-schema.ts";\n\nexport const story = storySchema.parse(';
 assert(ts.startsWith(prefix)&&ts.endsWith(');\n'),'TS 导出应只包装一次 schema.parse');
 assert.deepEqual(storySchema.parse(JSON.parse(ts.slice(prefix.length,-3))),parsed);
}
const ui=reader(html);
const seen=new Set(),ends=new Set();
let count=0;
for(const sample of cases){
 const {path}=sample;
 const v=r.read(path);
 if(sample.ending)assert.equal(v.end.id,sample.ending);
 replay(ui,path,r);
 for(const m of r.timeline(v,extras.meta))for(const note of [m.note,m.longNote])if(note)assert(ui.view.text.includes(note));
 const chosen=[];
 for(const h of v.history){
  if(site)assert.equal(site.traverse(s,chosen).current.fork.id,h.f.id);
  chosen.push({deltas:{},sets:[],...h.o});
  seen.add(h.o.id);count++;
 }
 if(site){
  const story={...s,endings:s.endings.map(e=>({requires:[],...e}))};
  assert(site.traverse(story,chosen).finished);
  assert.equal(site.chooseEnding(story,chosen).id,v.end.id);
  assert.deepEqual(site.journeyState(chosen),v.totals);
  assert.deepEqual(site.earnedFragments(story,chosen),v.history.flatMap(h=>h.fragment?[h.fragment]:[]));
 }
 ends.add(v.end.id);
 const before=ui.view.text;
 ui.click('改选上一次');
 const other=path.endsWith('A')?1:0;
 ui.buttons().filter(x=>x.className==='opt')[other].onclick();
 assert.equal(ui.state().path,path.slice(0,-1)+'AB'[other]);
 ui.click('返回改选前');assert.equal(ui.view.text,before);
 ui.click('回到封面');
}
for(const p of extras.presets){
 ui.click(p.name);assert.equal(ui.state().path,p.path);ui.click('回到封面');
}
console.log({cases:cases.length,steps:count,options:seen.size,endings:ends.size,presets:extras.presets.length,storySchema:!!trusted,journey:!!site,ui:'模拟 DOM'});
