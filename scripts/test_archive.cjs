const test=require('node:test');
const assert=require('node:assert/strict');
const {filterPosts,scopePosts,safeURL}=require('../static/js/archive.js');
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
