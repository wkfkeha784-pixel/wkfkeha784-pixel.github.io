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
  document.querySelectorAll('.article table').forEach(table => {if (table.parentElement?.classList.contains('table-wrap')) return;const wrap = document.createElement('div');wrap.className='table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','표');table.before(wrap);wrap.append(table);});
})();

/* KA-STYLE-03B-3: explicit callouts in post bodies only. */
(() => {
  'use strict';
  const types = new Map(Object.entries({NOTE:'참고',TIP:'팁',IMPORTANT:'핵심',WARNING:'주의',CAUTION:'위험',RESULT:'실습 결과',TROUBLESHOOT:'장애 대응'}));
  for (const quote of document.querySelectorAll('.article.post-article .post-body blockquote')) {
    if (quote.closest('[data-no-callout]') || quote.parentElement.closest('blockquote, .post-callout')) continue;
    const p = quote.firstElementChild;
    const first = p?.firstChild;
    if (!p || p.tagName !== 'P' || first?.nodeType !== Node.TEXT_NODE) continue;
    const match = /^\[!([A-Z]+)\][ \t]*(\r?\n|$)/.exec(first.data);
    if (!match || !types.has(match[1])) continue;
    const next = first.nextSibling;
    if (!match[2] && next && next.nodeName !== 'BR') continue;
    // A marker without content is not a callout.
    const remaining = first.data.slice(match[0].length) + [...p.childNodes].slice(1).map(n => n.textContent).join('');
    if (!remaining.trim() && !p.querySelector(':not(br)') && !p.nextElementSibling) continue;
    first.deleteData(0, match[0].length);
    if (!match[2] && next?.nodeName === 'BR') next.remove();
    if (!p.textContent.trim() && !p.querySelector('*')) p.remove();
    const box = document.createElement('div');
    for (const attr of quote.attributes) box.setAttribute(attr.name, attr.value);
    box.classList.add('post-callout');
    box.dataset.kind = match[1].toLowerCase();
    box.setAttribute('role', 'note');
    const label = document.createElement('p');
    label.className = 'callout-label';
    label.textContent = types.get(match[1]);
    box.setAttribute('aria-label', label.textContent);
    box.append(label, ...quote.childNodes);
    quote.replaceWith(box);
  }
})();

/* KA-STYLE-03B-2: append to site.js after 03A; code blocks only. */
(() => {
  'use strict';
  const languages = new Map(Object.entries({bash:'Bash',sh:'Shell',shell:'Shell',zsh:'Zsh',powershell:'PowerShell',ps1:'PowerShell',cmd:'Batch',dockerfile:'Dockerfile',yaml:'YAML',yml:'YAML',json:'JSON',python:'Python',py:'Python',javascript:'JavaScript',js:'JavaScript',typescript:'TypeScript',ts:'TypeScript',sql:'SQL',hcl:'HCL',terraform:'Terraform',ini:'INI',toml:'TOML',xml:'XML',html:'HTML',css:'CSS',go:'Go',rust:'Rust'}));
  const outputs = new Map(Object.entries({text:'텍스트',plaintext:'텍스트',txt:'텍스트',console:'콘솔 기록',terminal:'터미널 기록',shellsession:'셸 세션',output:'실행 결과',log:'로그',logs:'로그',diff:'Diff'}));
  const prompt = /^(?:\s*\$\s|\s*(?:\[[^\]\n]+@[^\]\n]+\]|[\w.-]+@[\w.-]+(?::[^\n]*?)?)[#$]\s|\s*PS [^\n]*>\s|\s*[A-Za-z]:\\[^\n]*>\s|\s*>>>\s)/m;
  for (const pre of document.querySelectorAll('.article.post-article .post-body pre')) {
    const code = pre.firstElementChild;
    if (!code || code.tagName !== 'CODE' || pre.children.length !== 1 || pre.closest('.code-wrap, [data-no-code-tools]')) continue;
    const highlight = pre.closest('.highlight');
    if (highlight && (highlight.querySelectorAll('pre').length !== 1 || highlight.querySelector('table'))) continue;
    const target = highlight || pre;
    const raw = code.getAttribute('data-lang') || [...code.classList].find(c => c.startsWith('language-'))?.slice(9) || '';
    const lang = raw.trim().toLowerCase();
    const label = lang === 'http' ? 'HTTP' : languages.get(lang) || outputs.get(lang) || (lang ? '코드 · ' + lang : '텍스트');
    const reviewed = [target, pre, code].some(el => el.classList.contains('copy-code'));
    const excluded = pre.closest('[data-no-copy], .no-copy') || code.matches('[data-no-copy], .no-copy') || code.querySelector('.ln, .lnt');
    const wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    const bar = document.createElement('div');
    bar.className = 'code-toolbar';
    const title = document.createElement('span');
    title.className = 'code-language';
    title.textContent = label;
    bar.append(title);
    target.before(wrap);
    wrap.append(bar, target);
    // Language alone cannot distinguish source code from captured output.
    if (!reviewed || !languages.has(lang) || excluded || !code.textContent.trim() || prompt.test(code.textContent)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = '복사';
    button.setAttribute('aria-label', label + ' 코드 복사');
    const status = document.createElement('p');
    status.className = 'code-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    bar.append(button);
    wrap.append(status);
    let busy = false;
    button.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      status.textContent = '';
      try {
        if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(code.textContent);
        status.textContent = '코드를 복사했습니다.';
      } catch {
        status.textContent = '자동 복사에 실패했습니다. 코드 영역에서 직접 선택해 복사하세요.';
      } finally { busy = false; }
    });
  }
})();

