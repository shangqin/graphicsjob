'use strict';
const $ = id => document.getElementById(id);
const controls = ['query','city','category','tier','companyId','direction','seniority','status','sourceType','salary'];
const unknown = '未披露';
let companies = [], jobs = [], companyMap = new Map(), view = 'jobs', ready = false;
const values = v => Array.isArray(v) ? v : v == null || v === '' ? [] : [v];
const cities = v => values(v).flatMap(x => String(x).split(/[、,，/／;；]/).map(s=>s.trim()).filter(Boolean));
const str = v => values(v).map(x => typeof x === 'string' ? x : JSON.stringify(x)).join('、') || unknown;
const isKnown = value => Boolean(value && (!/未披露|未知|待核实|未公开|不详|暂缺/.test(str(value)) || /\d/.test(str(value))));
function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content != null) node.textContent = str(content);
  return node;
}
function link(url, label){
  try{
    const u = new URL(url);
    if (!['https:','http:'].includes(u.protocol)) return null;
    const a = el('a','',label || '查看来源');
    a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  } catch { return null; }
}
function appendLinks(parent, sources) {
  sources.forEach(({url,label}) => {const a = link(url,label); if (a) parent.append(a);});
}
function badge(txt, cls='') {return el('span','badge '+cls,txt);}
function stateBadge(status){
  status = status || '待核实';
  return badge(status, status === '在招' ? 'good' : status === '已下架' ? 'closed' : 'warn');
}
function pairs(entries) {
  const dl=el('dl');
  for (const [key,value] of entries) dl.append(el('dt','',key),el('dd','',value || unknown));
  return dl;
}
function companyName(id){return companyMap.get(id)?.name || id;}
function updateOptions(id, collection){
  const s=$(id), old=s.value, all=Array.from(new Set(collection.flatMap(values).filter(Boolean))).sort((a,b)=>String(a).localeCompare(String(b),'zh-CN'));
  s.replaceChildren(new Option('不限',''), ...all.map(v=>new Option(v,v)));
  if(all.includes(old))s.value=old;
}
function options(){
  const list=$('companyId');
  list.replaceChildren(new Option('不限',''), ...[...companies].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')).map(c=>new Option(c.name,c.id)));
  updateOptions('category',companies.map(c=>c.category));
  updateOptions('tier',companies.map(c=>c.tier));
  updateOptions('direction',jobs.map(j=>j.direction));
  updateOptions('seniority',jobs.map(j=>j.seniority));
  updateOptions('sourceType',jobs.map(j=>j.sourceType));
}
function stats(){
  const active=jobs.filter(j=>j.status==='在招');
  $('companyCount').textContent=companies.length;
  $('activeCount').textContent=active.length;
  $('shCount').textContent=active.filter(j=>cities(j.city).includes('上海')).length;
  $('njCount').textContent=active.filter(j=>cities(j.city).includes('南京')).length;
  const dates=[...companies,...jobs].map(x=>x.checkedAt).filter(Boolean).sort();
  $('updated').textContent=dates.length?'最新核验：'+dates.at(-1)+' · 每条数据均有核验状态':'首批数据尚待录入';
}
function matchContains(obj,key,value){return !value || values(obj?.[key]).includes(value);}
function normalized(x) {return String(x??'').toLowerCase().trim();}
function searchText(item,co){return normalized(JSON.stringify([item,co]));}
function filtered(){
  const f=Object.fromEntries(controls.map(k=>[k,$(k).value]));
  const terms=normalized(f.query).split(/\s+/).filter(Boolean);
  const base = view === 'jobs' ? jobs : companies;
  return base.filter(item => {
    const c=view==='jobs' ? companyMap.get(item.companyId) : item;
    if((f.city && !cities(item.city).includes(f.city)) || !matchContains(c,'category',f.category) || !matchContains(c,'tier',f.tier))return false;
    if(view==='jobs'){
      if(f.companyId && item.companyId!==f.companyId)return false;
      for(const k of ['direction','seniority','status','sourceType']) if(!matchContains(item,k,f[k])) return false;
      if(f.salary && ((f.salary==='known') !== isKnown(item.salary)))return false;
    }
    const hay=searchText(item,c);
    return terms.every(t=>hay.includes(t));
  });
}
function priority(j) {
  const direction=normalized(str(j.direction)+' '+j.title);
  const p=/gpu.*驱动|gpu.*driver|图形驱动|底层|vulkan|graphics driver|gpu.*性能|gpu.*optimization|虚拟化/.test(direction)?0:/渲染引擎|图形渲染|rendering|renderer|graphics|引擎|shader/.test(direction)?1:2;
  return (j.status==='在招'?0:j.status==='待核实'?10:20)+p;
}
function jdSection(j){
  const block=el('details','jd-details'), summary=el('summary','', '展开岗位 JD（职责、要求、加分项）');
  block.append(summary);
  const jd=j.jd;
  if(!jd){block.append(el('p','footnote','具体JD尚待整理，请查看下方原始招聘链接。'));return block;}
  block.append(el('p','footnote',jd.completeness || '根据公开JD整理，完整原文见链接。'));
  for(const [title,list] of [['岗位职责',jd.responsibilities],['任职要求',jd.qualifications],['加分项 / 优先条件',jd.preferred]]){
    block.append(el('h4','',title));
    const ul=el('ul','');
    for(const entry of values(list).length?values(list):['未披露或尚待核实']) ul.append(el('li','',entry));
    block.append(ul);
  }
  const links=el('div','jd-links');
  appendLinks(links,[{url:jd.sourceUrl || j.sourceUrl,label:jd.linkLabel || '查看原始JD ↗'},{url:jd.officialUrl,label:jd.officialLabel||'官方岗位入口 ↗'}]);
  block.append(links);
  return block;
}
function makeJob(j) {
  const c=companyMap.get(j.companyId), item=el('article','card');
  const head=el('div','toprow'), name=el('div');
  name.append(el('h2','',j.title),el('h3','',companyName(j.companyId)));
  head.append(name,stateBadge(j.status));item.append(head);
  const tags=el('div','badges');
  [...cities(j.city),...values(j.direction),...values(j.seniority),...values(j.sourceType)].filter(Boolean).forEach(t=>tags.append(badge(t)));
  item.append(tags,el('div','salary',j.salary ? str(j.salary)+(j.salaryType?' · '+str(j.salaryType):'') : unknown));
  item.append(pairs([['工作地点',j.workplace?.location || cities(j.city).join('、')+'；办公门牌待核实'],['岗位要求',j.requirements],['岗位福利',j.benefits],['公司梯队',c?.tier],['公司待遇参考',c?.salary],['加班强度',c?.overtime],['公司福利参考',c?.benefits],['社招难度',c?.difficulty]]));
  if(j.workplace){
    const loc=el('p','footnote','地点核验：'+(j.workplace.precision||'待核实'));
    const src=link(j.workplace.sourceUrl,' 查看地址证据 ↗');if(src)loc.append(src);
    item.append(loc);
  }
  item.append(jdSection(j));
  if(j.notes)item.append(el('p','footnote',j.notes));
  item.append(el('p','footnote','核验日期：'+(j.checkedAt||'待核实')+' · 发布日期：'+(j.postedAt||'未披露')+(j.firstSeenAt?' · 首次收录：'+j.firstSeenAt:'')+(j.closedAt?' · 下架日期：'+j.closedAt:'')));
  const links=el('div','links');
  appendLinks(links,[{url:j.sourceUrl,label:j.sourceLabel||'原招聘页面 ↗'},{url:c?.careerUrl,label:'公司招聘入口 ↗'},...values(j.evidence)]);
  const button=el('button','action','查看公司');button.type='button';button.addEventListener('click',()=>navigate('companies',{query:companyName(j.companyId)},true));
  links.append(button);item.append(links);
  return item;
}
function makeCompany(c){
  const item=el('article','card');
  const head=el('div','toprow'),title=el('div');title.append(el('h2','',c.name));
  if(c.englishName)title.append(el('h3','',c.englishName));head.append(title,badge(c.tier||'未评级'));
  item.append(head);
  const tags=el('div','badges');
  [...cities(c.city),...values(c.category)].forEach(t=>tags.append(badge(t)));
  const active=jobs.filter(j=>j.companyId===c.id&&j.status==='在招').length;
  tags.append(badge(active+' 个核实在招',active?'good':''));
  item.append(tags,pairs([['梯队依据',c.tierReason],['薪酬参考',c.salary],['加班强度',c.overtime],['公司福利',c.benefits],['社招难度',c.difficulty],['检索进展',c.status||'待核实']]));
  if(c.notes)item.append(el('p','footnote',c.notes));
  item.append(el('p','footnote','核验日期：'+(c.checkedAt||'待核实')));
  const links=el('div','links');appendLinks(links,[{label:'公司官网 ↗',url:c.website},{label:'招聘入口 ↗',url:c.careerUrl},...values(c.evidence)]);
  const button=el('button','action','查该公司岗位');button.type='button';button.addEventListener('click',()=>navigate('jobs',{companyId:c.id},true));
  links.append(button);item.append(links);
  return item;
}
function render(){
  $('results').replaceChildren();
  if(!ready || view==='method')return;
  const shown=filtered();
  if(view==='jobs')shown.sort((a,b)=>priority(a)-priority(b)||String(b.checkedAt||'').localeCompare(String(a.checkedAt||''))||a.title.localeCompare(b.title,'zh-CN'));
  else shown.sort((a,b)=>String(a.tier||'').localeCompare(String(b.tier||''),'zh-CN') || a.name.localeCompare(b.name,'zh-CN'));
  $('loadStatus').textContent='显示 '+shown.length+' / '+(view==='jobs'?jobs.length:companies.length)+(view==='jobs'?' 个岗位':' 家公司');
  if(!shown.length){$('results').append(el('div','empty', (view==='jobs'?jobs:companies).length?'没有符合筛选条件的记录，请调整筛选条件。':view==='jobs'?'首批岗位待核实录入。请查看公司名录及招聘入口。':'公司名录待核实录入。'));return;}
  const fragment=document.createDocumentFragment();
  shown.forEach(v=>fragment.append(view==='jobs'?makeJob(v):makeCompany(v)));
  $('results').append(fragment);
}
// A history entry represents a view with its own search/filter and scroll state.
// Leaving a view via a card or tab first saves that exact state, then pushes
// a new entry. Browser Back and the in-page Back button share popstate.
const historyKey='graphicsjob-v1';
let screenDepth=0, scrollTimer=null;
const validView=v=>['jobs','companies','method'].includes(v)?v:'jobs';
const readFilters=()=>Object.fromEntries(controls.map(k=>[k,$(k).value]));
const applyFilters=f=>controls.forEach(k=>$(k).value=typeof f?.[k]==='string'?f[k]:'');
const stateFor=(v,f,depth,scroll)=>({key:historyKey,view:v,filters:f,depth,scroll});
const pageState=state=>state?.key===historyKey && ['jobs','companies','method'].includes(state.view);
const currentScroll=()=>Math.max(0,window.scrollY||0);
function clearScrollTimer(){if(scrollTimer!==null){clearTimeout(scrollTimer);scrollTimer=null;}}
function saveCurrent(){
  if(!ready)return;
  history.replaceState(stateFor(view,readFilters(),screenDepth,currentScroll()),'','#'+view);
}
function drawView(to){
  view=validView(to);
  document.querySelectorAll('.tabs [data-view]').forEach(b=>{if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  $('backBtn').hidden=screenDepth===0;
  $('filters').hidden=view==='method';$('results').hidden=view==='method';$('loadStatus').hidden=view==='method';$('method').hidden=view!=='method';
  document.querySelectorAll('[data-job]').forEach(x=>x.hidden=view!=='jobs');
  render();
}
function restoreScreen(state){
  clearScrollTimer();
  if(!pageState(state)){
    state=stateFor(validView(location.hash.slice(1)),{},0,0);
    history.replaceState(state,'','#'+state.view);
  }
  screenDepth=Math.max(0,Number(state.depth)||0);
  applyFilters(state.filters);
  drawView(state.view);
  window.scrollTo(0,Math.max(0,Number(state.scroll)||0));
}
function navigate(to,filters=null,focusContent=false){
  if(!ready)return;
  to=validView(to);
  if(to===view && filters===null)return;
  clearScrollTimer();
  // Save before applying the destination's filters (do not lose the list state).
  saveCurrent();
  const nextFilters=filters===null?readFilters():filters;
  screenDepth++;
  const next=stateFor(to,nextFilters,screenDepth,0);
  history.pushState(next,'','#'+to);
  applyFilters(nextFilters);
  drawView(to);
  if(focusContent)$(to==='method'?'method':'filters').scrollIntoView({block:'start'});
  else window.scrollTo(0,0);
  saveCurrent();
}
function resetFilters(){applyFilters({});render();saveCurrent();}
controls.forEach(k=>$(k).addEventListener(k==='query'?'input':'change',()=>{render();saveCurrent();}));
$('reset').addEventListener('click',resetFilters);
$('backBtn').addEventListener('click',()=>{if(screenDepth>0){clearScrollTimer();saveCurrent();history.back();}});
document.querySelectorAll('.tabs [data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('popstate',e=>{if(ready)restoreScreen(e.state);});
// Debounce scroll persistence to avoid browser history-write rate limits.
window.addEventListener('scroll',()=>{
  clearScrollTimer();
  scrollTimer=setTimeout(()=>{scrollTimer=null;saveCurrent();},160);
},{passive:true});
(async()=>{
 try {
   const res=await Promise.all(['data/companies.json','data/jobs.json'].map(url=>fetch(url,{cache:'no-cache'})));
   if(res.some(r=>!r.ok))throw new Error('fetch');
   [companies,jobs]=await Promise.all(res.map(r=>r.json()));
   if(!Array.isArray(companies)||!Array.isArray(jobs))throw new Error('invalid data');
   companyMap=new Map(companies.map(x=>[x.id,x]));
   options();stats();ready=true;restoreScreen(history.state);
 }catch(e){console.error('Data load failed',e);$('loadStatus').textContent='数据加载失败。请联网刷新后重试。';$('results').replaceChildren(el('div','empty','数据暂时无法读取，不能据此判断是否没有招聘岗位。'));}
})();
