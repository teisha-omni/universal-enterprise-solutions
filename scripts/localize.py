"""Run from repository root after editing public/index.html or i18n/*.psv."""
import html
import json
import re
from pathlib import Path

root = Path('public')
site = 'https://universalenterprisesolutions.com'
names = dict(en='English', es='Español', fr='Français', de='Deutsch', pt='Português', zh='简体中文', ja='日本語', ar='العربية')
tags = {k: 'zh-Hans' if k == 'zh' else k for k in names}
paths = {k: '/' if k == 'en' else f'/{k}/' for k in names}
source = json.loads(Path('i18n/source.json').read_text())


def rows(file):
    out = {}
    for line in Path(f'i18n/{file}.psv').read_text().splitlines():
        key, *values = line.split('|')
        assert len(values) == len(names) - 1 and all(values) and key not in out, key
        out[key] = [''] + values
    return out


translations = rows('translations')
assert source.keys() == translations.keys(), source.keys() ^ translations.keys()
ui = rows('ui')
marker = '<!-- languages -->'
template = re.sub(marker + '.*?' + marker, '', (root / 'index.html').read_text(), flags=re.S)
alternates = ''.join(f'<link rel="alternate" hreflang="{tags[k]}" href="{site}{paths[k]}"/>' for k in names)
alternates += f'<link rel="alternate" hreflang="x-default" href="{site}/"/>'
for i, code in enumerate(names):
    head, body = template.split('<body>')
    labels = {k: v[i] for k, v in ui.items()} if i else {}
    if i:
        mapping = {text: translations[key][i] for key, text in source.items()}

        def translate(match):
            text = match[1].strip()
            value = mapping.get(html.unescape(text))
            return match[0].replace(text, html.escape(value)) if value else match[0]

        body = re.sub(r'<option>([^<]+)</option>', r'<option value="\1">\1</option>', body)
        body = re.sub(r'>([^<>]+)<', translate, body)
        for file in ['capture.js', 'capability-statement.pdf', 'ues-emblem.png', 'sitemap.html']:
            body = body.replace(f'"{file}"', '"/' + file.removesuffix('.html') + '"')
        head, schema = head.split('<script type="application/ld+json">')
        head = head.replace('lang="en"', f'lang="{tags[code]}"').replace('"ues-emblem.png"', '"/ues-emblem.png"')
        head = head.replace(f'"{site}/"', f'"{site}{paths[code]}"')
        if code == 'ar':
            head = head.replace('<html lang="ar"', '<html lang="ar" dir="rtl"')
        head = head.replace('en_US', 'en_US es_ES fr_FR de_DE pt_BR zh_CN ja_JP ar_AE'.split()[i])
        head = head.replace(re.search('<title>(.*?)</title>', head)[1], html.escape(labels['title']) + ' | UES')
        head = head.replace(re.search('<meta content="([^"]+)" name="description"', head)[1], html.escape(translations['13'][i]))
        data, tail = schema.split('</script>', 1)
        graph = json.loads(data)
        graph['@graph'].append({'@type': 'WebPage', 'url': site + paths[code], 'inLanguage': tags[code], 'name': labels['title']})
        head += '<script type="application/ld+json">' + json.dumps(graph, ensure_ascii=False) + '</script>' + tail
    links = ''.join(f'<a lang="{tags[k]}" hreflang="{tags[k]}" href="{paths[k]}"' +
                    (' aria-current="page"' if k == code else '') + f'>{name}</a>' for k, name in names.items())
    menu = f'''<details id="languages"><summary aria-label="{code.upper()} {labels.get('language', 'Language')}">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/></svg>{code.upper()} <span aria-hidden="true">▾</span></summary><div>{links}</div></details>'''
    head += marker + alternates + '<link rel="stylesheet" href="/languages.css"/><script defer src="/languages.js"></script>' + marker
    head = head.replace('</head>', '') + '</head>'
    body = body.replace('</nav>', '</nav>' + marker + menu + marker, 1)
    attrs = ' data-labels="' + html.escape(json.dumps(labels, ensure_ascii=False)) + '"' if i else ''
    folder = root / paths[code].strip('/')
    folder.mkdir(exist_ok=True)
    if i:
        body = body.replace('href="/sitemap"', f'href="/{code}/sitemap"')
    (folder / 'index.html').write_text(head + '<body' + attrs + '>' + body)

    page = re.sub(marker + '.*?' + marker, '', (root / 'sitemap.html').read_text(), flags=re.S)
    if i:
        page = page.replace('<html lang="en">', f'<html lang="{tags[code]}"' + (' dir="rtl">' if code == 'ar' else '>'))
        page = page.replace('<body>', '<body' + attrs + '>').replace('Site Map', translations['128'][i])
        page = page.replace(site + '/sitemap', site + paths[code] + 'sitemap')
        page = re.sub('<meta name="description"[^>]*>', '', page)
        page = page.replace('href="/"', f'href="{paths[code]}"')
        page = page.replace('href="capability-statement.pdf"', 'href="/capability-statement.pdf"')
        page = page.replace('Download Capability Statement', translations['32'][i])
        home = ['Inicio', 'Accueil', 'Startseite', 'Início', '首页', 'ホーム', 'الرئيسية'][i-1]
        for fragment, key in zip(['home','experience','expertise','markets','contracting','contact'],
                                 [None,'18','28','51','62','7']):
            label = translations[key][i].split(' / ')[-1] if key else home
            page = re.sub(f'href="/#{fragment}">[^<]+', f'href="{paths[code]}#{fragment}">{html.escape(label)}', page)
    choices = menu
    for path in paths.values():
        choices = choices.replace(f'href="{path}"', f'href="{path}sitemap"')
    extras = '<link rel="stylesheet" href="/languages.css"/><script defer src="/languages.js"></script>'
    page = page.replace('</head>', marker + extras + marker + '</head>')
    page = page.replace('<h1>', marker + choices + marker + '<h1>')
    (folder / 'sitemap.html').write_text(page)
