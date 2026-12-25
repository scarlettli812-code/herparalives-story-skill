import {readFileSync} from 'node:fs';
import {engine} from './runtime.mjs';
export function buildHTML(s,extras){
 const data=JSON.stringify({story:s,...extras}).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
 return readFileSync(new URL('./reader.html',import.meta.url),'utf8')
  .replace('/*ENGINE*/',()=>engine.toString()).replace('/*DATA*/',()=>data);
}