/* KA-STYLE-05B: preserve TOC navigation with collapsed reference groups. */
(() => {
  'use strict';
  for (const article of document.querySelectorAll('.article.post-article')) {
    const toc = article.querySelector(':scope > details.toc');
    const body = article.querySelector(':scope > .post-body');
    const summary = toc?.querySelector(':scope > summary');
    const fallback = body?.querySelector(':scope > .toc-return');
    if (!summary || !body || !fallback || toc.dataset.navigationReady) continue;
    if (!summary.id || document.getElementById(summary.id) !== summary) continue;
    const links = [...toc.querySelectorAll('nav a[href^="#"]')];
    const targets = new Map();
    for (const heading of body.querySelectorAll('h2[id], h3[id]')) {
      if (!heading.id || document.getElementById(heading.id) !== heading || targets.has(heading.id)) continue;
      targets.set(heading.id, { heading, link: null });
    }
    for (const link of links) {
      try {
        const entry = targets.get(decodeURIComponent(link.getAttribute('href').slice(1)));
        if (entry && !entry.link) entry.link = link;
      } catch { /* Leave malformed fragments unchanged. */ }
    }
    const sections = [...targets.values()].filter(entry => entry.link);
    if (!sections.length) continue;
    toc.dataset.navigationReady = 'true';
    // Keep one static bottom link; add at most two return links in long posts.
    const major = sections.filter(({ heading }) => heading.matches('h2') && heading.parentElement === body);
    const n = major.length;
    const positions = n >= 36 ? [Math.floor(n / 3), Math.floor(2 * n / 3)]
      : n >= 18 ? [Math.floor(n / 2)] : [];
    for (const index of new Set(positions)) {
      const heading = major[index].heading;
      if (heading.previousElementSibling?.matches('h2, h3, h4, .toc-return') ||
          heading.nextElementSibling?.matches('details.reference-fold')) continue;
      heading.before(fallback.cloneNode(true));
    }
    body.addEventListener('click', event => {
      const link = event.target.closest('.toc-return a');
      if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      toc.open = true;
      summary.focus({ preventScroll: true });
      // Native fragment navigation retains the URL/history and scroll behavior.
    });
    let current = null;
    let pending = false;
    function update() {
      pending = false;
      const header = document.querySelector('body > header');
      const visibleTop = document.documentElement.dataset.navSticky === 'true' && header
        ? Math.max(0, Math.min(window.innerHeight, header.getBoundingClientRect().bottom)) : 0;
      const line = visibleTop + Math.min(160, (window.innerHeight - visibleTop) * .25);
      let next = null;
      for (const entry of sections) {
        if (!entry.heading.closest('details.reference-fold:not([open])') && entry.heading.getClientRects().length && entry.heading.getBoundingClientRect().top <= line) next = entry.link;
      }
      const root = document.scrollingElement;
      if (root && root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 2) {
        const last = sections.filter(entry => !entry.heading.closest('details.reference-fold:not([open])') && entry.heading.getClientRects().length).at(-1);
        if (last && last.heading.getBoundingClientRect().top < window.innerHeight) next = last.link;
      }
      if (next === current) return;
      current?.removeAttribute('aria-current');
      next?.setAttribute('aria-current', 'location');
      current = next;
    }
    function schedule() {
      if (!pending) { pending = true; requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', schedule);
    window.addEventListener('jaradom:nav-geometry', schedule);
    window.addEventListener('load', schedule, { once: true });
    window.addEventListener('pageshow', schedule);
    toc.addEventListener('toggle', schedule);
    body.querySelector(':scope > details.reference-fold')?.addEventListener('toggle', schedule);
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(article);
    schedule();
  }
})();

/* KA-STYLE-03D-2: local post SVG viewer; replace 03D-1 JS, do not combine. */
(() => {
  'use strict';
  let viewer, stage, picture, original, title, status, sizeButtons, trigger, controller, baseWidth;
  const mobile = window.matchMedia('(max-width: 760px)');
  const imageTools = [];
  function placeTools(img, tools) {
    if (tools.contains(document.activeElement)) return;
    if (mobile.matches) {
      if (img.previousElementSibling !== tools) img.before(tools);
    } else if (img.nextElementSibling !== tools) img.after(tools);
  }
  function button(text) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    return el;
  }
  function zoom(percent) {
    if (!baseWidth) return;
    picture.style.width = (baseWidth * percent / 100) + 'px';
    for (const [value, el] of sizeButtons) el.setAttribute('aria-pressed', String(value === percent));
    stage.scrollTop = stage.scrollLeft = 0;
  }
  function widthOf(xml) {
    const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
    if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error('SVG');
    const raw = (root.getAttribute('width') || '').trim();
    const view = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const n = /^(?:\d+(?:\.\d*)?|\.\d+)(?:px)?$/.test(raw) ? parseFloat(raw) : view.length === 4 && view.every(Number.isFinite) && view[3] > 0 ? view[2] : NaN;
    if (!Number.isFinite(n) || n <= 0 || n > 10000) throw new Error('Width');
    return n;
  }
  function build() {
    viewer = document.createElement('dialog');
    viewer.className = 'svg-viewer';
    viewer.setAttribute('aria-label', 'SVG 확대 보기');
    const toolbar = document.createElement('div');
    toolbar.className = 'svg-viewer-toolbar';
    title = document.createElement('div');
    title.className = 'svg-viewer-title';
    const close = button('닫기');
    close.autofocus = true;
    close.addEventListener('click', () => viewer.close());
    sizeButtons = new Map([[100, button('원본 크기')], [150, button('150%')]]);
    for (const [value, el] of sizeButtons) el.addEventListener('click', () => zoom(value));
    original = document.createElement('a');
    original.textContent = '원본 열기';
    toolbar.append(title, ...sizeButtons.values(), original, close);
    status = document.createElement('p');
    status.className = 'svg-viewer-status';
    status.setAttribute('role', 'status');
    const help = document.createElement('p');
    help.className = 'svg-viewer-help';
    help.id = 'svg-viewer-help';
    help.textContent = 'Tab으로 그림 영역에 초점을 맞춘 뒤 방향키로 이동하세요. 터치 또는 휠로도 이동할 수 있습니다.';
    stage = document.createElement('div');
    stage.className = 'svg-viewer-stage';
    stage.tabIndex = 0;
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-label', '확대 그림: 방향키 또는 스크롤로 이동');
    stage.setAttribute('aria-describedby', help.id);
    picture = document.createElement('img');
    picture.addEventListener('error', () => {
      if (viewer.open && picture.hasAttribute('src')) status.textContent = '그림을 불러오지 못했습니다. 원본 열기를 이용하세요.';
    });
    stage.append(picture);
    viewer.append(toolbar, status, help, stage);
    document.body.append(viewer);
    viewer.addEventListener('close', () => {
      controller?.abort();
      controller = null;
      picture.removeAttribute('src');
      trigger?.focus({ preventScroll: true });
      trigger = null;
    });
  }
  async function show(img, url, open) {
    if (!viewer) build();
    if (viewer.open) return;
    trigger = open;
    title.textContent = img.alt.trim() || 'SVG 그림';
    picture.alt = img.alt;
    original.href = url.href;
    baseWidth = null;
    picture.style.width = 'auto';
    picture.style.maxWidth = '100%';
    for (const el of sizeButtons.values()) { el.disabled = true; el.setAttribute('aria-pressed', 'false'); }
    status.textContent = '원본 크기 확인 중…';
    stage.scrollTop = stage.scrollLeft = 0;
    try { viewer.showModal(); } catch { open.hidden = true; open.nextElementSibling?.focus(); return; }
    picture.src = url.href;
    const request = new AbortController();
    controller = request;
    try {
      const response = await fetch(url.href, { signal: request.signal, credentials: 'same-origin', redirect: 'error' });
      if (!response.ok) throw new Error('HTTP');
      const width = widthOf(await response.text());
      if (controller !== request || !viewer.open) return;
      baseWidth = width;
      picture.style.maxWidth = 'none';
      for (const el of sizeButtons.values()) el.disabled = false;
      zoom(mobile.matches ? 150 : 100);
      status.textContent = picture.complete && !picture.naturalWidth ? '그림을 불러오지 못했습니다. 원본 열기를 이용하세요.' : '';
    } catch {
      if (controller === request && viewer.open) status.textContent = '원본 크기를 확인하지 못했습니다. 원본 열기를 이용하세요.';
    }
  }
  for (const img of document.querySelectorAll('.article.post-article .post-body img')) {
    if (img.dataset.svgTools || img.closest('a, button, [data-no-svg-tools]')) continue;
    let url;
    try { url = new URL(img.getAttribute('src') || '', document.baseURI); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin || !/\.svg$/i.test(url.pathname)) continue;
    // A Hugo leaf bundle stores assets directly in the current article directory.
    // Keep existing /images/ support; do not enable arbitrary same-origin SVGs.
    const postPath = location.pathname;
    const bundleFile = url.pathname.startsWith(postPath) ? url.pathname.slice(postPath.length) : '';
    const inCurrentBundle = /\/posts\/[^/]+\/$/.test(postPath) &&
      /^[^/\\\\]+\.svg$/i.test(bundleFile) && !/%(?:2f|5c)/i.test(bundleFile);
    if (!url.pathname.startsWith('/images/') && !inCurrentBundle) continue;
    const tools = document.createElement('span');
    tools.className = 'svg-image-tools';
    const link = document.createElement('a');
    link.href = url.href;
    link.textContent = '원본 열기';
    const description = img.alt.trim();
    if (description) link.setAttribute('aria-label', description + ' 원본 열기');
    if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function' && typeof fetch === 'function' && typeof AbortController === 'function') {
      const open = button('확대 보기');
      if (description) open.setAttribute('aria-label', description + ' 확대 보기');
      open.addEventListener('click', () => show(img, url, open));
      tools.append(open);
    }
    tools.append(link);
    if (tools.querySelector('button')) {
      const hint = document.createElement('span');
      hint.className = 'svg-image-hint';
      hint.textContent = '작은 글자는 확대 보기로 확인하세요.';
      tools.append(hint);
    }
    placeTools(img, tools);
    imageTools.push([img, tools]);
    tools.addEventListener('focusout', event => {
      if (event.relatedTarget && tools.contains(event.relatedTarget)) return;
      setTimeout(() => placeTools(img, tools), 0);
    });
    img.dataset.svgTools = 'true';
  }
  mobile.addEventListener?.('change', () => {
    for (const [img, tools] of imageTools) placeTools(img, tools);
  });
})();

