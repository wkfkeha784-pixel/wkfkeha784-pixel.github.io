const test=require('node:test');
const assert=require('node:assert/strict');
const {filterPosts,scopePosts,safeURL,validLearningRanks,pageFromPath,requestedSort,categoryLabel,typeLabel,filterTypeLabel}=require('../static/js/archive.js');
const base='https://example.invalid/archive-qa/';
const items=[
 {title:'Week 1',url:'posts/weekly/',record_type:'weekly',study_date:'2026-05-12',categories:['Learning'],series:['KT Cloud 부트캠프'],weeks:['KT Cloud 부트캠프 1주차'],tags:['Network'],term_links:{categories:[{url:'/archive-qa/categories/learning/',label:'Learning'}]}},
 {title:'GRE',url:'posts/15/',record_type:'daily',study_date:'2026-05-15',categories:['Learning'],series:['KT Cloud 부트캠프'],weeks:['KT Cloud 부트캠프 1주차'],tags:['Network','Linux'],content:'NAT/PAT and Linux',term_links:{categories:[{url:'/archive-qa/categories/learning/',label:'Learning'}]}},
 {title:'Cloud',url:'posts/12/',record_type:'daily',study_date:'2026-05-12',categories:['Learning'],series:['KT Cloud 부트캠프'],weeks:['KT Cloud 부트캠프 1주차'],tags:['Network'],content:'virtualization',term_links:{categories:[{url:'/archive-qa/categories/learning/',label:'Learning'}]}},
 {title:'Other',url:'posts/other/',categories:['Engineering'],tags:['Linux'],content:'unrelated',term_links:{categories:[{url:'/archive-qa/categories/engineering/',label:'Engineering'}]}}
];
const names=(state)=>filterPosts(items,state).map(p=>p.title);
test('full text, case normalization and AND matching',()=>{assert.deepEqual(names({q:'ＬＩＮＵＸ GRE'}),['GRE']);assert.deepEqual(names({q:'NAT/PAT'}),['GRE']);assert.deepEqual(names({q:'missing'}),[]);});
test('combines category, series, week, record type and technical tag',()=>assert.deepEqual(names({category:'Learning',series:'KT Cloud 부트캠프',week:'KT Cloud 부트캠프 1주차',type:'daily',tag:'Linux'}),['GRE']));
test('record dates separate from publication chronology; missing dates last',()=>{assert.deepEqual(names({sort:'study-asc'}),['Week 1','Cloud','GRE','Other']);assert.deepEqual(names({sort:'study-desc'}),['GRE','Week 1','Cloud','Other']);assert.deepEqual(names({sort:'oldest'}),['Other','Cloud','GRE','Week 1']);assert.equal(items[0].title,'Week 1');});
test('taxonomy scope and same origin URL checks',()=>{assert.equal(scopePosts(items,'categories','/archive-qa/categories/learning/',base).length,3);assert.equal(scopePosts(items,'categories','/archive-qa/categories/engineering/',base).length,1);assert.equal(scopePosts(items,'categories','https://evil.invalid/',base).length,0);assert.equal(safeURL('javascript:alert(1)',base),null);assert.equal(safeURL('https://evil.invalid/',base),null);assert.equal(safeURL('posts/12/',base).pathname,'/archive-qa/posts/12/');});

test('server learning ranks preserve scope order, filtering and rank zero',()=>{
  const scope='/series/bootcamp/', list=items.map((p,i)=>({...p,learning_ranks:{[scope]:[0,2,1,3][i]}}));
  assert(validLearningRanks(list,scope));
  assert.deepEqual(filterPosts(list,{sort:'learning',scope}).map(p=>p.title),['Week 1','Cloud','GRE','Other']);
  assert.deepEqual(filterPosts(list,{sort:'learning',scope,tag:'Network'}).map(p=>p.title),['Week 1','Cloud','GRE']);
  assert.deepEqual(filterPosts(list,{sort:'published',scope}).map(p=>p.title),items.map(p=>p.title));
  assert(!validLearningRanks([{learning_ranks:{[scope]:0}},{learning_ranks:{[scope]:0}}],scope));
  assert(!validLearningRanks([{}],scope));
  assert.throws(()=>filterPosts([{}],{sort:'learning',scope}),/invalid learning ranks/);
});
test('scope defaults and explicit URL sort, static pagination and invalid values',()=>{
  const options=['learning','published','oldest','study-asc','study-desc'];
  assert.equal(requestedSort(null,'learning',options),'learning');
  assert.equal(requestedSort('published','learning',options),'published');
  assert.equal(requestedSort('bogus','learning',options),'learning');
  assert.equal(requestedSort('learning','published',options.slice(1)),'published');
  assert.equal(pageFromPath('/archive-qa/series/a/page/3/','/archive-qa/series/a/'),3);
  assert.equal(pageFromPath('/archive-qa/series/a/','/archive-qa/series/a/'),1);
  assert.equal(pageFromPath('/archive-qa/series/b/page/3/','/archive-qa/series/a/'),1);
});

