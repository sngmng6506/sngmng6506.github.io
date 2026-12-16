"""Refresh assets/posts.json with publish dates from Research Notes (Tistory) and Engineering Notes (velog).

Tistory: every post in the sitemap; the publish date comes from each post's
article:published_time meta tag, fetched once and then kept.
velog: the RSS feed, merged into what is already stored.
"""
import datetime as dt
import email.utils
import html
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

TISTORY = 'https://lifes-ng.tistory.com'
VELOG_RSS = 'https://v2.velog.io/rss/sngmng6506'
OUT = pathlib.Path('assets/posts.json')
KST = dt.timezone(dt.timedelta(hours=9))
UA = {'User-Agent': 'sngmng6506.github.io posts snapshot (+https://sngmng6506.github.io/)'}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as res:
        return res.read().decode('utf-8', 'replace')


def meta(page, prop):
    for pattern in (
        rf'<meta[^>]+property="{re.escape(prop)}"[^>]+content="([^"]*)"',
        rf'<meta[^>]+content="([^"]*)"[^>]+property="{re.escape(prop)}"',
    ):
        m = re.search(pattern, page)
        if m:
            return html.unescape(m.group(1)).strip()
    return None


def kst(value):
    return dt.datetime.fromisoformat(value).astimezone(KST).isoformat()


old = json.loads(OUT.read_text(encoding='utf-8'))['posts'] if OUT.exists() else []
known = {p['url']: p for p in old}

# Tistory: the sitemap lists every public post; posts no longer there are dropped.
sitemap = get(f'{TISTORY}/sitemap.xml')
urls = sorted(set(re.findall(rf'<loc>({re.escape(TISTORY)}/\d+)</loc>', sitemap)), key=lambda u: int(u.rsplit('/', 1)[1]))
if not urls:
    raise SystemExit('Tistory sitemap listed no posts')
tistory = []
for url in urls:
    post = known.get(url)
    if not post:
        page = get(url)
        published, title = meta(page, 'article:published_time'), meta(page, 'og:title')
        if not published or not title:
            print(f'skip {url}: no publish date or title')
            continue
        post = {'source': 'tistory', 'url': url, 'title': title, 'date': kst(published)}
        time.sleep(0.5)
    tistory.append(post)

# velog: the feed holds only recent posts, so merge it into what is stored.
velog = {urllib.parse.unquote(p['url']): p for p in old if p['source'] == 'velog'}
for item in ET.fromstring(get(VELOG_RSS)).iter('item'):
    url, title, date = item.findtext('link'), item.findtext('title'), item.findtext('pubDate')
    if url and title and date:
        velog[urllib.parse.unquote(url.strip())] = {'source': 'velog', 'url': url.strip(), 'title': title.strip(),
                              'date': email.utils.parsedate_to_datetime(date).astimezone(KST).isoformat()}

posts = sorted(tistory + list(velog.values()), key=lambda p: p['date'], reverse=True)
if len(posts) < len(old) // 2:
    raise SystemExit(f'Post count fell from {len(old)} to {len(posts)}; keeping the old snapshot')
for p in posts:
    dt.datetime.fromisoformat(p['date'])
    if p['source'] not in ('tistory', 'velog') or not p['url'].startswith('https://'):
        raise SystemExit(f'Invalid post record: {p}')
OUT.write_text(json.dumps({'posts': posts}, ensure_ascii=False, indent=0) + '\n', encoding='utf-8')
print(f'{len(posts)} posts ({len(tistory)} Tistory, {len(velog)} velog)')