/* KA-STYLE-05B: reveal references for existing fragment navigation. */
(() => {
  'use strict';
  function reveal(hash) {
    let id;
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    if (!id) return;
    const target = document.getElementById(id);
    const body = target?.closest('.article.post-article .post-body');
    if (!body) return;
    const fold = body.querySelector(':scope > details.reference-fold');
    if (!fold) return;
    let heading = fold.previousElementSibling;
    while (heading?.matches('p')) heading = heading.previousElementSibling;
    if (target === heading || fold.contains(target)) fold.open = true;
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    reveal(link.getAttribute('href'));
  });
  window.addEventListener('hashchange', () => reveal(location.hash));
  window.addEventListener('pageshow', () => reveal(location.hash));
  reveal(location.hash);
})();

/* KA-UX-02B-2: progressive navigation; native links and details remain usable. */
(() => {
  'use strict';
  const root = document.documentElement;
  const header = document.querySelector('body > header');
  const aside = document.querySelector('.layout > aside');
  const disclosure = aside?.querySelector(':scope > .category-disclosure');
  if (!header || !aside || !disclosure) return;
  const summary = disclosure.querySelector(':scope > summary');
  if (!summary) return;
  const media = matchMedia('(max-width: 760px)');
  let mobile = media.matches;
  const states = { mobile: false, desktop: true };
  disclosure.open = states[mobile ? 'mobile' : 'desktop'];
  function switchMode() {
    if (mobile === media.matches) return;
    states[mobile ? 'mobile' : 'desktop'] = disclosure.open;
    mobile = media.matches;
    // Do not hide a focused link during a viewport change.
    const focusedInside = disclosure.contains(document.activeElement) && document.activeElement !== summary;
    disclosure.open = states[mobile ? 'mobile' : 'desktop'] || focusedInside;
  }
  if (media.addEventListener) media.addEventListener('change', switchMode);
  else media.addListener(switchMode);
  disclosure.addEventListener('keydown', event => {
    if (!media.matches || !disclosure.open || event.defaultPrevented || event.key !== 'Escape' || !disclosure.contains(document.activeElement)) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    disclosure.open = false;
    summary.focus({ preventScroll: true });
  });

  // Static fallback when measurement or sticky positioning is unavailable.
  if (!('ResizeObserver' in window) || !window.CSS?.supports('position', 'sticky')) return;
  let pending = false;
  let initialAside = true;
  let measured = '';
  function measure() {
    pending = false;
    const height = Math.ceil(header.getBoundingClientRect().height);
    const viewport = root.clientHeight;
    const sticky = Number.isFinite(height) && height > 0 && viewport - height >= 240 && height <= viewport / 3;
    const key = sticky ? `${height}:${viewport}` : 'static';
    if (key !== measured) {
      measured = key;
      if (sticky) {
        root.style.setProperty('--nav-header-height', `${height}px`);
        root.style.setProperty('--nav-viewport-height', `${viewport}px`);
        root.dataset.navSticky = 'true';
      } else {
        delete root.dataset.navSticky;
        root.style.removeProperty('--nav-header-height');
        root.style.removeProperty('--nav-viewport-height');
      }
      window.dispatchEvent(new Event('jaradom:nav-geometry'));
    }
    if (initialAside) {
      initialAside = false;
      const current = aside.querySelector('.tree a[aria-current="page"]');
      if (!mobile && sticky && disclosure.open && current?.getClientRects().length) {
        const link = current.getBoundingClientRect();
        const panel = aside.getBoundingClientRect();
        if (link.top < panel.top + 4) aside.scrollTop += link.top - panel.top - 4;
        else if (link.bottom > panel.bottom - 4) aside.scrollTop += link.bottom - panel.bottom + 4;
      }
    }
  }
  function schedule() {
    if (!pending) { pending = true; requestAnimationFrame(measure); }
  }
  try {
    const observer = new ResizeObserver(schedule);
    observer.observe(header);
  } catch { return; }
  // Set the native fragment offset before the first deferred layout/scroll.
  measure();
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  window.addEventListener('load', schedule, { once: true });

  // Only repair a visibly covered initial fragment, never ordinary scrolling or history restoration.
  const initialHash = location.hash;
  let allowRepair = !!initialHash && performance.getEntriesByType('navigation')[0]?.type === 'navigate';
  function cancelRepair() { allowRepair = false; }
  for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange', 'pagehide']) {
    window.addEventListener(name, cancelRepair, { once: true, passive: true });
  }
  function repairInitialFragment() {
    if (!allowRepair || location.hash !== initialHash || root.dataset.navSticky !== 'true') return;
    let target;
    try { target = document.getElementById(decodeURIComponent(initialHash.slice(1))); } catch { return; }
    if (!target?.getClientRects().length || !target.closest('main')) return;
    const top = target.getBoundingClientRect().top;
    const visibleTop = header.getBoundingClientRect().bottom;
    if (top >= -1 && top < visibleTop) {
      window.scrollBy({ top: top - visibleTop - 16, behavior: 'instant' });
      allowRepair = false;
    }
  }
  requestAnimationFrame(repairInitialFragment);
  window.addEventListener('load', () => {
    requestAnimationFrame(() => { repairInitialFragment(); allowRepair = false; });
  }, { once: true });
})();

