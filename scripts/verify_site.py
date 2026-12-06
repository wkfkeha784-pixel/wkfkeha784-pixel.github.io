#!/usr/bin/env python3
"""Build production source and synthetic fixtures in temporary copies; no publication."""
import argparse
import hashlib
import re
import json
import tomllib
from pathlib import Path
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote, urljoin

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://example.invalid/archive-qa/'
DRAFT = 'QA-ONLY-DRAFT-NEVER-PUBLISH-47c9'
FUTURE = 'QA-ONLY-FUTURE-NEVER-PUBLISH-47c9'
EXPIRED = 'QA-ONLY-EXPIRED-NEVER-PUBLISH-47c9'

class Page(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.links, self.ids, self.meta = [], set(), {}
        self.feed(source)
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta' and (a.get('property') or a.get('name')):
            self.meta[a.get('property') or a.get('name')] = a.get('content', '')
        if 'id' in a:
            self.ids.add(a['id'])
        for k in ('href', 'src', 'data-index'):
            if a.get(k): self.links.append(a[k])


def require(ok, message):
    if not ok: raise AssertionError(message)



class NeighborLinks(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.regions = 0
        self.links = []
        self.feed(source)
        self.close()
        require(self.depth == 0 and self.regions == 1, 'Expected exactly one post-neighbors nav')
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'nav':
            if self.depth:
                self.depth += 1
            elif 'post-neighbors' in a.get('class', '').split():
                self.depth = 1
                self.regions += 1
        elif tag == 'a' and self.depth:
            self.links.append((a.get('rel', ''), urlsplit(a.get('href', '')).path))
    def handle_endtag(self, tag):
        if tag == 'nav' and self.depth:
            self.depth -= 1


def require_neighbors(source, expected):
    links = NeighborLinks(source).links
    require(len(links) == len(expected) and all(
        rel == want_rel and path.endswith(want_path)
        for (rel, path), (want_rel, want_path) in zip(links, expected)
    ), f'Incorrect previous/next links: {links!r}; expected {expected!r}')


def build(hugo, src, out):
    subprocess.run([hugo, 'build', '--source', str(src), '--destination', str(out), '--baseURL', BASE, '--environment', 'production', '--gc', '--minify', '--panicOnWarning'], check=True)
    return validate_output(out, BASE)


def validate_output(out, base):
    origin = urlsplit(base)
    prefix = origin.path
    require(origin.scheme == 'https' and origin.netloc and prefix.endswith('/'), 'Invalid QA baseURL')
    for name in ('index.html', 'index.json', 'index.xml', 'search/index.html', 'about/index.html', '404.html', 'sitemap.xml', 'css/site.css', 'js/site.js', 'js/archive.js'):
        require((out/name).is_file() and (out/name).stat().st_size > 0, f'Missing output: {name}')
    pages = {p.relative_to(out).as_posix(): Page(p.read_text(encoding='utf-8')) for p in out.rglob('*.html')}
    og = out/'images/jaradom-og-v1.png'
    require(og.is_file(), 'Missing social image')
    png = og.read_bytes()
    require(png[:8] == b'\x89PNG\r\n\x1a\n' and int.from_bytes(png[16:20], 'big') == 1200 and int.from_bytes(png[20:24], 'big') == 630, 'Invalid social PNG dimensions')
    require(hashlib.sha256(png).hexdigest() == 'cf0f9c5342c111f5f85aec56d5ac3cd21c90f696711868ac212897d3c4392af0', 'Unexpected social image bytes')
    social_pages = 0
    for name, page in pages.items():
        if 'og:site_name' not in page.meta: continue  # Hugo redirect aliases are not content pages.
        m = page.meta
        require(m.get('og:site_name') == 'jaradom' and m.get('og:title') and m.get('og:description'), f'Social title/description missing: {name}')
        require(m.get('og:image') == urljoin(base, 'images/jaradom-og-v1.png') and m.get('twitter:image') == m['og:image'], f'Social image URL: {name}')
        require(m.get('og:image:width') == '1200' and m.get('og:image:height') == '630' and m.get('twitter:card') == 'summary_large_image', f'Social dimensions/card: {name}')
        require(m.get('og:url') in page.links, f'Social URL must match canonical: {name}')
        social_pages += 1
    for name in ('index.html', 'about/index.html', 'search/index.html'):
        require(pages[name].meta.get('og:site_name') == 'jaradom', f'Missing social metadata: {name}')
    require('https://github.com/wkfkeha784-pixel' in pages['about/index.html'].links, 'Missing GitHub profile link')
    print(f'PASS: social PNG integrity, metadata and about link ({social_pages} pages)')
    link_count = 0
    for name, page in pages.items():
        current = base + (name[:-10] if name.endswith('index.html') else name)
        for link in page.links:
            u = urlsplit(urljoin(current, link))
            if u.scheme not in ('http','https') or u.netloc != origin.netloc: continue
            require(u.scheme == origin.scheme, f'Non-HTTPS local URL: {name}: {link}')
            require(u.path.startswith(prefix), f'URL escaped site prefix: {name}: {link}')
            rel = unquote(u.path[len(prefix):])
            dest = out/rel
            if dest.is_dir(): dest /= 'index.html'
            require(dest.is_file(), f'Broken local URL: {name}: {link}')
            if u.fragment and dest.suffix == '.html':
                require(unquote(u.fragment) in pages[dest.relative_to(out).as_posix()].ids, f'Broken anchor: {name}: {link}')
            link_count += 1
    data = json.loads((out/'index.json').read_text(encoding='utf-8'))
    require(isinstance(data,list),'Search index must be array')
    for item in data:
        require(all(k in item for k in ('title','url','content','categories','series','weeks','tags','record_type','study_date','record_period','published','term_links')), 'Archive index missing fields')
        require(isinstance(item['term_links'],dict), 'Missing taxonomy URL map')
        for key in ('categories','series','weeks','tags'):
            require(key in item['term_links'], f'Missing term links: {key}')
            for term in item['term_links'][key] or []:
                require(term.get('label') and term.get('url'), 'Invalid term link')
                path=urlsplit(urljoin(base,term['url'])).path
                require(path.startswith(prefix) and (out/unquote(path[len(prefix):])/'index.html').is_file(), f'Missing taxonomy output: {path}')
    require('id=archive-form' in (out/'index.html').read_text(encoding='utf-8') or 'id="archive-form"' in (out/'index.html').read_text(encoding='utf-8'), 'Missing archive controls')
    # Fingerprinted immutable assets must match their names and preserve the public index.
    home=(out/'index.html').read_text(encoding='utf-8')
    for stem,ext in (('css/site','css'),('js/site','js'),('js/archive','js'),('archive-index','json'),('images/jaradom-logo','svg')):
        pattern=re.escape(prefix+stem)+r'\.([a-f0-9]{64})\.'+ext
        m=re.search(pattern,home)
        require(m is not None, f'Missing versioned resource {stem}')
        asset=out/f'{stem}.{m.group(1)}.{ext}'
        require(asset.is_file() and hashlib.sha256(asset.read_bytes()).hexdigest()==m.group(1), f'Fingerprint mismatch: {asset}')
        if ext=='json':
            require(json.loads(asset.read_text(encoding='utf-8'))==data,'Search snapshot and public index differ')
    require(re.search(r'<link\b[^>]*\brel=(?:"icon"|icon)(?:\s|>)',home) is not None,'Missing favicon link')
    print('PASS: content-hashed CSS/JS/search snapshot and logo integrity, favicon and index equality')
    rss = ET.parse(out/'index.xml').getroot()
    sitemap = ET.parse(out/'sitemap.xml').getroot()
    print(f'PASS: generated files, JSON/XML, {link_count} local links ({len(pages)} HTML pages)')
    return data, rss, sitemap


def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--hugo',default='hugo'); ap.add_argument('--published-output',type=Path); ap.add_argument('--browser',action='store_true'); args=ap.parse_args()
    if args.published_output:
        with (ROOT/'hugo.toml').open('rb') as config:
            base = tomllib.load(config)['baseURL']
        validate_output(args.published_output.resolve(), base)
        print('PASS: actual publication output at configured baseURL (browser QA separate)')
        return
    exe=shutil.which(args.hugo) or str(Path(args.hugo).resolve())
    subprocess.run([exe,'version'],check=True)
    with tempfile.TemporaryDirectory(prefix='archive-qa-') as temp:
        tmp=Path(temp); src=tmp/'source'; out=tmp/'actual'
        shutil.copytree(ROOT, src, ignore=shutil.ignore_patterns('.git','public','resources','.hugo_build.lock','__pycache__'))
        data, _, _ = build(exe,src,out)
        print(f'PASS: actual source build, {len(data)} indexed posts')
        if args.browser:
            from verify_browser import run_browser
            run_browser(out, BASE)
        # Use a separate copy of the site, without actual posts, to prove fixture behavior.
        fixture=tmp/'fixture'; shutil.copytree(src,fixture)
        posts=fixture/'content'/'posts'
        if posts.exists(): shutil.rmtree(posts)
        posts.mkdir(parents=True)
        periods = {1: '학습 기간 2019.05.12~2019.05.15', 2: '작업일 2019.08.13', 16: '조사일 2019.12.01'}
        for i in range(1,17):
            period_field = f'record_period: "{periods[i]}"\n' if i in periods else ''
            series = 'QA Series A' if i <= 8 else 'QA Series B'
            week = series + (' 1주차' if i <= 8 else ' 2주차')
            classification = f'series: ["{series}"]\nweeks: ["{week}"]\nrecord_type: "daily"\nstudy_date: "2019-05-{i:02}"\n' if i < 16 else ''
            tags = '["Linux", "Network"]' if i % 2 == 0 else '["Linux"]'
            (posts/f'qa-{i:02}.md').write_text(f'---\ntitle: "QA fixture {i:02}"\ndate: 2020-01-{i:02}T12:00:00+09:00\ndraft: false\n{period_field}{classification}categories: ["기술"]\ntags: {tags}\n---\n\n## Test heading\n\nUnique QA body {i:02}. qa-marker-{i:02}\n\n```bash\nprintf test\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |\n',encoding='utf-8')
        for name,marker,fields in [('draft',DRAFT,'draft: true\ndate: 2020-01-01'),('future',FUTURE,'draft: false\ndate: 2999-01-01'),('expired',EXPIRED,'draft: false\ndate: 2020-01-01\nexpiryDate: 2020-01-02')]:
            (posts/f'{name}.md').write_text(f'---\ntitle: "{marker}"\n{fields}\n---\n\n{marker}\n',encoding='utf-8')
        dest=tmp/'fixture-output'; data,rss,sitemap=build(exe,fixture,dest)
        require(len(data)==16,'Search must contain exactly 16 published posts')
        require(data[0]['title']=='QA fixture 16','Search chronology')
        require(any('Unique QA body 01' in p['content'] for p in data),'Full body search')
        require(len(rss.findall('.//item'))==16,'RSS published post count')
        require((dest/'page/2/index.html').is_file(),'Pagination page 2')
        require((dest/'tags/linux/index.html').is_file(),'Tag term')
        first=next(p for p in data if p['title']=='QA fixture 01')
        last=next(p for p in data if p['title']=='QA fixture 16')
        require(first['series']==['QA Series A'] and first['weeks']==['QA Series A 1주차'] and first['record_type']=='daily' and first['study_date']=='2019-05-01','Classification index')
        require(last['record_type']=='article' and not last['series'] and not last['weeks'],'Unclassified article fallback')
        homepage=(dest/'index.html').read_text(encoding='utf-8')
        require('QA Series A' in homepage and '1주차' in homepage and 'QA Series B' in homepage,'Hierarchy not generated')
        detail=(dest/'posts/qa-02/index.html').read_text(encoding='utf-8')
        require('breadcrumb' in detail,'Missing breadcrumb')
        require_neighbors(detail, [('prev','/posts/qa-01/'), ('next','/posts/qa-03/')])
        edge=(dest/'posts/qa-08/index.html').read_text(encoding='utf-8')
        require_neighbors(edge, [('prev','/posts/qa-07/')])
        print('PASS: hierarchy, archive index, unclassified fallback, breadcrumbs, chronological same-series navigation')
        if args.browser:
            run_browser(dest, BASE, fixture=True)
        require((dest/'posts/qa-01/index.html').is_file(),'Post detail')
        require('test-heading' in (dest/'posts/qa-01/index.html').read_text(encoding='utf-8'),'TOC/heading anchor')
        # Record period is editorial context, never a substitute for actual publication date.
        for i in range(1,17):
            detail = (dest/f'posts/qa-{i:02}/index.html').read_text(encoding='utf-8')
            require(f'2020.01.{i:02}' not in detail, 'Publication date visible on detail')
            require(f'datetime="2020-01-{i:02}"' not in detail, 'Publication date in visible metadata')
            if i in periods:
                require(periods[i] in detail, 'Missing record period on detail')
            else:
                require(not any(v in detail for v in periods.values()), 'Unrelated record period')
        for listing in ('index.html', 'page/2/index.html', 'tags/linux/index.html'):
            html = (dest/listing).read_text(encoding='utf-8')
            require('2020.01.' not in html, 'Publication date visible on listing')
        require(periods[16] in (dest/'index.html').read_text(encoding='utf-8'), 'Missing research date on homepage')
        require(periods[1] in (dest/'page/2/index.html').read_text(encoding='utf-8'), 'Missing study period on page 2')
        require(periods[2] in (dest/'tags/linux/index.html').read_text(encoding='utf-8'), 'Missing work date on tag listing')
        require(rss.find('.//item/pubDate').text == 'Thu, 16 Jan 2020 12:00:00 +0900', 'RSS publication date changed')
        print('PASS: labeled record periods, hidden display publication dates, RSS chronology')
        for p in dest.rglob('*'):
            if p.is_file() and p.suffix in ('.html','.json','.xml','.txt'):
                content=p.read_text(encoding='utf-8')
                require(not any(x in content for x in (DRAFT,FUTURE,EXPIRED)), f'Unpublished content leaked: {p.name}')
        print('PASS: fixtures, pagination, tags, RSS, draft/future/expired exclusion, subpath URLs')
    print('PASS: actual Hugo build and generated-output QA (browser QA separate)')
if __name__=='__main__': main()
