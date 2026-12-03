(() => {
  const theme = document.querySelector('#theme');
  const prefers = matchMedia('(prefers-color-scheme: dark)');
  let saved = null;
  try { saved = localStorage.getItem('blog-theme'); } catch {}
  if (saved !== 'dark' && saved !== 'light') saved = null;
  function apply(dark) {
    document.body.dataset.theme = dark ? 'dark' : 'light';
    theme.textContent = dark ? '라이트 모드' : '다크 모드';
    theme.setAttribute('aria-label', dark ? '밝은 테마로 전환' : '어두운 테마로 전환');
  }
  if (theme) {
    apply(saved ? saved === 'dark' : prefers.matches); theme.hidden = false;
    theme.addEventListener('click', () => { saved = document.body.dataset.theme === 'dark' ? 'light' : 'dark'; apply(saved === 'dark'); try { localStorage.setItem('blog-theme', saved); } catch {} });
    prefers.addEventListener('change', e => { if (!saved) apply(e.matches); });
  }
  document.querySelectorAll('.article table').forEach(table => {const wrap = document.createElement('div');wrap.className='table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','표');table.before(wrap);wrap.append(table);});
  const q = document.querySelector('#q');
  if (!q) return;
  const status = document.querySelector('#result-count'), results = document.querySelector('#results');
  const norm = s => String(s || '').normalize('NFKC').toLowerCase();
  fetch(q.dataset.index).then(r => { if (!r.ok) throw Error('index unavailable'); return r.json(); }).then(items => {
    if (!Array.isArray(items)) throw Error('invalid index');
    function render() {
      const terms = norm(q.value).trim().split(/\s+/).filter(Boolean);
      const found = items.filter(p => terms.every(t => norm([p.title,p.description,p.content,...(Array.isArray(p.tags) ? p.tags : []),...(Array.isArray(p.categories) ? p.categories : [])].join(' ')).includes(t)));
      results.replaceChildren(); status.textContent = `${found.length}개 글`;
      if (!found.length) {const p=document.createElement('p');p.className='empty';p.textContent=terms.length?'검색 결과가 없습니다.':'아직 발행한 글이 없습니다.';results.append(p);}
      found.forEach(p => {const url=new URL(p.url,location.href);if(url.origin!==location.origin || !/^https?:$/.test(url.protocol))return;const row=document.createElement('article');row.className='post';const h=document.createElement('h2');const a=document.createElement('a');a.href=url.href;a.textContent=p.title;h.append(a);const desc=document.createElement('p');desc.textContent=p.description;row.append(h,desc);results.append(row);});
    }
    q.disabled=false;q.addEventListener('input',render);render();
  }).catch(() => {status.textContent='검색을 불러오지 못했습니다. 글 목록에서 확인해 주세요.';});
})();
