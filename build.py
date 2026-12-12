#!/usr/bin/env python3
"""Builds index.html from index.src.html. Run after changing anything: python3 build.py
It stamps the version (build time in UTC and a fingerprint of the files) and the ?v= on lol.js and rail.js, so
browsers never keep an old copy. The version shows on System Health and Help."""
import hashlib, datetime, pathlib
here = pathlib.Path(__file__).parent
fp = hashlib.sha256(b''.join((here / f).read_bytes() for f in ['index.src.html', 'lol.js', 'rail.js'])).hexdigest()[:8]
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
import re, base64
html = (here / 'index.src.html').read_text().replace('__V__', fp).replace('__BUILD__', f'{stamp} · {fp}')
# fingerprints of every inline script, for the page safety list (Content-Security-Policy)
inline = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>', html)
hashes = ' '.join("'sha256-" + base64.b64encode(hashlib.sha256(x.encode()).digest()).decode() + "'" for x in inline)
(here / 'index.html').write_text(html.replace('__CSP__', hashes))
print('built', stamp, fp)