test('everyday display labels preserve raw category and article filter contracts',()=>{
 const life={title:'Water',categories:['Life & Culture'],record_type:'article',content:'water'};
 const tech={title:'Linux',categories:['Engineering'],record_type:'article',content:'linux'};
 const list=[life,tech];
 assert.equal(categoryLabel('Life & Culture'),'일상');
 assert.equal(categoryLabel('Engineering'),'Engineering');
 assert.equal(typeLabel(life),'일상 글');
 assert.equal(typeLabel(tech),'기술 글');
 assert.equal(filterTypeLabel('article'),'일반 글');
 assert.equal(typeLabel({...life,record_type:'daily'}),'상세 기록');
 assert.deepEqual(filterPosts(list,{category:'Life & Culture',type:'article'}),[life]);
 assert.deepEqual(filterPosts(list,{type:'article'}),list);
 assert.deepEqual(filterPosts(list,{q:'일상 글'}),[life]);
 assert.deepEqual(filterPosts(list,{q:'기술 글'}),[tech]);
 assert.deepEqual(filterPosts(list,{q:'Life & Culture'}),[life]);
});

const {buildTagRegistry,resolveTag,tagOptions}=require('../static/js/archive.js');
const tagRoot='/archive-qa/tags/';
const record=(title,tags,links)=>({title,tags,term_links:{tags:links},content:title,categories:['Learning'],series:['S'],weeks:['W']});
const term=(label,url=tagRoot+'kt-cloud/')=>({label,url});
const aliasItems=[record('upper',['KT Cloud','kt cloud'],[term('Kt Cloud')]),record('lower',['kt cloud'],[term('Kt Cloud')]),record('other',['Linux'],[term('Linux',tagRoot+'linux/')])];
test('verified aliases use an existing deterministic option and count each record once',()=>{
 const r=buildTagRegistry(aliasItems,base,tagRoot);
 assert.deepEqual(r.get('kt cloud'),{value:'KT Cloud',path:tagRoot+'kt-cloud/'});
 assert.deepEqual(tagOptions(aliasItems,r),['KT Cloud','Linux']);
 for(const tag of ['kt cloud','KT Cloud','kT cLOUD'])assert.deepEqual(filterPosts(aliasItems,{tag},r),aliasItems.slice(0,2));
 assert.deepEqual(filterPosts(aliasItems,{tag:'kt cloud',q:'upper',category:'Learning',series:'S',week:'W',type:'article'},r),[aliasItems[0]]);
 assert.equal(resolveTag('LINUX',r),'Linux');
 assert.equal(resolveTag(' KT Cloud',r),' KT Cloud');
 assert.equal(resolveTag('ＫＴ Cloud',r),'ＫＴ Cloud');
 assert.equal(resolveTag('KT-Cloud',r),'KT-Cloud');
 assert.deepEqual(filterPosts(aliasItems,{tag:'kt cloud'}),aliasItems.slice(0,2)); // legacy exact has both raw matches
 assert.deepEqual(buildTagRegistry([...aliasItems].reverse(),base,tagRoot).get('kt cloud'),r.get('kt cloud'));
});
test('scope uses global aliases with only one raw variant and excludes unavailable options',()=>{
 const r=buildTagRegistry(aliasItems,base,tagRoot);
 assert.deepEqual(tagOptions([aliasItems[1]],r),['KT Cloud']);
 assert.deepEqual(filterPosts([aliasItems[1]],{tag:'KT Cloud'},r),[aliasItems[1]]);
 assert.deepEqual(tagOptions([aliasItems[2]],r),['Linux']);
 assert.deepEqual(filterPosts([aliasItems[2]],{tag:'KT Cloud'},r),[]);
});
test('uncertain label/path/URL occurrences fail closed for the entire alias group',()=>{
 const good=record('upper',['KT Cloud'],[term('Kt Cloud')]);
 for(const links of [[],[term('other')],[term('KT cloud',tagRoot+'different/')],[term('KT cloud','https://evil.invalid/tags/kt-cloud/')],[term('KT cloud','/tags/kt-cloud/')],[term('KT cloud',tagRoot+'kt-cloud/?q=1')],[term('KT cloud',tagRoot+'kt-cloud/#a')],[term('KT cloud',tagRoot+'kt%2fcloud/')],[term('KT cloud','')],[term('KT cloud',' ')],[term('KT cloud'),term('KT cloud',tagRoot+'other/')],[term('KT cloud','https://a@example.invalid/archive-qa/tags/kt-cloud/')],[null]]){
  const bad=record('lower',['kt cloud'],links),list=[good,bad],r=buildTagRegistry(list,base,tagRoot);
  assert.equal(r.has('kt cloud'),false,JSON.stringify(links));
  assert.equal(tagOptions(list,r).length,2);
  assert.deepEqual(filterPosts(list,{tag:'KT Cloud'},r),[good]);
  assert.deepEqual(filterPosts(list,{tag:'kt cloud'},r),[bad]);
  assert.deepEqual(filterPosts(list,{tag:'Kt Cloud'},r),[]);
 }
 assert.equal(buildTagRegistry([good,record('lower',['kt cloud'],undefined)],base,tagRoot).size,0);
});
test('Hugo multi-segment taxonomy paths are recognized without slug synthesis',()=>{
 const list=[record('a',['CI/CD'],[term('CI/CD',tagRoot+'ci/cd/')]),record('b',['ci/cd'],[term('CI/CD',tagRoot+'ci/cd/')])];
 const r=buildTagRegistry(list,base,tagRoot);
 assert.deepEqual(r.get('ci/cd'),{value:'CI/CD',path:tagRoot+'ci/cd/'});
 assert.deepEqual(filterPosts(list,{tag:'Ci/Cd'},r),list);
});
