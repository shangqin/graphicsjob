import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// Test rendering and filter logic with synthetic fixture data, not published data.
class Element {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.hidden=false;this.value='';this.dataset={};this.events={};this.attributes={};}
  set textContent(v){this.text=String(v??'');}get textContent(){return this.text??'';}
  append(...kids){for(const k of kids){if(k.tagName==='fragment')this.children.push(...k.children);else this.children.push(k);}}
  replaceChildren(...kids){this.children=[];this.append(...kids);}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];}
  scrollIntoView(){}
}
class Option extends Element{constructor(s,v){super('option');this.textContent=s;this.value=v;}}
const ids='query city category tier companyId direction seniority status sourceType salary results filterbox filters jobTab companyTab methodTab updated companyCount activeCount shCount njCount reset method loadStatus'.split(' ');
const dom=Object.fromEntries(ids.map(k=>[k,new Element()]));
const tabs=['jobs','companies','method'].map(v=>{const e=new Element('button');e.dataset.view=v;return e;});
const companies=[{id:'a',name:'测试甲',category:'硬件',city:['上海','南京'],tier:'T1',tierReason:'测试',checkedAt:'2026-12-29',evidence:[]},{id:'b',name:'测试乙',category:'游戏',city:['上海'],tier:'T2',tierReason:'测试',checkedAt:'2026-12-29',evidence:[]}];
const jobs=[
{id:'j1',companyId:'a',title:'GPU驱动开发',city:'上海、南京',direction:'GPU驱动',seniority:'资深',salary:'40-60K',status:'在招',sourceType:'官方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'},
{id:'j2',companyId:'b',title:'渲染引擎',city:'上海',direction:'游戏引擎',seniority:'高级',salary:'未披露',status:'待核实',sourceType:'第三方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'},
{id:'j3',companyId:'a',title:'GPU性能优化',city:'南京',direction:'优化',seniority:'专家',salary:'未披露',status:'已下架',sourceType:'官方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'}
];
const context=vm.createContext({document:{getElementById:k=>dom[k],querySelectorAll:s=>s==='.tabs button'?tabs:[],createElement:k=>new Element(k),createDocumentFragment:()=>new Element('fragment')},location:{hash:''},history:{replaceState:()=>{}},window:{addEventListener:()=>{}},console,URL,Option,fetch:async u=>({ok:true,json:async()=>u.includes('companies')?companies:jobs})});
const result=vm.runInContext(readFileSync(new URL('../app.js',import.meta.url),'utf8'),context);await result;
const count=()=>dom.results.children.filter(x=>x.className==='card').length;
assert.equal(count(),3);assert.equal(dom.companyCount.textContent,'2');assert.equal(dom.activeCount.textContent,'1');assert.equal(dom.shCount.textContent,'1');assert.equal(dom.njCount.textContent,'1');
dom.city.value='南京';dom.city.events.change();assert.equal(count(),2);
dom.status.value='在招';dom.status.events.change();assert.equal(count(),1);
dom.salary.value='unknown';dom.salary.events.change();assert.equal(count(),0);
dom.reset.events.click();assert.equal(count(),3);
dom.query.value='第三方';dom.query.events.input();assert.equal(count(),1);
const jobButton=dom.results.children[0].children.flatMap(x=>x.children).find(x=>x.tagName==='button'&&x.textContent==='查看公司');
jobButton.events.click();assert.equal(count(),1);
const coButton=dom.results.children[0].children.flatMap(x=>x.children).find(x=>x.tagName==='button'&&x.textContent==='查该公司岗位');
coButton.events.click();assert.equal(count(),1);assert.equal(dom.companyId.value,'b');
dom.reset.events.click();assert.equal(count(),3);
tabs[2].events.click();assert.equal(dom.method.hidden,false);assert.equal(dom.results.hidden,true);
console.log('Rendering/filters passed: counts, cities, status, salary, reset, search, company drill-down, method tab.');
