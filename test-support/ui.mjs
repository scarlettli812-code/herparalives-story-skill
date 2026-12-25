import vm from 'node:vm';
import assert from 'node:assert/strict';

// Exercise the generated script of our own local fixtures. This has no layout engine.
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.style={};this.attrs={}}
 get text(){return [this.textContent,...this.children.map(c=>c.text)].join('\n')}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this.children=args}
 get tree(){return [this,...this.children.flatMap(c=>c.tree)]}
 setAttribute(k,v){this.attrs[k]=v}
 focus(){}
}
export function reader(html,storage=new Map()){
 const scripts=[...html.matchAll(/<script>([\s\S]+?)<\/script>/g)];
 assert.equal(scripts.length,1);
 const dom=Object.fromEntries(['view','tools','path','status'].map(k=>[k,new Element(k)]));
 const sandbox=vm.createContext({
  document:{getElementById:k=>dom[k],createElement:tag=>new Element(tag)},
  window:{scrollTo(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
 },{codeGeneration:{strings:false,wasm:false}});
 new vm.Script(scripts[0][1]).runInContext(sandbox,{timeout:3000});
 const buttons=()=>[...dom.view.tree,...dom.tools.tree].filter(x=>x.tag==='button');
 const click=str=>{
  const button=buttons().find(b=>b.text.includes(str));
  assert(button,'未找到按钮 '+str);
  button.onclick();
 };
 const go=code=>{
  const input=dom.view.tree.find(x=>x.tag==='input');
  input.value=code;click('接着读');
 };
 const state=()=>vm.runInContext('({path,mode})',sandbox);
 return {...dom,buttons,click,go,state};
}
export function replay(ui,code,r){
 const v=r.read(code);
 ui.click('认识');ui.click('走进这段人生');
 for(const h of v.history){
  assert.equal(ui.state().mode,'read');
  assert(ui.view.text.includes(h.f.prompt));
  assert.equal(ui.view.tree.filter(x=>x.className==='echo').length,h.echo.length);
  ui.buttons().filter(x=>x.className==='opt')['ABCD'.indexOf(h.key)].onclick();
  assert(ui.view.text.includes(h.o.reason.split('\n')[0]));
  if(h.recap){
   ui.click('本章回望');assert(ui.view.text.includes(h.recap));
   ui.click(h===v.history.at(-1)?'走向结局':'翻开下一章');
  }else ui.click('继续');
 }
 assert(ui.view.text.includes(v.end.title));
 ui.click('听听最后的回望');
 for(const t of v.end.analysis?.turningPoints??[])assert(ui.view.text.includes(t.note));
 assert.equal(ui.state().path,code);
}
