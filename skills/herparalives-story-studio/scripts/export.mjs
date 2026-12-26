import {readFileSync} from 'node:fs';
import {engine} from './runtime.mjs';
export function buildHTML(s,extras){
 const data=JSON.stringify({story:s,...extras}).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
 return readFileSync(new URL('./reader.html',import.meta.url),'utf8')
  .replace('/*ENGINE*/',()=>engine.toString()).replace('/*DATA*/',()=>data);
}
// Recover only the standard story from our own single-line data envelope.
// Never evaluate the HTML, the engine, or any JavaScript from a reader.
export function fromPreview(html){
 const prefix='const {story:s,meta,presets}=';
 const lines=html.split(/\r?\n/u).filter(line=>line.startsWith(prefix));
 if(lines.length!==1||!lines[0].endsWith(';'))throw Error('未找到唯一的试玩数据，请从源稿导出');
 const data=JSON.parse(lines[0].slice(prefix.length,-1));
 if(!data?.story)throw Error('缺少标准故事数据');
 return data.story;
}
