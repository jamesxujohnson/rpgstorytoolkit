#!/usr/bin/env python3
"""evenrift.com sitemap.xml: today's lastmod for the home page, add the privacy page."""
import re, sys
src, dst, privacy_url = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(src, encoding='utf-8').read()
if privacy_url in s: sys.exit('already has privacy')
n = len(re.findall(r'<lastmod>[^<]*</lastmod>', s))
if n != 1: sys.exit('expected one lastmod, found %d' % n)
s = re.sub(r'<lastmod>[^<]*</lastmod>', '<lastmod>2026-12-13</lastmod>', s)
s = s.replace('</urlset>', '  <url>\n    <loc>%s</loc>\n    <lastmod>2026-12-13</lastmod>\n  </url>\n</urlset>' % privacy_url)
open(dst, 'w', encoding='utf-8').write(s)
print(s)
