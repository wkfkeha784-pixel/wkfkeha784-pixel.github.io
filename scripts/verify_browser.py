"""Headless Chromium acceptance of isolated, locally served Hugo output.

Never inject probes into a publication artifact. No network services needed.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import subprocess
import threading
from urllib.parse import urlsplit, unquote
import re

PROBE = r"""
<script>
(async()=>{
 const $=s=>document.querySelector(s);
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const root=$('#archive');
 try{
  for(let i=0;i<120 && root?.dataset.ready!=='true';i++)await wait(50);
  check(root?.dataset.ready==='true','archive initialization');
  check(!$('#archive-form').hidden,'controls visible');
  check($('#archive-error').hidden,'no archive error');
  check(!$('#q') && !$('#result-count') && !$('#results'),'legacy IDs isolated');
  check(/archive-index\.[a-f0-9]{64}\.json$/.test(root.dataset.index),'versioned JSON');
  const logo=$('.brand-logo'), brand=$('.brand');
  check(logo && logo.complete && logo.naturalWidth>0 && brand.textContent.trim()==='jaradom','brand logo and name');
  check(logo.getBoundingClientRect().width===28 && logo.getBoundingClientRect().height===28,'brand dimensions');
  check($('link[rel=icon]').href===logo.src,'favicon uses the same logo');
  const details=$('#home-filter-details'), applied=$('#home-filter-count');
  if(details){
    check(details.tagName==='DETAILS' && details.querySelector('summary') && applied,'native home filter disclosure');
    const initialActive=[...details.querySelectorAll('select')].filter(el=>el.id==='filter-sort'?el.value!==root.dataset.defaultSort:!!el.value).length;
    check(details.open===(initialActive>0),'initial disclosure matches normalized filters');
    check(applied.hidden===(initialActive===0) && applied.textContent===(initialActive?'적용 '+initialActive+'개':''),'initial disclosure count');
    if(!details.open)details.querySelector('summary').click();
    check(details.open,'open disclosure for existing geometry assertions');
  }
  const grid=$('.archive-filters');
  check(getComputedStyle(grid).display==='grid','filter grid CSS not loaded');
  const labels=[...grid.querySelectorAll('label')];
  check(labels.length===6 && getComputedStyle(labels[0]).display==='flex','filter labels layout');
  check(grid.querySelector('select').getBoundingClientRect().height>=36,'select dimensions');
  const columns=getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length;
  check(columns===(innerWidth<=760?2:3),'responsive filter columns: '+columns);
  const nested=$('.tree ul li');if(nested)check(getComputedStyle(nested).listStyleType==='none','nested list marker');
  for(const s of document.querySelectorAll('.tree summary')){const label=s.querySelector('.tree-label'),n=s.querySelector('.count');check(label&&n&&Math.abs(label.getBoundingClientRect().top-n.getBoundingClientRect().top)<=3,'tree count alignment');}
  check(![...document.querySelectorAll('link[rel=stylesheet],script[src]')].some(e=>/\/(?:site\.css|site\.js|archive\.js)$/.test(e.href||e.src)),'unversioned resource loaded');
  const q=$('#archive-query'), count=$('#archive-count'), result=$('#archive-results'), fallback=$('#archive-fallback');
  const choose=(id,value)=>{const el=$(id);el.value=value;check(el.value===value,'option '+id+' '+value);el.dispatchEvent(new Event('change',{bubbles:true}));};
  const search=value=>{q.value=value;q.dispatchEvent(new Event('input',{bubbles:true}));};
  const reset=()=>{$('#archive-reset').click();check(q.value==='', 'reset query');};
  const rows=()=>[...result.querySelectorAll('.post h2 a')].map(a=>a.textContent);
  if(location.search.includes('qa-marker-01')){
    check(rows().length===1 && rows()[0]==='QA fixture 01','query restored from URL');
    check(!$('#archive-dynamic').hidden && fallback.hidden,'dynamic view');
  }
  search('no-result-probe-5e3f');check(rows().length===0 && result.textContent.includes('조건에 맞는'),'empty result');
  check(new URL(location.href).searchParams.get('q')==='no-result-probe-5e3f','shareable query');
  reset();check(!fallback.hidden,'static fallback restored');check($('#archive-error').hidden,'error not visible');
  if(details){
    const sort=$('#filter-sort'), summary=details.querySelector('summary'), originalURL=location.href;
    sort.value='oldest';sort.dispatchEvent(new Event('change',{bubbles:true}));
    check(!applied.hidden && applied.textContent==='적용 1개','nondefault sort count');
    summary.click();check(!details.open && sort.value==='oldest','manual close preserves selection');
    search('no-result-probe-5e3f');check(!details.open && applied.textContent==='적용 1개','render preserves manually closed disclosure');
    reset();check(!details.open && applied.hidden && document.activeElement===q,'reset count and focus without opening');
    const deep=new URL(originalURL);deep.searchParams.delete('q');deep.searchParams.set('sort','oldest');
    history.replaceState(null,'',deep);window.dispatchEvent(new PopStateEvent('popstate'));
    check(details.open && sort.value==='oldest' && applied.textContent==='적용 1개','popstate valid sort opens disclosure');
    summary.click();deep.searchParams.set('sort','invalid-home-qa');history.replaceState(null,'',deep);
    window.dispatchEvent(new PopStateEvent('popstate'));
    check(!details.open && sort.value===root.dataset.defaultSort && applied.hidden,'invalid sort does not open disclosure');
    summary.click();reset();check(details.open && applied.hidden,'reset preserves open disclosure');
  }
  if(window.QA_FIXTURE){
    choose('#filter-category','기술');choose('#filter-series','QA Series A');choose('#filter-week','QA Series A 1주차');choose('#filter-type','daily');choose('#filter-tag','Network');
    check(rows().length===4,'combined category/series/week/type/tag');
    choose('#filter-sort','study-asc');check(rows().join('|')==='QA fixture 02|QA fixture 04|QA fixture 06|QA fixture 08','study date ascending');
    choose('#filter-sort','study-desc');check(rows()[0]==='QA fixture 08','study date descending');
    reset();search('qa-marker-01');check(rows().length===1 && rows()[0]==='QA fixture 01','full text across pages');
    check(result.querySelector('.meta a[href]'),'metadata links in search result');
    reset();choose('#filter-sort','oldest');check(rows().length===15 && rows()[0]==='QA fixture 01','dynamic pagination first page');
    $('#archive-next').click();check(rows().length===1 && rows()[0]==='QA fixture 16','dynamic pagination second page');
    $('#archive-prev').click();check(rows().length===15,'dynamic previous page');
    reset();
  } else {
    const series=$('#filter-series');
    if(series.options.length>1){choose('#filter-series',series.options[1].value);check(rows().length>0,'series filter');reset();}
  }
  const theme=$('#theme'),before=document.body.dataset.theme;theme.click();check(document.body.dataset.theme!==before,'dark/light toggle');theme.click();
  const branch=document.querySelector('.tree details');
  if(branch){const was=branch.open;branch.querySelector('summary').click();check(branch.open!==was,'expand/collapse');branch.querySelector('summary').click();}
  if(window.innerWidth<=760)check(document.documentElement.scrollWidth<=innerWidth+2,'mobile overflow: '+document.documentElement.scrollWidth+' / '+innerWidth);
  document.body.dataset.archiveQa='PASS';
 }catch(e){document.body.dataset.archiveQa='FAIL';document.body.dataset.archiveQaError=e.message;}
})();
</script>
"""

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

def run_browser(out, base, fixture=False):
    browser = next((p for name in ('google-chrome','chromium','chromium-browser') if (p:=shutil.which(name))), None)
    if not browser:
        raise RuntimeError('Chromium/Chrome required for --browser')
    out=Path(out)
    original=(out/'index.html').read_text(encoding='utf-8')
    prefix=urlsplit(base).path.strip('/')
    with TemporaryDirectory(prefix='blog-browser-qa-') as tmp:
        tmp=Path(tmp)
        serve=tmp/'serve';serve.mkdir()
        target=serve/prefix if prefix else serve/'site'
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copytree(out,target)
        if not prefix:
            raise AssertionError('Browser QA requires isolated path prefix')
        probe='<script>window.QA_FIXTURE='+('true' if fixture else 'false')+';</script>'+PROBE
        (target/'index.html').write_text(original+probe,encoding='utf-8')
        # Deliberately poison legacy stable asset URLs; versioned pages must ignore them.
        (target/'css/site.css').write_text('.archive-filters{display:inline!important}',encoding='utf-8')
        (target/'js/site.js').write_text('throw Error("stale legacy script")',encoding='utf-8')
        (target/'js/archive.js').write_text('throw Error("stale legacy archive")',encoding='utf-8')
        (target/'index.json').write_text('[{"title":"stale index"}]',encoding='utf-8')
        handler=partial(QuietHandler,directory=str(serve))
        server=ThreadingHTTPServer(('127.0.0.1',0),handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            url=f'http://127.0.0.1:{server.server_port}/{prefix}/'
            if fixture:url+='?q=qa-marker-01'
            for width in (1280,390):
                proc=subprocess.run([browser,'--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-default-browser-check',f'--user-data-dir={tmp}/profile-{width}',f'--window-size={width},900','--force-device-scale-factor=1','--virtual-time-budget=12000','--dump-dom',url],capture_output=True,text=True,timeout=60)
                if proc.returncode or 'data-archive-qa="PASS"' not in proc.stdout:
                    import re
                    err=re.search(r'data-archive-qa-error="([^"]*)"',proc.stdout)
                    raise AssertionError(f'Browser QA {width}: {err.group(1) if err else proc.stderr[-1200:] or proc.stdout[:400]}')
                print(f'PASS: isolated browser {"fixture" if fixture else "actual-source"} {width}px, search, filters, sorting, reset, dark mode, tree navigation, computed CSS, cache-version isolation')
            run_table_probe(browser, target, f'http://127.0.0.1:{server.server_port}/{prefix}/', tmp, original)
        finally:
            server.shutdown();server.server_close()


# KA-FINAL-03A-2: additive isolated fixture; existing archive assertions unchanged.
# This probe is DOM/geometry acceptance, not a claim of native keyboard input.
TABLE_FIXTURE = """<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>.table-wrap{width:240px;max-width:100%;overflow-x:auto}
.table-wrap table{border-collapse:collapse}#wide table,#hidden table{min-width:600px}
#wide{width:100%;max-width:640px}#wide:focus-visible{outline:2px solid currentColor}</style>
</head><body><article class="article post-article"><div class="post-body">
<button id="before">Before</button><h2 id="section">표 검사</h2>
<div class="table-wrap" id="narrow" tabindex="0" role="region" aria-label="표"><table><tbody><tr><td><a id="inside" href="#section">내부 링크</a></td></tr></tbody></table></div>
<div class="table-wrap" id="wide" tabindex="0" role="region" aria-label="표"><table><tbody><tr><td><a id="wide-link" href="#section">Wide content</a></td></tr></tbody></table></div>
<button id="after">After</button>
<details id="fold"><summary>Hidden</summary><div class="table-wrap" id="hidden" tabindex="0" role="region" aria-label="표"><table><tbody><tr><td>Hidden content</td></tr></tbody></table></div></details>
<div class="table-wrap" id="custom" tabindex="0" role="region" aria-label="Custom"><table><tbody><tr><td>Custom region</td></tr></tbody></table></div>
<pre class="copy-code"><code data-lang="http">GET / HTTP/1.1
</code></pre><pre class="copy-code"><code data-lang="bash">echo ok
</code></pre>
</div></article>
"""
TABLE_PROBE = r"""<script>
window.addEventListener('load', () => {
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const $=s=>document.querySelector(s);
 const deadline=performance.now()+5000;
 function test(){
  try{
   const a=$('#narrow'),b=$('#wide'),h=$('#hidden'),c=$('#custom');
   if((a.tabIndex!==-1 || b.getAttribute('aria-label')==='표') && performance.now()<deadline){
    setTimeout(test,40);return;
   }
   check(a.clientWidth>0 && a.scrollWidth===a.clientWidth && a.tabIndex===-1 &&
      !a.hasAttribute('role') && !a.hasAttribute('aria-label'),'narrow region');
   check(b.scrollWidth>b.clientWidth && b.tabIndex===0 && b.getAttribute('role')==='region' &&
      b.getAttribute('aria-label')==='표 2 · 표 검사','wide region');
   check(!$('#fold').open && h.tabIndex===0 && h.getAttribute('aria-label')==='표','hidden fallback');
   check(c.tabIndex===0 && c.getAttribute('aria-label')==='Custom','custom region unchanged');
   check($('#inside').getAttribute('href')==='#section' && $('#inside').tabIndex===0,'inner link retained');
   const http=$('code[data-lang=http]').closest('.code-wrap'),bash=$('code[data-lang=bash]').closest('.code-wrap');
   check(http.querySelector('.code-language').textContent==='HTTP' && !http.querySelector('.code-copy') &&
      $('code[data-lang=http]').textContent==='GET / HTTP/1.1\n','HTTP display-only');
   check(bash.querySelector('.code-language').textContent==='Bash' && bash.querySelector('.code-copy'),'Bash copy control');
   document.body.dataset.tableQa='PASS';
  }catch(e){document.body.dataset.tableQa='FAIL';document.body.dataset.tableQaError=e.message;}
 }
 requestAnimationFrame(test);
});
</script>"""


def table_fixture_html(original, probe=True):
    from html.parser import HTMLParser
    from html import escape
    class SiteScript(HTMLParser):
        def __init__(self):
            super().__init__()
            self.matches = []
        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            src = a.get('src') or ''
            if tag == 'script' and re.search(r'/js/site\.[a-f0-9]{64}\.js$', urlsplit(src).path):
                self.matches.append((src, a.get('integrity') or ''))
    parser = SiteScript()
    parser.feed(original)
    if len(parser.matches) != 1 or not parser.matches[0][1].startswith('sha256-'):
        raise AssertionError('Expected one fingerprinted site.js with integrity')
    src, integrity = parser.matches[0]
    tag = f'<script src="{escape(src, quote=True)}" integrity="{escape(integrity, quote=True)}" defer></script>'
    # The fixture exists only in the isolated QA copy, not the generated site.
    return TABLE_FIXTURE.replace('</head>', tag+'</head>') + (TABLE_PROBE if probe else '') + '</body></html>'

def run_table_probe(browser, target, origin, tmp, original):
    (target/'qa-table-focus.html').write_text(table_fixture_html(original), encoding='utf-8')
    helper = Path(__file__).with_name('table_probe.cjs')
    flags = ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
             '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
             '--window-size=390,900', '--force-device-scale-factor=1',
             '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0']
    try:
        with TemporaryDirectory(dir=tmp, prefix='table-') as profile:
            with subprocess.Popen([browser, *flags, '--user-data-dir='+profile, 'about:blank'],
                                  stdout=subprocess.DEVNULL) as chrome:
                try:
                    result = subprocess.run(
                        ['node', str(helper), profile, origin+'qa-table-focus.html'],
                        capture_output=True, text=True, encoding='utf-8', timeout=30)
                    # Let Chrome finish flushing the profile even on a failed assertion.
                    try:
                        chrome.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        if not result.returncode:
                            raise
                    if result.returncode or result.stdout.strip() != 'PASS':
                        raise AssertionError('Table browser QA: ' + (result.stderr.strip() or 'BROWSER_ERROR'))
                    if chrome.returncode != 0:
                        raise AssertionError(f'Table browser QA: BROWSER_ERROR Chrome exit {chrome.returncode}')
                finally:
                    if chrome.poll() is None:
                        chrome.kill()
                        chrome.wait()
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise AssertionError(f'Table browser QA: BROWSER_ERROR {exc}') from exc
    print('PASS: isolated table focus/geometry, named overflow, generic hidden fallback, HTTP display-only')
