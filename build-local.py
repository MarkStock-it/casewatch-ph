#!/usr/bin/env python3
"""Build CaseWatch-PH.html: one self-contained local file (inline CSS and JS)."""
import re
import pathlib

root = pathlib.Path(__file__).resolve().parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'fonts.css').read_text(encoding='utf-8') + '\n' + (root / 'styles.css').read_text(encoding='utf-8')
js = '\n'.join((root / 'js' / name).read_text(encoding='utf-8') for name in ['util.js', 'store.js', 'app.js'])

if '</script' in js.lower():
    raise SystemExit('JS contains a </script sequence; cannot inline safely.')

new_csp = (
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
    'script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; '
    'connect-src \'none\'; font-src data:; object-src \'none\'; base-uri \'none\'; '
    'form-action \'none\'">'
)
html, n = re.subn(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">', new_csp, html, count=1)
if n != 1:
    raise SystemExit('CSP meta tag not found')

link = '<link rel="stylesheet" href="fonts.css?v=0.4">\n<link rel="stylesheet" href="styles.css?v=0.4">'
if link not in html:
    raise SystemExit('Stylesheet link not found')
html = html.replace(link, '<style>\n' + css + '\n</style>')

scripts = (
    '<script src="js/util.js?v=0.4" defer></script>\n'
    '<script src="js/store.js?v=0.4" defer></script>\n'
    '<script src="js/app.js?v=0.4" defer></script>'
)
if scripts not in html:
    raise SystemExit('Script tags not found')
html = html.replace(scripts, '<script>\n' + js + '\n</script>')

html = html.replace('<span>Lawyer workflow · prototype</span>', '<span>Lawyer workflow · local file</span>')
html = html.replace('<p><strong>Prototype v0.4</strong></p>', '<p><strong>Prototype v0.4 · Local file</strong></p>')

out = root / 'CaseWatch-PH.html'
out.write_text(html, encoding='utf-8')
print('Built', out.name, '-', len(html), 'bytes')
