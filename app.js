'use strict';
const $ = id => document.getElementById(id);
const controls = ['query','city','category','tier','companyId','direction','seniority','status','sourceType','salary'];
const unknown = '未披露';
let companies = [], jobs = [], companyMap = new Map(), view = 'jobs', selectedJobId=null, selectedCompanyId=null, ready = false;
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
// Compact list cards, detailed content only when a job is opened.
const techPatterns=[
 ['GPU 虚拟化',/GPU.?虚拟化|vGPU|GPU virtualization/i],['VFIO',/VFIO/i],['IOMMU',/IOMMU/i],['Vulkan',/Vulkan/i],['DirectX 12',/DX\s?12|DirectX\s?12|D3D\s?12/i],['Metal',/\bMetal\b/i],['OpenGL ES',/OpenGL\s?ES/i],['OpenGL',/OpenGL(?!\s?ES)/i],
 ['UE',/Unreal|\bUE[45]?\b/i],['Unity',/Unity/i],['Niagara',/Niagara/i],['HLSL',/HLSL/i],['GLSL',/GLSL/i],['Shader',/Shader|着色器/i],['GPU 驱动',/GPU.{0,3}(驱动|Driver)|KMD|UMD/i],['GPU 性能优化',/GPU.{0,8}(性能|优化|调优|profil|performance)|GPU性能优化/i],['GPU Driven',/GPU.?Driven|GPU.?驱动渲染/i],['实时渲染',/实时渲染|real.time rendering/i],['神经渲染',/神经渲染|Neural Graphics|Neural Rendering/i],['3DGS',/3DGS/i],['NeRF',/NeRF/i],['CUDA',/CUDA/i],['OpenCL',/OpenCL/i],['HIP',/\bHIP\b/i],['LLVM',/LLVM/i],['MLIR',/MLIR/i],['PyTorch',/PyTorch/i],['Android',/Android/i],['Linux',/Linux/i],['SurfaceFlinger',/SurfaceFlinger/i],['C++',/C\+\+/i],['Python',/Python/i],['C#',/C#/i],['Lua',/\bLua\b/i],['PCG',/\bPCG\b|程序化内容生成/i],['3D重建',/三维重建|3D重建|3d asset/i]
];
function techTags(j){
  if(values(j.techTags).length)return values(j.techTags).slice(0,6);
  const core=[j.title,j.direction,j.requirements,...values(j.jd?.qualifications)].join(' ');
  const other=[...values(j.jd?.responsibilities),...values(j.jd?.preferred)].join(' ');
  const tags=techPatterns.filter(([,p])=>p.test(core)).map(([n])=>n);
  for(const [n,p] of techPatterns)if(tags.length<5&&!tags.includes(n)&&p.test(other))tags.push(n);
  return tags.length?tags.slice(0,6):values(j.direction);
}
function briefLocation(j){
  const city=cities(j.city).join('、'), raw=j.workplace?.location||'';
  if(cities(j.city).length!==1 || /历史|非现岗位/.test(raw))return city;
  const district=raw.match(/(?:上海市?|南京市?)([^；、，。\s]{1,6}区)/);
  return district?city+' · '+district[1]:city;
}
function briefJD(j){
  if(j.jdSummary)return j.jdSummary;
  const parts=values(j.jd?.responsibilities).filter(Boolean).slice(0,3);
  return parts.length?parts.join('；')+'。':(j.requirements||'职责摘要待核实，点击查看现有招聘线索。');
}
function numericSalary(j){return j.salary&&/\d/.test(str(j.salary));}
function disclosedExperience(j){return /\d/.test(str(j.seniority));}
function action(label,cls,handler){
 const b=el('button',cls,label);b.type='button';b.addEventListener('click',handler);return b;
}
function makeJob(j){
 const item=el('article','card job-compact');const head=el('div','toprow'),name=el('div');
 const h=el('h2');const title=action(j.title,'job-title',()=>navigateJob(j.id));h.append(title);
 name.append(h,el('h3','',companyName(j.companyId)));head.append(name,stateBadge(j.status));item.append(head);
 item.append(el('p','job-location',briefLocation(j)));
 const tags=el('div','badges technical-tags');techTags(j).forEach(t=>tags.append(badge(t)));item.append(tags);
 const meta=el('div','job-meta');
 if(disclosedExperience(j))meta.append(el('span','',j.seniority));
 if(numericSalary(j))meta.append(el('span','compact-salary',j.salary));
 if(meta.children.length)item.append(meta);
 item.append(el('p','job-summary',briefJD(j)));
 const links=el('div','job-actions');links.append(action('查看岗位详情','action detail-action',()=>navigateJob(j.id)),action('查看公司介绍','company-action',()=>navigateCompany(j.companyId)));
 item.append(links);return item;
}
function makeJD(j){
 const section=el('section','detail-jd'),jd=j.jd;
 section.append(el('h2','','岗位 JD'));
 if(!jd){section.append(el('p','footnote','具体JD尚待整理，请查看下方原始招聘链接。'));return section;}
 section.append(el('p','footnote',jd.completeness||'根据公开JD整理，完整原文见链接。'));
 for(const [title,list] of [['岗位职责',jd.responsibilities],['任职要求',jd.qualifications],['加分项 / 优先条件',jd.preferred]]){
  section.append(el('h3','',title));
  const ul=el('ul','');for(const value of values(list).length?values(list):['未披露或待核实'])ul.append(el('li','',value));section.append(ul);
 }
 return section;
}
function makeJobDetail(j){
 const page=el('article','detail-card');const h=el('div','toprow detail-head');
 const n=el('div');n.append(el('h1','detail-title',j.title),el('p','detail-company',companyName(j.companyId)));h.append(n,stateBadge(j.status));page.append(h);
 const t=el('div','badges technical-tags');techTags(j).forEach(x=>t.append(badge(x)));page.append(t);
 const meta=[['工作地点',j.workplace?.location || cities(j.city).join('、')+'；办公门牌待核实'],['资历',j.seniority],['技术方向',j.direction]];
 if(numericSalary(j)||j.salary==='面议')meta.push(['薪资',j.salary+(j.salaryType&&!/未(披露|明确)/.test(j.salaryType)?' · '+j.salaryType:'')]);
 if(j.benefits && !/^(未披露|待核实|未知)$/.test(j.benefits))meta.push(['岗位福利',j.benefits]);
 page.append(pairs(meta));
 if(j.workplace){const p=el('p','footnote','地点核验：'+(j.workplace.precision||'待核实'));const a=link(j.workplace.sourceUrl,'查看地址证据 ↗');if(a)p.append(a);page.append(p);}
 page.append(makeJD(j));
 const links=el('div','detail-links');
 appendLinks(links,[{url:j.jd?.sourceUrl||j.sourceUrl,label:j.jd?.linkLabel||'原始招聘页面 ↗'},{url:j.jd?.officialUrl,label:j.jd?.officialLabel||'官方岗位入口 ↗'}]);
 if(!j.jd?.officialUrl&&j.jd?.sourceUrl!==j.sourceUrl)appendLinks(links,[{url:j.sourceUrl,label:'原招聘来源 ↗'}]);
 appendLinks(links,values(j.evidence));links.append(action('查看公司详情','action',()=>navigateCompany(j.companyId)));page.append(links);
 if(j.notes)page.append(el('p','footnote',j.notes));
 const dates=['核验：'+(j.checkedAt||'待核实'),'发布：'+(j.postedAt||'未披露')];if(j.firstSeenAt)dates.push('首次收录：'+j.firstSeenAt);if(j.closedAt)dates.push('结束：'+j.closedAt);page.append(el('p','footnote',dates.join(' · ')+' · 来源：'+j.sourceType));
 return page;
}
function renderDetail(){
 const root=$('jobDetail');root.replaceChildren();
 const job=jobs.find(x=>x.id===selectedJobId);
 if(job)root.append(makeJobDetail(job));else root.append(el('div','empty','职位链接已不存在或数据暂未加载，请返回岗位列表。'));
}
function companyJobs(c){return jobs.filter(j=>j.companyId===c.id).sort((a,b)=>priority(a)-priority(b)||a.title.localeCompare(b.title,'zh-CN'));}
function activeJobs(c){return companyJobs(c).filter(j=>j.status==='在招');}
function companyTags(c,jobCount){
  const tags=el('div','badges');
  [...cities(c.city),...values(c.category)].forEach(t=>tags.append(badge(t)));
  tags.append(badge(jobCount+' 个核实在招',jobCount?'good':''));
  return tags;
}
function makeCompany(c){
  const item=el('article','card company-compact'),head=el('div','toprow'),title=el('div'),h=el('h2');
  h.append(action(c.name,'company-title',()=>navigateCompany(c.id)));title.append(h);
  if(c.englishName)title.append(el('h3','',c.englishName));
  head.append(title,badge(c.tier||'未评级'));item.append(head,companyTags(c,activeJobs(c).length));
  item.append(el('p','company-summary',c.tierReason||c.profile?.basic||'公司简介待补充'));
  item.append(el('p','footnote',c.status||'检索进展待核实'));
  const actions=el('div','company-actions');
  actions.append(action('查看公司介绍','action detail-action',()=>navigateCompany(c.id)),action('查该公司岗位','company-action',()=>navigate('jobs',{companyId:c.id},true)));
  item.append(actions);return item;
}
const profileFields=[
  ['basic','公司基本情况','公开资料'],
  ['founders','创始人及创立背景','公开资料'],
  ['products','产品与服务','公开资料'],
  ['history','发展历程','公开资料'],
  ['business','商业模式与市场表现','公开资料'],
  ['competition','核心竞争力','分析判断'],
  ['outlook','未来发展方向','分析判断'],
  ['compensation','薪酬及福利参考','公开资料'],
  ['recommendation','是否值得加入','分析判断']
];
function writeProfileValue(parent,value){
 const list=values(value).filter(x=>typeof x==='string'&&x.trim());
 if(!list.length){parent.append(el('p','profile-missing','暂无可核验公开资料，待补充。'));return;}
 if(Array.isArray(value)){
   const ul=el('ul','profile-items');list.forEach(x=>ul.append(el('li','',x)));parent.append(ul);
 }else parent.append(el('p','profile-text',list[0]));
}
function makeProfileSection(key,title,kind,profile){
 const section=el('section','profile-section '+(kind==='分析判断'?'profile-analysis':'profile-fact')+(key==='history'?' profile-timeline':''));
 const h=el('div','profile-heading');h.append(el('h2','',title),badge(kind,kind==='分析判断'?'analysis-label':'fact-label'));
 section.append(h);writeProfileValue(section,profile?.[key]);return section;
}
function makeCompanyJobList(c){
 const section=el('section','profile-section profile-jobs');
 const rows=companyJobs(c);
 const active=rows.filter(j=>j.status==='在招').length;
 const uncertain=rows.filter(j=>j.status==='待核实').length;
 const closed=rows.filter(j=>j.status==='已下架').length;
 const h=el('div','profile-heading');h.append(el('h2','','该公司的岗位'),action('查看全部岗位','action',()=>navigate('jobs',{companyId:c.id},true)));
 section.append(h,el('p','footnote','共 '+rows.length+' 条记录 · 核实在招 '+active+' · 待核实 '+uncertain+' · 已下架 '+closed+'。没有记录不等于实际没有招聘。'));
 if(!rows.length){section.append(el('p','profile-missing','暂未核实相关岗位。请查看招聘入口或等待后续更新。'));return section;}
 const list=el('div','profile-job-list');
 rows.forEach(j=>{
   const row=el('div','profile-job-row'),title=el('div','profile-job-name');
   title.append(action(j.title,'job-title',()=>navigateJob(j.id)),el('p','footnote',briefLocation(j)+' · '+str(j.direction)+(numericSalary(j)?' · '+str(j.salary):'')));
   row.append(title,stateBadge(j.status),action('查看岗位详情','company-action',()=>navigateJob(j.id)));list.append(row);
 });
 section.append(list);return section;
}
function makeCompanySources(c,profile){
 const section=el('section','profile-section profile-sources');
 section.append(el('h2','','参考来源与核验说明'));
 const sourceEntries=[...values(profile?.sources),...values(c.evidence)].filter(x=>x&&typeof x.url==='string');
 const seen=new Set();
 const ul=el('ul','profile-source-list');
 for(const source of sourceEntries){
   const a=link(source.url,source.label||'公开资料 ↗');
   if(!a||seen.has(a.href))continue;
   seen.add(a.href);const row=el('li');row.append(a);
   if(source.date)row.append(el('span','footnote',' · '+str(source.date)));ul.append(row);
 }
 if(ul.children.length)section.append(ul);else section.append(el('p','profile-missing','暂无可核验的公开资料链接。'));
 if(profile?.evidenceNote)writeProfileValue(section,profile.evidenceNote);
 section.append(el('p','footnote','资料更新时间：'+(profile?.updatedAt||'尚待补充')+' · 招聘核验：'+(c.checkedAt||'待核实')+'。公开资料可能变化，请以原页面为准。'));
 return section;
}
function makeCompanyDetail(c){
 const page=el('article','company-profile'),profile=c.profile;
 const head=el('section','detail-card company-profile-head');
 const top=el('div','toprow detail-head'),name=el('div');
 name.append(el('div','eyebrow','COMPANY PROFILE / 公司介绍'),el('h1','detail-title',c.name));
 if(c.englishName)name.append(el('p','detail-company',c.englishName));
 top.append(name,badge(c.tier||'未评级'));head.append(top,companyTags(c,activeJobs(c).length));
 const links=el('div','detail-links');
 links.append(action('查看该公司全部岗位','action',()=>navigate('jobs',{companyId:c.id},true)));
 appendLinks(links,[{label:'公司官网 ↗',url:c.website},{label:'招聘入口 ↗',url:c.careerUrl}]);head.append(links);
 if(!profile)head.append(el('p','profile-missing','公司介绍仍在核验整理中。下方保留已收录的招聘数据和九个待完善字段。'));
 const info=el('div','profile-quickfacts');
 info.append(pairs([['梯队依据',c.tierReason],['招聘进展',c.status||'待核实'],['薪资参考',c.salary],['加班强度',c.overtime],['公司福利',c.benefits],['社招难度',c.difficulty]]));
 head.append(info);
 if(c.notes)head.append(el('p','footnote',c.notes));
 page.append(head);
 const profileGrid=el('div','profile-grid');
 profileFields.forEach(([key,title,kind])=>profileGrid.append(makeProfileSection(key,title,kind,profile)));
 page.append(profileGrid,makeCompanyJobList(c),makeCompanySources(c,profile));
 return page;
}
function renderCompanyDetail(){
 const root=$('companyDetail');root.replaceChildren();
 const c=companyMap.get(selectedCompanyId);
 if(c)root.append(makeCompanyDetail(c));
 else{
  const empty=el('div','empty','公司介绍链接已不存在或资料尚未加载。');
  empty.append(action('返回公司名录','action',()=>navigate('companies',{},true)));root.append(empty);
 }
}
function render(){
  $('results').replaceChildren();
  if(!ready || !['jobs','companies'].includes(view))return;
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
const validView=v=>['jobs','companies','method','job','company'].includes(v)?v:'jobs';
const readFilters=()=>Object.fromEntries(controls.map(k=>[k,$(k).value]));
const applyFilters=f=>controls.forEach(k=>$(k).value=typeof f?.[k]==='string'?f[k]:'');
const stateFor=(v,f,depth,scroll,jobId=null,companyId=null)=>({key:historyKey,view:v,filters:f,depth,scroll,jobId,companyId});
const pageState=state=>state?.key===historyKey && ['jobs','companies','method','job','company'].includes(state.view);
const currentScroll=()=>Math.max(0,window.scrollY||0);
const screenHash=(v,jobId,companyId)=>v==='job'?'#job/'+encodeURIComponent(jobId||''):v==='company'?'#company/'+encodeURIComponent(companyId||''):'#'+v;
function hashState(){
 const h=location.hash.slice(1);
 if(h.startsWith('job/')){let id=null;try{id=decodeURIComponent(h.slice(4))}catch{}return stateFor('job',{},0,0,id);}
 if(h.startsWith('company/')){let id=null;try{id=decodeURIComponent(h.slice(8))}catch{}return stateFor('company',{},0,0,null,id);}
 return stateFor(h==='job'?'jobs':h==='company'?'companies':validView(h),{},0,0);
}
function clearScrollTimer(){if(scrollTimer!==null){clearTimeout(scrollTimer);scrollTimer=null;}}
function saveCurrent(){
 if(!ready)return;
 history.replaceState(stateFor(view,readFilters(),screenDepth,currentScroll(),selectedJobId,selectedCompanyId),'',screenHash(view,selectedJobId,selectedCompanyId));
}
function drawView(to){
 view=validView(to);
 document.querySelectorAll('.tabs [data-view]').forEach(b=>{if(b.dataset.view===(view==='job'?'jobs':view==='company'?'companies':view))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('backBtn').hidden=screenDepth===0&&!['job','company'].includes(view);
 const listing=view==='jobs'||view==='companies';
 $('siteHero').hidden=view==='company';$('siteStats').hidden=view==='company';
 $('filters').hidden=!listing;$('results').hidden=!listing;$('loadStatus').hidden=!listing;$('method').hidden=view!=='method';$('jobDetail').hidden=view!=='job';$('companyDetail').hidden=view!=='company';
 document.querySelectorAll('[data-job]').forEach(x=>x.hidden=view!=='jobs');
 if(view==='job')renderDetail();else if(view==='company')renderCompanyDetail();else render();
}
function restoreScreen(state){
 clearScrollTimer();
 if(!pageState(state)){state=hashState();history.replaceState(state,'',screenHash(state.view,state.jobId,state.companyId));}
 screenDepth=Math.max(0,Number(state.depth)||0);
 selectedJobId=state.view==='job'?state.jobId:null;selectedCompanyId=state.view==='company'?state.companyId:null;
 applyFilters(state.filters);drawView(state.view);window.scrollTo(0,Math.max(0,Number(state.scroll)||0));
}
function navigate(to,filters=null,focusContent=false){
 if(!ready)return;to=validView(to);if(['job','company'].includes(to))return;
 if(to===view&&filters===null)return;
 clearScrollTimer();saveCurrent();
 const nextFilters=filters===null?readFilters():filters;screenDepth++;selectedJobId=null;selectedCompanyId=null;
 const next=stateFor(to,nextFilters,screenDepth,0);history.pushState(next,'',screenHash(to,null));
 applyFilters(nextFilters);drawView(to);
 if(focusContent)$(to==='method'?'method':'filters').scrollIntoView({block:'start'});else window.scrollTo(0,0);saveCurrent();
}
function navigateJob(id){
 if(!ready||!jobs.some(j=>j.id===id))return;
 clearScrollTimer();saveCurrent();screenDepth++;selectedJobId=id;selectedCompanyId=null;
 const next=stateFor('job',readFilters(),screenDepth,0,id);
 history.pushState(next,'',screenHash('job',id));drawView('job');$('jobDetail').scrollIntoView({block:'start'});saveCurrent();
}
function navigateCompany(id){
 if(!ready||!companyMap.has(id))return;
 clearScrollTimer();saveCurrent();screenDepth++;selectedJobId=null;selectedCompanyId=id;
 const next=stateFor('company',readFilters(),screenDepth,0,null,id);
 history.pushState(next,'',screenHash('company',null,id));drawView('company');$('companyDetail').scrollIntoView({block:'start'});saveCurrent();
}
function returnScreen(){
 if(screenDepth>0){clearScrollTimer();saveCurrent();history.back();}
 else if(['job','company'].includes(view)){const to=view==='job'?'jobs':'companies';selectedJobId=null;selectedCompanyId=null;applyFilters({});drawView(to);window.scrollTo(0,0);saveCurrent();}
}
function resetFilters(){applyFilters({});render();saveCurrent();}
controls.forEach(k=>$(k).addEventListener(k==='query'?'input':'change',()=>{render();saveCurrent();}));
$('reset').addEventListener('click',resetFilters);
$('backBtn').addEventListener('click',returnScreen);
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
