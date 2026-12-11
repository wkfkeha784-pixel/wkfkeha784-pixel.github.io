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
        self.canonicals = []
        self.titles, self._in_title = [], False
        self.feed(source)
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and 'canonical' in a.get('rel', '').lower().split():
            self.canonicals.append(a.get('href', ''))
        if tag == 'title':
            self.titles.append('')
            self._in_title = True
        if tag == 'meta' and (a.get('property') or a.get('name')):
            self.meta[a.get('property') or a.get('name')] = a.get('content', '')
        if 'id' in a:
            self.ids.add(a['id'])
        for k in ('href', 'src', 'data-index'):
            if a.get(k): self.links.append(a[k])

    def handle_data(self, data):
        if self._in_title:
            self.titles[-1] += data
    def handle_endtag(self, tag):
        if tag == 'title':
            self._in_title = False


def require_seo(page, name, base):
    # Redirect aliases remain excluded by the caller. 404 retains its original
    # canonical policy, not pagination semantics.
    require(len(page.canonicals) == 1 and bool(page.canonicals[0]), f'Expected exactly one canonical: {name}')
    canonical = page.canonicals[0]
    require(page.meta.get('og:url') == canonical, f'Canonical/og:url mismatch: {name}')
    require(len(page.titles) == 1 and page.titles[0] == page.meta.get('og:title') == page.meta.get('twitter:title'),
            f'Title/social title mismatch: {name}')
    if name == '404.html':
        return
    origin, u = urlsplit(base), urlsplit(canonical)
    expected = urlsplit(base + (name[:-10] if name.endswith('index.html') else name))
    require((u.scheme, u.netloc) == (origin.scheme, origin.netloc) and not u.query and not u.fragment
            and unquote(u.path) == unquote(expected.path) and u.path.isascii(),
            f'Canonical must identify actual output: {name}: {canonical}')
    pager = re.search(r'(?:^|/)page/([2-9]|[1-9][0-9]+)/index\.html$', name)
    if pager:
        require(page.titles[0].endswith(f" - {pager.group(1)}페이지 | jaradom"),
                f'Paginated title missing number: {name}')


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
        require(self.depth == 0 and self.regions <= 1, 'Unexpected duplicate/unclosed post-neighbors nav')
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
    parsed = NeighborLinks(source)
    links = parsed.links
    require(parsed.regions == bool(expected), 'Incorrect neighbor region presence')
    require(len(links) == len(expected) and all(
        rel == want_rel and path.endswith(want_path)
        for (rel, path), (want_rel, want_path) in zip(links, expected)
    ), f'Incorrect previous/next links: {links!r}; expected {expected!r}')


def require_chain(out, slugs):
    for i, slug in enumerate(slugs):
        expected = []
        if i: expected.append(('prev', f'/posts/{slugs[i-1]}/'))
        if i+1 < len(slugs): expected.append(('next', f'/posts/{slugs[i+1]}/'))
        require_neighbors((out/f'posts/{slug}/index.html').read_text(encoding='utf-8'), expected)


def build(hugo, src, out):
    subprocess.run([hugo, 'build', '--source', str(src), '--destination', str(out), '--baseURL', BASE, '--environment', 'production', '--gc', '--minify', '--panicOnWarning'], check=True)
    return validate_output(out, BASE)