/* KA-FINAL-03A-2: only measured overflowing post tables need a Tab stop. */
(() => {
  'use strict';
  if (typeof ResizeObserver !== 'function' || typeof requestAnimationFrame !== 'function') return;
  const entries = [];
  for (const body of document.querySelectorAll('.article.post-article .post-body')) {
    let number = 0, heading = '';
    for (const el of body.querySelectorAll('h2, h3, h4, .table-wrap')) {
      if (el.matches('h2, h3, h4')) {
        if (!el.closest('.table-wrap')) heading = el.textContent.replace(/\s+/g, ' ').trim();
        continue;
      }
      const table = el.querySelector(':scope > table');
      if (!table) continue;
      number++;
      // Only the exact generic SSR/JS fallback is ours to manage.
      if (el.getAttribute('tabindex') !== '0' || el.getAttribute('role') !== 'region' ||
          el.getAttribute('aria-label') !== '표' || el.hasAttribute('aria-labelledby') ||
          el.hasAttribute('aria-describedby')) continue;
      entries.push({wrap:el, table, label:'표 ' + number + (heading ? ' · ' + heading : '')});
    }
  }
  if (!entries.length) return;
  let pending = false;
  function measure() {
    pending = false;
    // Read geometry first, then write attributes; never change table markup.
    const states = entries.map(({wrap}) => {
      try {
        if (!wrap.isConnected || !wrap.getClientRects().length || wrap.clientWidth <= 0 ||
            getComputedStyle(wrap).visibility !== 'visible' ||
            wrap.checkVisibility?.({checkVisibilityCSS:true}) === false) return null;
        for (let parent = wrap.parentElement; parent; parent = parent.parentElement) {
          if (parent.matches('details:not([open])') && !parent.querySelector(':scope > summary')?.contains(wrap)) return null;
        }
        return wrap.scrollWidth > wrap.clientWidth;
      } catch { return null; }
    });
    entries.forEach(({wrap,label}, index) => {
      if (!wrap.isConnected || wrap.contains(document.activeElement)) return;
      const overflow = states[index];
      const tab = overflow === false ? '-1' : '0';
      const name = overflow === false ? null : overflow === true ? label : '표';
      if (wrap.getAttribute('tabindex') !== tab) wrap.setAttribute('tabindex', tab);
      if (name === null) {
        wrap.removeAttribute('role');
        wrap.removeAttribute('aria-label');
      } else {
        if (wrap.getAttribute('role') !== 'region') wrap.setAttribute('role', 'region');
        if (wrap.getAttribute('aria-label') !== name) wrap.setAttribute('aria-label', name);
      }
    });
  }
  function schedule() {
    if (!pending) { pending = true; requestAnimationFrame(measure); }
  }
  let observer;
  try {
    observer = new ResizeObserver(schedule);
    for (const {wrap,table} of entries) { observer.observe(wrap); observer.observe(table); }
  } catch { observer?.disconnect(); return; }
  for (const {wrap} of entries) wrap.addEventListener('focusout', schedule);
  window.addEventListener('resize', schedule, {passive:true});
  window.addEventListener('pageshow', schedule);
  window.addEventListener('load', schedule, {once:true});
  document.addEventListener('toggle', schedule, true);
  document.querySelector('#theme')?.addEventListener('click', schedule);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', schedule);
  document.fonts?.ready.then(schedule, () => {});
  document.fonts?.addEventListener?.('loadingdone', schedule);
  schedule();
})();

