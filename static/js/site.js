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
  if (matchMedia('(max-width: 760px)').matches) document.querySelectorAll('.tree > li > details').forEach(el => { el.open = !!el.querySelector('[aria-current="page"]'); });
})();
