"""Rebuild the static Timeline list in index.html (<ul class="st-fallback">).

Crawlers and readers without JavaScript see this list in place of the chart.
It reads the same data-timeline entries that assets/timeline.js draws, from
index.html and every page linked in the site menu, so it never needs editing by hand.
"""
import pathlib
import re

from bs4 import BeautifulSoup

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / 'index.html'
KINDS = {'work': 'Work', 'research': 'Research', 'education': 'Education', 'build': 'Project', 'other': 'Other'}


def entries(page, href_base):
    doc = BeautifulSoup((ROOT / page).read_text(encoding='utf-8'), 'html.parser')
    for el in doc.select('[data-timeline]'):
        source = doc.find(id=el['data-timeline-date-from']) if el.get('data-timeline-date-from') else el
        first = source.select_one('.muted time') if source else None
        if not first:
            continue
        dates = ' '.join(first.find_parent(class_='muted').get_text(' ', strip=True).strip('() ').split())
        title = el.get('data-title')
        if not title:
            inner = None if re.fullmatch(r'h[1-6]', el.name) else el.find(['strong', 'a'])
            node = BeautifulSoup(str(inner or el), 'html.parser')
            for muted in node.select('.muted'):
                muted.decompose()
            title = ' '.join(node.get_text(' ', strip=True).split())
        anchor = el.get('id') or next((p['id'] for p in el.parents if p.has_attr('id')), '')
        yield {
            'start': first.get('datetime', ''),
            'kind': el.get('data-kind') or KINDS.get(el['data-timeline'], ''),
            'title': title,
            'href': href_base + (f'#{anchor}' if anchor else ''),
            'dates': dates,
        }


index_html = INDEX.read_text(encoding='utf-8')
menu = BeautifulSoup(index_html, 'html.parser').select('.site-pages a[href^="./"]')
pages = list(dict.fromkeys(a['href'][2:] for a in menu if a['href'] not in ('./',) and a['href'].endswith('.html')))
items = list(entries('index.html', '')) + [e for page in pages for e in entries(page, f'./{page}')]
items.sort(key=lambda e: e['start'], reverse=True)
if not items:
    raise SystemExit('No timeline entries found')


def esc(text):
    return text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


lines = [f'<li>{esc(e["kind"])}: <a href="{esc(e["href"])}">{esc(e["title"])}</a> ({esc(e["dates"])})</li>' for e in items]
block = '<ul class="st-fallback">\n' + '\n'.join(lines) + '\n</ul>'
new_html, count = re.subn(r'<ul class="st-fallback">.*?</ul>', lambda _: block, index_html, count=1, flags=re.S)
if count != 1:
    raise SystemExit('index.html has no <ul class="st-fallback"> list')
if new_html != index_html:
    INDEX.write_text(new_html, encoding='utf-8')
print(f'{len(items)} timeline entries')