/* KA-PORTFOLIO-09C: desktop sidebar preference; no tracking or change to tree state. */
(() => {
  'use strict';
  const button = document.getElementById('sidebar-toggle');
  const disclosure = document.getElementById('category-disclosure');
  const layout = button?.closest('.layout');
  if (!button || !disclosure || !layout) return;
  const summary = disclosure.querySelector(':scope > summary');
  const label = button.querySelector('.sidebar-toggle-label');
  const glyph = button.querySelector('[aria-hidden]');
  if (!summary || !label || !glyph) return;
  const media = matchMedia('(min-width: 761px)');
  const key = 'jaradom-sidebar-collapsed-v1';
  let preferred = false;
  try { preferred = localStorage.getItem(key) === 'true'; } catch {}
  function apply() {
    const desktop = media.matches;
    // Keep a focused tree item visible on a viewport transition.
    const collapsed = desktop && preferred && !disclosure.contains(document.activeElement);
    if (!desktop && document.activeElement === button) summary.focus({preventScroll:true});
    button.hidden = !desktop;
    if (collapsed) layout.dataset.sidebarCollapsed = 'true';
    else delete layout.dataset.sidebarCollapsed;
    button.setAttribute('aria-expanded', String(!collapsed));
    label.textContent = collapsed ? '카테고리 펼치기' : '카테고리 접기';
    button.title = label.textContent;
    glyph.textContent = collapsed ? '›' : '‹';
  }
  button.addEventListener('click', () => {
    if (!media.matches) return;
    preferred = layout.dataset.sidebarCollapsed !== 'true';
    button.focus({preventScroll:true});
    try { localStorage.setItem(key, String(preferred)); } catch {}
    apply();
  });
  if (media.addEventListener) media.addEventListener('change', apply);
  else media.addListener(apply);
  window.addEventListener('pageshow', () => {
    try { preferred = localStorage.getItem(key) === 'true'; } catch {}
    apply();
  });
  apply();
})();
