(() => {
  'use strict';
  const SIZE = 15;
  const TYPES = {index:'전체 목차',weekly:'주간 기록',daily:'상세 기록',article:'기술 글',project:'프로젝트'};
  const FIELDS = {category:'categories',series:'series',week:'weeks',tag:'tags'};
  const norm = s => String(s ?? '').normalize('NFKC').toLowerCase();
  const values = (p,k) => Array.isArray(p[k]) ? p[k].filter(v=>typeof v==='string') : [];
  const type = p => p.record_type || 'article';
  const categoryLabel = v => v==='Life & Culture'?'일상':v;
  const typeLabel = p => type(p)==='article'&&values(p,'categories').includes('Life & Culture')?'일상 글':TYPES[type(p)]||type(p);
  const filterTypeLabel = v => v==='article'?'일반 글':TYPES[v]||v;
  const day = p => /^\d{4}-\d{2}-\d{2}$/.test(p.study_date || '') ? p.study_date : '';
  const rank = p => ({index:0,weekly:1,daily:2})[type(p)] ?? 3;
  const learningRank = (p,scope) => p.learning_ranks?.[scope];
  function validLearningRanks(items, scope) {
    const ranks=items.map(p=>learningRank(p,scope));
    return ranks.every(n=>Number.isSafeInteger(n)&&n>=0)&&new Set(ranks).size===ranks.length;
  }
  function filterPosts(items, state, tagRegistry) {
    const words = norm(state.q).trim().split(/\s+/).filter(Boolean);
    const selectedTag = resolveTag(state.tag,tagRegistry);
    const filtered = items.filter(p => {
      for (const [field,key] of Object.entries(FIELDS)) if(field!=='tag' && state[field] && !values(p,key).includes(state[field])) return false;
      if(selectedTag && !values(p,'tags').some(v=>resolveTag(v,tagRegistry)===selectedTag))return false;
      if(state.type && type(p)!==state.type) return false;
      const haystack = norm([p.title,p.description,p.content,p.record_period,day(p),typeLabel(p),filterTypeLabel(type(p)),...values(p,'categories').map(categoryLabel),...Object.values(FIELDS).flatMap(k=>values(p,k))].join(' '));
      return words.every(w=>haystack.includes(w));
    });
    if(state.sort==='learning') {
      if(!validLearningRanks(filtered,state.scope))throw Error('invalid learning ranks');
      return filtered.sort((a,b)=>learningRank(a,state.scope)-learningRank(b,state.scope));
    }
    if(state.sort==='oldest') return filtered.reverse();
    if(state.sort==='study-asc'||state.sort==='study-desc') {
      const direction=state.sort==='study-asc'?1:-1;
      return filtered.sort((a,b)=>{
        const x=day(a),y=day(b);
        if(!x&&!y)return 0;
        if(!x)return 1;if(!y)return -1;
        return direction*x.localeCompare(y)||rank(a)-rank(b)||String(a.title).localeCompare(String(b.title),'ko');
      });
    }
    return filtered;
  }
  function safeURL(value,base) {
    try {const url=new URL(value,base); const origin=new URL(base);return url.origin===origin.origin && /^https?:$/.test(url.protocol) ? url : null;} catch {return null;}
  }
  function termLinks(p,k) {return Array.isArray(p.term_links?.[k]) ? p.term_links[k] : [];}
  // Case aliases share a filter only when every occurrence resolves to one Hugo tag path.
  function buildTagRegistry(items,base,tagRoot) {
    const groups=new Map();
    for(const p of items)for(const raw of values(p,'tags')){
      const key=raw.toLowerCase();
      if(!groups.has(key))groups.set(key,{aliases:new Set(),paths:new Set(),valid:true});
      const group=groups.get(key);
      group.aliases.add(raw);
      const matches=termLinks(p,'tags').filter(t=>typeof t?.label==='string'&&t.label.toLowerCase()===key);
      if(!matches.length)group.valid=false;
      for(const t of matches){
        const url=typeof t.url==='string'&&t.url.trim()&&t.url===t.url.trim()?safeURL(t.url,base):null;
        const slug=url&&tagRoot&&url.pathname.startsWith(tagRoot)?url.pathname.slice(tagRoot.length):'';
        if(!url||url.username||url.password||url.search||url.hash||!/^(?:[^/]+\/)+$/.test(slug)||/%(?:2f|5c)/i.test(slug))group.valid=false;
        else group.paths.add(url.pathname);
      }
    }
    const registry=new Map();
    for(const [key,g] of groups)if(g.valid&&g.paths.size===1){
      registry.set(key,{value:[...g.aliases].sort()[0],path:[...g.paths][0]});
    }
    return registry;
  }
  function resolveTag(value,registry) {
    return typeof value==='string'?registry?.get(value.toLowerCase())?.value??value:value;
  }
  function tagOptions(items,registry) {
    return [...new Set(items.flatMap(p=>values(p,'tags').map(v=>resolveTag(v,registry))))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
  }
  function scopePosts(items,key,path,base) {
    if(!key||!path)return items;
    const target=safeURL(path,base); if(!target)return [];
    return items.filter(p=>termLinks(p,key).some(t=>safeURL(t.url,base)?.pathname===target.pathname));
  }
  function pageFromPath(path,basePath) {
    if(path===basePath)return 1;
    if(!path.startsWith(basePath))return 1;
    const match=path.slice(basePath.length).match(/^page\/([1-9]\d*)\/$/);
    const n=match?Number(match[1]):1;
    return Number.isSafeInteger(n)?n:1;
  }
  function requestedSort(value,defaultSort,options) {return options.includes(value)?value:defaultSort;}
  if(typeof module!=='undefined' && module.exports) {module.exports={filterPosts,scopePosts,safeURL,validLearningRanks,pageFromPath,requestedSort,categoryLabel,typeLabel,filterTypeLabel,buildTagRegistry,resolveTag,tagOptions}; return;}
  const root=document.querySelector('#archive'); if(!root)return;
  const form=document.querySelector('#archive-form'), q=document.querySelector('#archive-query'), status=document.querySelector('#archive-count'), results=document.querySelector('#archive-results');
  const fallback=document.querySelector('#archive-fallback'), dynamic=document.querySelector('#archive-dynamic'), pager=document.querySelector('#archive-pager'), pageLabel=document.querySelector('#archive-page'), prev=document.querySelector('#archive-prev'), next=document.querySelector('#archive-next');
  const controls={category:document.querySelector('#filter-category'),series:document.querySelector('#filter-series'),week:document.querySelector('#filter-week'),type:document.querySelector('#filter-type'),tag:document.querySelector('#filter-tag'),sort:document.querySelector('#filter-sort')};
  const searchMode=root.dataset.searchMode==='true', keys=['q','category','series','week','type','tag','sort','p'];
  const defaultSort=root.dataset.defaultSort==='learning'?'learning':'published';
  const staticPage=Number.parseInt(fallback.querySelector('.pager span')?.textContent||'1',10)||1;
  const stripPager=value=>staticPage>1&&value?.endsWith(`page/${staticPage}/`)?value.slice(0,-`page/${staticPage}/`.length):value;
  const scope=stripPager(root.dataset.scopeUrl)||'';
  const baseURL=safeURL(stripPager(root.dataset.baseUrl),location.href);
  if(!baseURL)return;
  const state={q:'',category:'',series:'',week:'',type:'',tag:'',sort:defaultSort,scope,p:1};
  const hasFilters=()=>!!q.value.trim()||Object.keys(FIELDS).some(k=>controls[k].value)||!!controls.type.value;
  const addOption=(el,value,label)=>{const option=document.createElement('option');option.value=value;option.textContent=label;el.append(option);};
  function optionValues(items,key) {return [...new Set(items.flatMap(p=>values(p,key)))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));}
  const homeDetails=document.querySelector('#home-filter-details'), homeCount=document.querySelector('#home-filter-count');
  function syncHomeFilters(openActive=false){
    if(!homeDetails||!homeCount)return;
    const n=Object.entries(controls).filter(([k,el])=>k==='sort'?el.value!==defaultSort:!!el.value).length;
    homeCount.textContent=n?'적용 '+n+'개':'';
    homeCount.hidden=n===0;
    if(openActive&&n>0)homeDetails.open=true;
  }
  function readURL(){
    const params=new URLSearchParams(location.search);
    q.value=params.get('q')||'';
    for(const [k,el] of Object.entries(controls)){
      const value=k==='tag'?resolveTag(params.get(k),tagRegistry):params.get(k), allowed=[...el.options].map(o=>o.value);
      el.value=k==='sort'?requestedSort(value,defaultSort,allowed):(allowed.includes(value)?value:'');
    }
    const explicit=params.get('p');
    const n=explicit&&/^[1-9]\d*$/.test(explicit)?Number(explicit):null;
    state.p=Number.isSafeInteger(n)?n:(hasFilters()||controls.sort.value!==defaultSort||searchMode?1:pageFromPath(location.pathname,baseURL.pathname));
    syncHomeFilters(true);
  }
  function readControls(){state.q=q.value;for(const [k,el] of Object.entries(controls))state[k]=el.value;}
  function writeURL(){
    const url=new URL(location.href);
    url.pathname=baseURL.pathname;
    for(const k of keys)url.searchParams.delete(k);
    for(const k of keys)if(state[k] && !(k==='sort'&&state[k]===defaultSort) && !(k==='p'&&state[k]===1))url.searchParams.set(k,String(state[k]));
    try{history.replaceState(null,'',url);}catch{}
  }
  function appendLink(meta,term,prefix=''){const url=safeURL(term.url,location.href);if(!url)return;const a=document.createElement('a');a.href=url.href;a.textContent=prefix+term.label;meta.append(a);}
  function makeRow(p) {
    const url=safeURL(p.url,location.href);if(!url)return null;
    const row=document.createElement('article');row.className='post';
    const h=document.createElement('h2'), a=document.createElement('a');a.href=url.href;a.textContent=typeof p.display_title==='string'&&p.display_title.trim()?p.display_title:p.title;h.append(a);
    const desc=document.createElement('p');desc.textContent=p.description||'';
    const meta=document.createElement('div');meta.className='meta';
    for(const s of [p.record_period,p.record_type&&typeLabel(p)])if(s){const span=document.createElement('span');span.textContent=s;meta.append(span);}
    for(const term of termLinks(p,'categories'))appendLink(meta,term);
    const series=termLinks(p,'series'), weeks=termLinks(p,'weeks');
    for(const term of weeks.length?weeks:series){const label=weeks.length&&series.length?term.label.replace(series[0].label+' ',''):term.label;appendLink(meta,{...term,label});}
    const tags=document.createElement('div');tags.className='post-tags';
    for(const term of termLinks(p,'tags'))if(!series.length||term.label!=='KT Cloud Bootcamp')appendLink(tags,term,'#');
    if(tags.childElementCount)meta.append(tags);
    row.append(h,desc,meta);return row;
  }
  let tagRegistry;
  fetch(root.dataset.index).then(r=>{if(!r.ok)throw Error('index unavailable');return r.json();}).then(raw=>{
    if(!Array.isArray(raw)||raw.some(p=>!p||typeof p.title!=='string'||typeof p.content!=='string'||!p.term_links||!Array.isArray(p.series)||!Array.isArray(p.weeks)))throw Error('invalid index schema');
    const valid=raw.filter(p=>p&&typeof p.title==='string'&&safeURL(p.url,location.href));
    const indexURL=safeURL(root.dataset.index,location.href);
    tagRegistry=buildTagRegistry(valid,location.href,indexURL?new URL('tags/',indexURL).pathname:null);
    const items=scopePosts(valid,root.dataset.scopeKey,scope,location.href);
    if(defaultSort==='learning'&&!validLearningRanks(items,scope))throw Error('incomplete learning scope ranks');
    for(const [field,key] of Object.entries(FIELDS))for(const v of (field==='tag'?tagOptions(items,tagRegistry):optionValues(items,key))){const label=field==='category'?categoryLabel(v):field==='week'?v.replace(/^.*?(\d+주차)$/,'$1'):field==='series'&&v==='kt cloud Certified Associate'?(items.flatMap(p=>termLinks(p,key)).find(t=>norm(t.label)===norm(v))?.label||v):v;addOption(controls[field],v,label);}
    for(const v of [...new Set(items.map(type))].sort((a,b)=>rank({record_type:a})-rank({record_type:b})||a.localeCompare(b)))addOption(controls.type,v,filterTypeLabel(v));
    function render(update=false) {
      readControls();
      syncHomeFilters();
      const found=filterPosts(items,state,tagRegistry), total=Math.max(1,Math.ceil(found.length/SIZE));state.p=Math.min(state.p,total);
      const active=searchMode||hasFilters()||state.sort!==defaultSort||state.p!==staticPage;
      fallback.hidden=!!active;dynamic.hidden=!active;status.textContent=found.length+'개 글';results.replaceChildren();
      if(active){
        for(const p of found.slice((state.p-1)*SIZE,state.p*SIZE)){const row=makeRow(p);if(row)results.append(row);}
        if(!found.length){const empty=document.createElement('p');empty.className='empty';empty.textContent='조건에 맞는 글이 없습니다.';results.append(empty);}
        pager.hidden=total<=1;pageLabel.textContent=state.p+' / '+total;prev.disabled=state.p<=1;next.disabled=state.p>=total;
      }
      if(update)writeURL();
    }
    readURL();form.hidden=false;root.dataset.ready='true';render();
    form.addEventListener('submit',e=>{e.preventDefault();state.p=1;render(true);});
    q.addEventListener('input',()=>{state.p=1;render(true);});
    for(const el of Object.values(controls))el.addEventListener('change',()=>{state.p=1;render(true);});
    document.querySelector('#archive-reset').addEventListener('click',()=>{form.reset();controls.sort.value=defaultSort;state.p=1;render(true);q.focus();});
    prev.addEventListener('click',()=>{state.p--;render(true);});
    next.addEventListener('click',()=>{state.p++;render(true);});
    window.addEventListener('popstate',()=>{readURL();render();});
  }).catch(()=>{document.querySelector('#archive-error').hidden=false;fallback.hidden=false;dynamic.hidden=true;form.hidden=true;});
})();