class ArchiveRows(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.default_sort = None
        self.rows = []
        self.depth = 0
        self.heading = False
        self.feed(source)
        self.close()
        require(self.depth == 0, 'Unclosed static archive')
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id') == 'archive':
            self.default_sort = a.get('data-default-sort')
        if tag == 'div' and (self.depth or a.get('id') == 'archive-fallback'):
            self.depth += 1
        if self.depth and tag == 'h2':
            self.heading = True
        if self.depth and self.heading and tag == 'a' and a.get('href'):
            self.rows.append(unquote(urlsplit(a['href']).path))
    def handle_endtag(self, tag):
        if tag == 'h2':
            self.heading = False
        if tag == 'div' and self.depth:
            self.depth -= 1


def require_archive_pages(out, base, scope, expected, default_sort):
    prefix = urlsplit(base).path
    scope_path = unquote(urlsplit(urljoin(base, scope)).path)
    require(scope_path.startswith(unquote(prefix)), f'Archive scope escaped base: {scope}')
    rel = scope_path[len(unquote(prefix)):].strip('/')
    directory = out/rel
    size = 15
    for i in range(max(1, (len(expected)+size-1)//size)):
        path = directory/'index.html' if i == 0 else directory/f'page/{i+1}/index.html'
        parsed = ArchiveRows(path.read_text(encoding='utf-8'))
        want = [unquote(urlsplit(urljoin(base, p['url'])).path) for p in expected[i*size:(i+1)*size]]
        require(parsed.default_sort == default_sort, f'Archive default sort mismatch: {path}')
        require(parsed.rows == want, f'Archive SSR order mismatch: {path}: {parsed.rows!r} != {want!r}')


def verify_archive_order(out, base, data):
    require_archive_pages(out, base, base, data, 'published')
    scopes = {}
    for p in data:
        require(isinstance(p.get('learning_ranks'), dict), 'Missing learning ranks map')
        allowed = {t['url'] for k in ('series', 'weeks') for t in p['term_links'][k] or []}
        require(set(p['learning_ranks']) <= allowed, 'Rank for unrelated scope')
        for kind in ('categories', 'series', 'weeks'):
            for term in p['term_links'][kind] or []:
                key = (kind, term['url'])
                scopes.setdefault(key, []).append(p)
    for (kind, scope), members in scopes.items():
        ranks = [p['learning_ranks'].get(scope) for p in members]
        eligible = kind == 'weeks' or (kind == 'series' and any(
            p['study_date'] or p['record_type'] in ('index','weekly','daily') for p in members))
        if kind != 'categories' and (eligible or any(n is not None for n in ranks)):
            require(all(type(n) is int for n in ranks) and sorted(ranks)==list(range(len(members))),
                    f'Incomplete/duplicate learning ranks: {scope}')
            ordered = sorted(members, key=lambda p: p['learning_ranks'][scope])
            require_archive_pages(out, base, scope, ordered, 'learning')
        else:
            require(all(n is None for n in ranks), f'Unexpected learning rank: {scope}')
            require_archive_pages(out, base, scope, members, 'published')
    print(f'PASS: archive defaults, static pagination and JSON learning rank parity ({len(scopes)} scopes)')


def require_series_sequence(items, expected):
    if not items:
        return
    scopes = set.intersection(*[{t['url'] for t in p['term_links']['series']} for p in items])
    require(len(scopes) == 1, 'Expected one common series scope')
    scope = next(iter(scopes))
    ordered = sorted(items, key=lambda p: p['learning_ranks'][scope])
    actual = [urlsplit(p['url']).path.rstrip('/').rsplit('/', 1)[-1] for p in ordered]
    require(actual == expected, f'Incorrect learning sequence: {scope}: {actual!r}')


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
        require_seo(page, name, base)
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
    verify_archive_order(out, base, data)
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
        by_series = lambda name, kind: [p for p in data if name in p['series'] and p['record_type']==kind]
        slug = lambda p: urlsplit(p['url']).path.rstrip('/').rsplit('/', 1)[-1]
        for kind in ('daily', 'weekly'):
            chain = sorted(by_series('KT Cloud 부트캠프', kind), key=lambda p: (p['study_date'], p['published'], p['url']))
            require_chain(out, [slug(p) for p in chain])
        ordered = []
        for p in by_series('kt cloud Certified Associate', 'article'):
            raw = (src/f'content/posts/{slug(p)}.md').read_text(encoding='utf-8').split('---', 2)[1]
            match = re.search(r'^series_order: ([1-9][0-9]{0,8})$', raw, re.M)
            require(match is not None, f'Missing series_order: {slug(p)}')
            ordered.append((int(match.group(1)), slug(p)))
        require(len({n for n, _ in ordered})==len(ordered), 'Duplicate Associate order')
        require_chain(out, [s for _, s in sorted(ordered)])
        for p in by_series('KT Cloud 부트캠프', 'index'):
            require_neighbors((out/f'posts/{slug(p)}/index.html').read_text(encoding='utf-8'), [])
        print('PASS: published daily, weekly, and ordinal neighbor chains')
        bootcamp = [p for p in data if 'KT Cloud 부트캠프' in p['series']]
        expected_bootcamp = sorted(bootcamp, key=lambda p: (p['record_type']!='index', p['study_date'], p['record_type']!='weekly', p['published'], p['url']))
        require_series_sequence(bootcamp, [slug(p) for p in expected_bootcamp])
        require_series_sequence(by_series('kt cloud Certified Associate', 'article'), [s for _, s in sorted(ordered)])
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
        # Additional ordinal cases reuse the existing isolated fixture site.
        def ordinal_post(slug, order_line, series='["QA Ordinal"]', draft='false'):
            (posts/f'{slug}.md').write_text(
                f'---\ntitle: "{slug}"\ndate: 2020-01-01\ndraft: {draft}\n'
                f'categories: ["기술"]\nseries: {series}\nrecord_type: "article"\n'
                f'study_date: "2019-05-01"\n{order_line}---\n\nOrdinal fixture.\n', encoding='utf-8')
        for slug, n in [('z-first', 1), ('m-second', 2), ('a-tenth', 10)]:
            ordinal_post(slug, f'series_order: {n}\n')
        ordinal_post('hidden-third', 'series_order: 3\n', draft='true')
        ordinal_dest = tmp/'ordinal-output'
        ordinal_data, _, _ = build(exe, fixture, ordinal_dest)
        require_series_sequence([p for p in ordinal_data if 'QA Ordinal' in p['series']], ['z-first', 'm-second', 'a-tenth'])
        require_chain(ordinal_dest, ['z-first', 'm-second', 'a-tenth'])
        require(not (ordinal_dest/'posts/hidden-third/index.html').exists(), 'Draft ordinal leaked')
        home = (ordinal_dest/'index.html').read_text(encoding='utf-8')
        tree_links = re.findall(r'<a\b[^>]*\bclass=(?:"tree-post"|tree-post)(?=\s|>)[^>]*>', home)
        ordinal_links = [tag for tag in tree_links if any(f'/posts/{s}/' in tag for s in ('z-first','m-second','a-tenth'))]
        require(len(ordinal_links)==3 and all(f'/posts/{s}/' in tag for s,tag in zip(('z-first','m-second','a-tenth'),ordinal_links)), 'Tree ordinal order')
        print('PASS: same-date ordinal 1/2/10, tree order and draft exclusion')
        for group, lines in [('duplicate', ['series_order: 1\n','series_order: 1\n']),
                             ('missing', ['series_order: 1\n','']),
                             ('string', ['series_order: "2"\n']),
                             ('zero', ['series_order: 0\n']),
                             ('negative', ['series_order: -1\n']),
                             ('overflow', ['series_order: 1000000000\n'])]:
            for i,line in enumerate(lines):
                ordinal_post(f'bad-{group}-{i}', line, series=f'["QA {group}"]')
        ordinal_post('bad-multi', 'series_order: 1\n', series='["QA multi", "QA other"]')
        rejected = subprocess.run([exe, 'build', '--source', str(fixture), '--destination', str(tmp/'invalid-output'), '--baseURL', BASE, '--environment', 'production', '--panicOnWarning'], capture_output=True, text=True)
        require(rejected.returncode != 0 and 'Invalid series_order group' in rejected.stdout+rejected.stderr, 'Invalid ordinal group not rejected')
        fallback_dest = tmp/'invalid-fallback'
        subprocess.run([exe, 'build', '--source', str(fixture), '--destination', str(fallback_dest), '--baseURL', BASE, '--environment', 'production'], check=True)
        require_chain(fallback_dest, ['bad-duplicate-0', 'bad-duplicate-1'])
        require_chain(fallback_dest, ['bad-missing-0', 'bad-missing-1'])
        require_neighbors((fallback_dest/'posts/bad-multi/index.html').read_text(encoding='utf-8'), [])
        print('PASS: invalid ordinal rejection and deterministic whole-group fallback')
    print('PASS: actual Hugo build and generated-output QA (browser QA separate)')
if __name__=='__main__': main()
