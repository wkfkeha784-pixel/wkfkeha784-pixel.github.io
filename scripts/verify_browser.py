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
  const q=$('#q'), count=$('#result-count'), result=$('#results'), fallback=$('#archive-fallback');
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
  reset();check(!fallback.hidden,'static fallback restored');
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
                print(f'PASS: isolated browser {"fixture" if fixture else "actual-source"} {width}px, search, filters, sorting, reset, dark mode, tree navigation')
        finally:
            server.shutdown();server.server_close()
