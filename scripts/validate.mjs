import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const load=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url),'utf8'));
// Do not publish app identifiers or credentials copied from recruiting portal URLs.
// Link to the employer's public landing page instead.
const checkPublishedData=dir=>{
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const path=new URL(entry.name+(entry.isDirectory()?'/':''),dir);
  if(entry.isDirectory()){checkPublishedData(path);continue;}
  if(!entry.name.endsWith('.json'))continue;
  const body=readFileSync(path,'utf8');
  assert(!/\bwx[0-9a-f]{16}\b/i.test(body),entry.name+' contains a WeChat-style app identifier; use an official public landing page');
  assert(!/[?&](?:app[_-]?secret|client[_-]?secret|access[_-]?token|api[_-]?key|secret[_-]?key)=[^&"'\s]+/i.test(body),entry.name+' contains a credential-like URL parameter');
 }
};
checkPublishedData(new URL('../data/',import.meta.url));
const c=load('companies'),j=load('jobs');
const cv=v=>(Array.isArray(v)?v:[v]).flatMap(x=>String(x).split(/[、,，/／;；]/).map(s=>s.trim()).filter(Boolean));
const url=v=>{try{return ['https:','http:'].includes(new URL(v).protocol);}catch{return false;}};
assert(Array.isArray(c)&&Array.isArray(j));
assert.equal(new Set(c.map(x=>x.id)).size,c.length,'duplicate company id');
assert.equal(new Set(j.map(x=>x.id)).size,j.length,'duplicate job id');
for(const x of c){
 for(const k of ['id','name','category','city','tier','tierReason','checkedAt'])assert(x[k],x.id+' missing '+k);
 assert(cv(x.city).every(v=>['上海','南京'].includes(v)),x.id+' invalid city');
 assert(Array.isArray(x.evidence) && x.evidence.some(e=>url(e.url)),x.id+' missing evidence');
 assert(/^\d{4}-\d{2}-\d{2}/.test(x.checkedAt),x.id+' invalid checkedAt');
}
for(const x of j){
 for(const k of ['id','companyId','title','city','direction','seniority','salary','status','sourceType','sourceUrl','checkedAt'])assert(x[k],x.id+' missing '+k);
 assert(c.some(y=>y.id===x.companyId),x.id+' unknown company');
 assert(cv(x.city).every(v=>['上海','南京'].includes(v)),x.id+' invalid city');
 assert(['在招','待核实','已下架'].includes(x.status),x.id+' invalid status');
 assert(['官方','第三方'].includes(x.sourceType),x.id+' invalid sourceType');
 assert(url(x.sourceUrl),x.id+' invalid source URL');
 if(x.jd){for(const k of ['responsibilities','qualifications','preferred'])assert(Array.isArray(x.jd[k])&&x.jd[k].length>0&&x.jd[k].every(v=>typeof v==='string'&&v.trim()),x.id+' invalid JD: '+k);assert(url(x.jd.sourceUrl)&&x.jd.completeness&&x.jd.linkLabel,x.id+' missing JD citation');if(x.jd.officialUrl)assert(url(x.jd.officialUrl),x.id+' invalid official JD URL');}
 if(x.workplace){assert(x.workplace.location&&x.workplace.precision&&url(x.workplace.sourceUrl),x.id+' invalid workplace');}
 assert(/^\d{4}-\d{2}-\d{2}/.test(x.checkedAt),x.id+' invalid checkedAt');
}
console.log('Validated '+c.length+' companies and '+j.length+' jobs');
