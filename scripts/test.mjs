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
const ids='query city category tier companyId direction seniority status sourceType salary results filterbox filters jobTab companyTab methodTab backBtn updated companyCount activeCount shCount njCount reset method loadStatus jobDetail companyDetail siteHero siteStats'.split(' ');
const dom=Object.fromEntries(ids.map(k=>[k,new Element()]));
const tabs=['jobs','companies','method'].map(v=>{const e=new Element('button');e.dataset.view=v;return e;});
const companies=[{id:'a',name:'测试甲',category:'硬件',city:['上海','南京'],tier:'T1',tierReason:'测试',checkedAt:'2026-12-29',evidence:[],profile:{basic:'虚构公司基本资料',founders:['测试创始人和背景'],products:'GPU样品',history:['2020 创立','2022 发布样品'],business:'测试商业模式',competition:'测试竞争力分析',outlook:'测试展望',compensation:'薪资未披露',recommendation:'测试求职判断',sources:[{label:'测试公开证据',url:'https://example.com/profile',date:'2026-12-29'}],updatedAt:'2026-12-29',evidenceNote:'仅测试数据'}},{id:'b',name:'测试乙',category:'游戏',city:['上海'],tier:'T2',tierReason:'测试',checkedAt:'2026-12-29',evidence:[]}];
const jobs=[
{id:'j1',companyId:'a',title:'GPU驱动开发',city:'上海、南京',direction:'GPU驱动',seniority:'资深',salary:'40-60K',jd:{responsibilities:['驱动研发'],qualifications:['C++'],preferred:['Vulkan'],completeness:'原文摘要',sourceUrl:'https://example.com/jd',linkLabel:'原文'},workplace:{location:'上海某区',precision:'职位明确',sourceUrl:'https://example.com/jd'},status:'在招',sourceType:'官方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'},
{id:'j2',companyId:'b',title:'渲染引擎',city:'上海',direction:'游戏引擎',seniority:'高级',salary:'未披露',status:'待核实',sourceType:'第三方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'},
{id:'j3',companyId:'a',title:'GPU性能优化',city:'南京',direction:'优化',seniority:'专家',salary:'未披露',status:'已下架',sourceType:'官方',sourceUrl:'https://example.com',checkedAt:'2026-12-29'}
];
const loc={hash:''};const events={};
const win={scrollY:0,addEventListener:(name,fn)=>events[name]=fn,scrollTo:(_x,y)=>{win.scrollY=y;}};
Element.prototype.scrollIntoView=function(){win.scrollY=350;};
const stack=[{state:null,hash:''}];let cursor=0;
const hist={scrollRestoration:'auto',get state(){return stack[cursor].state;},
  replaceState(state,_title,hash){loc.hash=hash;stack[cursor]={state:structuredClone(state),hash};},
  pushState(state,_title,hash){loc.hash=hash;stack.splice(cursor+1);stack.push({state:structuredClone(state),hash});cursor++;},
  back(){if(cursor>0){cursor--;loc.hash=stack[cursor].hash;events.popstate?.({state:stack[cursor].state});}},
  forward(){if(cursor+1<stack.length){cursor++;loc.hash=stack[cursor].hash;events.popstate?.({state:stack[cursor].state});}}
};
const context=vm.createContext({document:{getElementById:k=>dom[k],querySelectorAll:s=>s==='.tabs [data-view]'?tabs:[],createElement:k=>new Element(k),createDocumentFragment:()=>new Element('fragment')},location:loc,history:hist,window:win,console,URL,Option,setTimeout,clearTimeout,fetch:async u=>({ok:true,json:async()=>u.includes('companies')?companies:jobs})});
const result=vm.runInContext(readFileSync(new URL('../app.js',import.meta.url),'utf8'),context);await result;
const count=()=>dom.results.children.filter(x=>x.className?.split(' ').includes('card')).length;
assert.equal(dom.backBtn.hidden,true);assert.equal(hist.scrollRestoration,'manual');assert.equal(count(),3);assert.equal(dom.companyCount.textContent,'2');assert.equal(dom.activeCount.textContent,'1');assert.equal(dom.shCount.textContent,'1');assert.equal(dom.njCount.textContent,'1');
const findAll=(e,fn)=>[...(fn(e)?[e]:[]),...e.children.flatMap(k=>findAll(k,fn))];
// Compact cards retain title, summary and status but no verbose company rows or address detail.
assert.equal(findAll(dom.results,e=>e.tagName==='details').length,0);
assert(findAll(dom.results,e=>e.className==='job-summary'&&e.textContent.includes('驱动研发')).length===1);
assert.equal(findAll(dom.results,e=>e.tagName==='dd').length,0);
assert.equal(findAll(dom.results,e=>e.textContent==='未披露').length,0);
const b1=findAll(dom.results,e=>e.tagName==='button'&&e.textContent==='查看岗位详情')[0];
win.scrollY=280;b1.events.click();assert.equal(loc.hash,'#job/j1');assert.equal(dom.jobDetail.hidden,false);assert.equal(dom.filters.hidden,true);
assert(findAll(dom.jobDetail,e=>e.tagName==='li'&&e.textContent==='驱动研发').length===1);
assert(findAll(dom.jobDetail,e=>e.tagName==='dd'&&e.textContent==='上海某区').length===1);
assert(findAll(dom.jobDetail,e=>e.tagName==='a'&&e.href==='https://example.com/jd').length>=1);
win.scrollY=515;findAll(dom.jobDetail,e=>e.tagName==='button'&&e.textContent==='查看公司详情')[0].events.click();
assert.equal(loc.hash,'#company/a');assert.equal(dom.companyDetail.hidden,false);assert.equal(dom.jobDetail.hidden,true);
assert.equal(dom.siteHero.hidden,true);assert.equal(dom.siteStats.hidden,true);
assert.equal(findAll(dom.companyDetail,e=>e.tagName==='h1'&&e.textContent==='测试甲').length,1);
for(const v of ['公司基本情况','创始人及创立背景','产品与服务','发展历程','商业模式与市场表现','核心竞争力','未来发展方向','薪酬及福利参考','是否值得加入'])assert.equal(findAll(dom.companyDetail,e=>e.tagName==='h2'&&e.textContent===v).length,1);
assert.equal(findAll(dom.companyDetail,e=>e.textContent==='分析判断').length,3);
assert.equal(findAll(dom.companyDetail,e=>e.tagName==='li'&&e.textContent==='2022 发布样品').length,1);
assert.equal(findAll(dom.companyDetail,e=>e.tagName==='a'&&e.href==='https://example.com/profile').length,1);
assert.equal(findAll(dom.companyDetail,e=>e.className==='profile-job-row').length,2);
dom.backBtn.events.click();assert.equal(loc.hash,'#job/j1');assert.equal(dom.jobDetail.hidden,false);assert.equal(dom.siteHero.hidden,false);assert.equal(win.scrollY,515);
dom.backBtn.events.click();assert.equal(loc.hash,'#jobs');assert.equal(dom.jobDetail.hidden,true);assert.equal(win.scrollY,280);assert.equal(count(),3);
hist.forward();assert.equal(loc.hash,'#job/j1');assert.equal(dom.jobDetail.hidden,false);
hist.back();assert.equal(loc.hash,'#jobs');assert.equal(dom.jobDetail.hidden,true);
dom.city.value='南京';dom.city.events.change();assert.equal(count(),2);
dom.status.value='在招';dom.status.events.change();assert.equal(count(),1);
dom.salary.value='unknown';dom.salary.events.change();assert.equal(count(),0);
dom.reset.events.click();assert.equal(count(),3);
dom.query.value='第三方';dom.query.events.input();assert.equal(count(),1);
const makeButton=name=>findAll(dom.results.children[0],x=>x.tagName==='button'&&x.textContent===name)[0];
win.scrollY=580;
makeButton('查看公司介绍').events.click();assert.equal(dom.companyDetail.hidden,false);assert.equal(dom.backBtn.hidden,false);assert.equal(loc.hash,'#company/b');
assert.equal(findAll(dom.companyDetail,e=>e.className==='profile-missing'&&e.textContent==='暂无可核验公开资料，待补充。').length,9);
win.scrollY=420;
findAll(dom.companyDetail,e=>e.tagName==='button'&&e.textContent==='查看该公司全部岗位')[0].events.click();assert.equal(count(),1);assert.equal(dom.companyId.value,'b');assert.equal(loc.hash,'#jobs');
dom.backBtn.events.click();assert.equal(loc.hash,'#company/b');assert.equal(dom.companyDetail.hidden,false);assert.equal(win.scrollY,420);
hist.back();assert.equal(loc.hash,'#jobs');assert.equal(count(),1);assert.equal(dom.query.value,'第三方');assert.equal(win.scrollY,580);assert.equal(dom.backBtn.hidden,true);
hist.forward();assert.equal(loc.hash,'#company/b');assert.equal(dom.companyDetail.hidden,false);assert.equal(win.scrollY,420);
hist.forward();assert.equal(loc.hash,'#jobs');assert.equal(dom.companyId.value,'b');assert.equal(count(),1);
dom.reset.events.click();assert.equal(count(),3);
// Company directory -> Job list -> Back restores exact filters including scroll.
tabs[1].events.click();dom.query.value='测试';dom.query.events.input();dom.city.value='南京';dom.city.events.change();dom.category.value='硬件';dom.category.events.change();assert.equal(count(),1);
assert.equal(findAll(dom.results,e=>e.tagName==='dd').length,0,'compact company cards must not repeat the long profile');
win.scrollY=760;makeButton('查看公司介绍').events.click();assert.equal(loc.hash,'#company/a');assert.equal(dom.companyDetail.hidden,false);assert.equal(dom.jobDetail.hidden,true);
dom.backBtn.events.click();assert.equal(loc.hash,'#companies');assert.equal(dom.query.value,'测试');assert.equal(dom.city.value,'南京');assert.equal(dom.category.value,'硬件');assert.equal(win.scrollY,760);
makeButton('查该公司岗位').events.click();assert.equal(count(),2);assert.equal(dom.companyId.value,'a');
dom.backBtn.events.click();assert.equal(loc.hash,'#companies');assert.equal(count(),1);assert.equal(dom.query.value,'测试');assert.equal(dom.city.value,'南京');assert.equal(dom.category.value,'硬件');assert.equal(win.scrollY,760);
tabs[2].events.click();assert.equal(dom.method.hidden,false);assert.equal(dom.results.hidden,true);
hist.back();assert.equal(dom.method.hidden,true);assert.equal(dom.results.hidden,false);assert.equal(dom.city.value,'南京');
// A direct job URL must render after refresh and offer a safe in-page return.
hist.replaceState(null,'','#job/j1');events.popstate({state:null});
assert.equal(dom.jobDetail.hidden,false);assert.equal(dom.backBtn.hidden,false);
dom.backBtn.events.click();assert.equal(loc.hash,'#jobs');assert.equal(count(),3);
hist.replaceState(null,'','#company/a');events.popstate({state:null});
assert.equal(loc.hash,'#company/a');assert.equal(dom.companyDetail.hidden,false);assert.equal(dom.backBtn.hidden,false);
dom.backBtn.events.click();assert.equal(loc.hash,'#companies');assert.equal(dom.companyDetail.hidden,true);assert.equal(count(),2);
hist.replaceState(null,'','#company/nonexistent');events.popstate({state:null});
assert.equal(dom.companyDetail.hidden,false);assert.equal(findAll(dom.companyDetail,e=>e.className==='empty').length,1);dom.backBtn.events.click();assert.equal(loc.hash,'#companies');
console.log('Rendering/history/profile passed: company detail 9 sections, explicit unavailable, source links, editorial labels, company jobs, direct URLs, compact companies, compact cards, direct job link, full JD, correct return, counts, city/status/salary filters, reset, search, both card drill-down paths, explicit back, native back/forward, exact filters & scroll restoration, method tab.');
