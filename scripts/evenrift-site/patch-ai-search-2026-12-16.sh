#!/bin/zsh
# evenrift.com: make the site easier for AI chatbots / search to describe and recommend (16 Dec 2026).
#  - index.html: richer VideoGame structured data (genre, keywords, Evenra/jeep line). Only the JSON-LD changes;
#    nothing visible. Result must equal scripts/evenrift-site/out/index.html (sha ec27f03c...).
#  - robots.txt: names the AI *search / assistant* crawlers as allowed (training crawlers: left as they are, James's call).
#  - llms.txt: adds a "Genre and status" section.
#  - .htaccess: 301s the old WordPress URLs that search engines still list (/blog/, /category/..., two old posts) to the
#    home page, ONLY if they return 404 today. Rolls itself back if the home page stops returning 200.
# Standing approval: James approved (project instructions, 7 Dec 2026) uploading fixes to evenrift.com over SSH without asking first.
set -eu
H=sg-evenrift; R=www/evenrift.com/public_html; KEY=646628b74f024c5af1c2ef2606d9532a
TS=$(date +%Y%m%d-%H%M); TODAY=$(date +%Y-%m-%d); BK=site-backups/evenrift-$TS-ai-search
W=$(mktemp -d /tmp/evenrift-ai-search.XXXX); cd $W
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
echo "1/8 Download live files"
for f in index.html robots.txt llms.txt sitemap.xml .htaccess; do scp -q "$H:$R/$f" "$f.live" 2>/dev/null && echo "   $f $(sha $f.live)" || echo "   $f missing"; done
[ -f index.html.live ] || { echo "STOP: no index.html"; exit 1; }
echo "2/8 Which old URLs are 404 now"
OLD404=""
for p in /blog/ /category/thought/ /why-im-making-my-first-game-solo/ /yoshida-naokis-secret-formula-to-saving-a-failed-product/; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com$p"); echo "   $p -> $c"; [ "$c" = 404 ] && OLD404="$OLD404 $p"
done
echo "3/8 Patch locally"
OB='PHNjcmlwdCB0eXBlPSJhcHBsaWNhdGlvbi9sZCtqc29uIj4KewogICJAY29udGV4dCI6ICJodHRwczovL3NjaGVtYS5vcmciLAogICJAdHlwZSI6ICJWaWRlb0dhbWUiLAogICJuYW1lIjogIkV2ZW5yaWZ0IiwKICAidXJsIjogImh0dHBzOi8vZXZlbnJpZnQuY29tLyIsCiAgImRlc2NyaXB0aW9uIjogIkEgaGFuZC1hbmltYXRlZCwgbmFycmF0aXZlLWRyaXZlbiBwaXhlbCBzaWRlc2Nyb2xsZXIgUlBHIGJ5IHNvbG8gaW5kaWUgZGV2ZWxvcGVyIEphbWVzIFh1LUpvaG5zb24uIiwKICAiaW1hZ2UiOiAiaHR0cHM6Ly9ldmVucmlmdC5jb20vb2ctaW1hZ2UuanBnIiwKICAiZ2VucmUiOiBbCiAgICAiUlBHIiwKICAgICJTaWRlc2Nyb2xsZXIiLAogICAgIlBpeGVsIGFydCIKICBdLAogICJnYW1lUGxhdGZvcm0iOiAiUEMiLAogICJhdXRob3IiOiB7CiAgICAiQHR5cGUiOiAiUGVyc29uIiwKICAgICJuYW1lIjogIkphbWVzIFh1LUpvaG5zb24iLAogICAgInVybCI6ICJodHRwczovL2phbWVzeHVqb2huc29uLmNvbS8iCiAgfSwKICAicHVibGlzaGVyIjogewogICAgIkB0eXBlIjogIlBlcnNvbiIsCiAgICAibmFtZSI6ICJKYW1lcyBYdS1Kb2huc29uIiwKICAgICJ1cmwiOiAiaHR0cHM6Ly9qYW1lc3h1am9obnNvbi5jb20vIgogIH0sCiAgImluTGFuZ3VhZ2UiOiAiZW4iLAogICJzYW1lQXMiOiBbCiAgICAiaHR0cHM6Ly93d3cueW91dHViZS5jb20vY2hhbm5lbC9VQ2lUS2QybEtkRGVQUlNrQ0k1cTd6bUEiLAogICAgImh0dHBzOi8vd3d3Lmluc3RhZ3JhbS5jb20vZXZlbnJpZnQiLAogICAgImh0dHBzOi8vcmVkZGl0LmNvbS9yL2V2ZW5yaWZ0IiwKICAgICJodHRwczovL2V2ZW5yaWZ0LnN1YnN0YWNrLmNvbS8iLAogICAgImh0dHBzOi8vZGlzY29yZC5nZy9oYjd0NEJrWm05IgogIF0KfQo8L3NjcmlwdD4=' NB='PHNjcmlwdCB0eXBlPSJhcHBsaWNhdGlvbi9sZCtqc29uIj4KewogICJAY29udGV4dCI6ICJodHRwczovL3NjaGVtYS5vcmciLAogICJAdHlwZSI6ICJWaWRlb0dhbWUiLAogICJuYW1lIjogIkV2ZW5yaWZ0IiwKICAidXJsIjogImh0dHBzOi8vZXZlbnJpZnQuY29tLyIsCiAgImRlc2NyaXB0aW9uIjogIkFuIHVwY29taW5nIGhhbmQtYW5pbWF0ZWQsIG5hcnJhdGl2ZS1kcml2ZW4gcGl4ZWwgYXJ0IHNpZGVzY3JvbGxlciBSUEcgYnkgc29sbyBpbmRpZSBkZXZlbG9wZXIgSmFtZXMgWHUtSm9obnNvbi4gVGhyZWUgc2libGluZ3MgdHJhdmVsIHRoZSBmYW50YXN5IHdvcmxkIG9mIEV2ZW5yYSBpbiBhbiBvbGQgamVlcC4gSW4gZGV2ZWxvcG1lbnQgZm9yIFBDLCBtYWRlIGluIEdvZG90LCB3aXRoIG5vIEFJIGFydC4iLAogICJpbWFnZSI6ICJodHRwczovL2V2ZW5yaWZ0LmNvbS9vZy1pbWFnZS5qcGciLAogICJnZW5yZSI6IFsKICAgICJSb2xlLXBsYXlpbmcgZ2FtZSIsCiAgICAiQWR2ZW50dXJlIiwKICAgICJTaWRlLXNjcm9sbGVyIiwKICAgICJQaXhlbCBhcnQiLAogICAgIkZhbnRhc3kiLAogICAgIlN0b3J5IHJpY2giCiAgXSwKICAia2V5d29yZHMiOiAidXBjb21pbmcgcGl4ZWwgUlBHLCBpbmRpZSBSUEcsIG5hcnJhdGl2ZSBSUEcsIHN0b3J5LWRyaXZlbiBSUEcsIHBpeGVsIGFydCBzaWRlc2Nyb2xsZXIsIGhhbmQtYW5pbWF0ZWQgcGl4ZWwgYXJ0LCBmYW50YXN5IHJvYWQgdHJpcCwgc2libGluZ3MsIHNvbG8gZGV2ZWxvcGVyLCBHb2RvdCwgbm8gQUkgYXJ0IiwKICAiZ2FtZVBsYXRmb3JtIjogIlBDIiwKICAiYXBwbGljYXRpb25DYXRlZ29yeSI6ICJHYW1lIiwKICAiYXV0aG9yIjogewogICAgIkB0eXBlIjogIlBlcnNvbiIsCiAgICAibmFtZSI6ICJKYW1lcyBYdS1Kb2huc29uIiwKICAgICJ1cmwiOiAiaHR0cHM6Ly9qYW1lc3h1am9obnNvbi5jb20vIgogIH0sCiAgInB1Ymxpc2hlciI6IHsKICAgICJAdHlwZSI6ICJQZXJzb24iLAogICAgIm5hbWUiOiAiSmFtZXMgWHUtSm9obnNvbiIsCiAgICAidXJsIjogImh0dHBzOi8vamFtZXN4dWpvaG5zb24uY29tLyIKICB9LAogICJpbkxhbmd1YWdlIjogImVuIiwKICAic2FtZUFzIjogWwogICAgImh0dHBzOi8vd3d3LnlvdXR1YmUuY29tL2NoYW5uZWwvVUNpVEtkMmxLZERlUFJTa0NJNXE3em1BIiwKICAgICJodHRwczovL3d3dy5pbnN0YWdyYW0uY29tL2V2ZW5yaWZ0IiwKICAgICJodHRwczovL3JlZGRpdC5jb20vci9ldmVucmlmdCIsCiAgICAiaHR0cHM6Ly9ldmVucmlmdC5zdWJzdGFjay5jb20vIiwKICAgICJodHRwczovL2Rpc2NvcmQuZ2cvaGI3dDRCa1ptOSIKICBdCn0KPC9zY3JpcHQ+' TODAY=$TODAY OLD404="$OLD404" python3 - <<'PY'
import base64, os, re, sys, hashlib
ob = base64.b64decode(os.environ['OB']).decode(); nb = base64.b64decode(os.environ['NB']).decode()
s = open('index.html.live', encoding='utf-8').read()
if s.count(ob) != 1: sys.exit("STOP: index.html's VideoGame block isn't the expected one. Nothing uploaded.")
s = s.replace(ob, nb); open('index.html', 'w', encoding='utf-8', newline='').write(s)
print("   index.html patched, sha", hashlib.sha256(s.encode()).hexdigest()[:8], "(ec27f03c if live was the 16 Dec build)")
if os.path.exists('robots.txt.live'):
    r = open('robots.txt.live', encoding='utf-8').read()
    if 'OAI-SearchBot' not in r:
        blk = ("\n# AI search and assistant crawlers are welcome (people asking an AI about upcoming pixel RPGs).\n"
               + "".join("User-agent: %s\n" % a for a in ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User",
                 "PerplexityBot", "Perplexity-User", "Bingbot", "Applebot", "DuckAssistBot", "MistralAI-User"]) + "Allow: /\n")
        r = r.replace("\nSitemap:", blk + "\nSitemap:", 1) if "\nSitemap:" in r else r.rstrip("\n") + "\n" + blk
        open('robots.txt', 'w', encoding='utf-8', newline='').write(r); print("   robots.txt: AI search crawlers named")
if os.path.exists('llms.txt.live'):
    t = open('llms.txt.live', encoding='utf-8').read()
    if '## Genre and status' not in t:
        t = t.rstrip("\n") + ("\n\n## Genre and status\n\n"
            "- Genre: narrative pixel art RPG; hand-animated 2D sidescroller; fantasy road trip; story-driven indie RPG.\n"
            "- Status (December 2026): upcoming, in development for PC, no release date yet. A Steam page is planned; "
            "the wishlist link will be on https://evenrift.com/ as soon as it exists.\n"
            "- Fits questions like: \"upcoming pixel RPG\", \"upcoming indie RPG with a story\", \"hand-drawn pixel art sidescroller\", "
            "\"indie games made without AI art\", \"games made in Godot by a solo developer\".\n"
            "- Follow: newsletter https://evenrift.substack.com/ (release news goes there first)\n")
        open('llms.txt', 'w', encoding='utf-8', newline='').write(t); print("   llms.txt: genre section added")
old = os.environ['OLD404'].split()
if old:
    h = open('.htaccess.live', encoding='utf-8').read() if os.path.exists('.htaccess.live') else ''
    if 'old-wordpress-urls' not in h:
        lines = ["", "# BEGIN old-wordpress-urls (16 Dec 2026): pages from the old WordPress site that search engines still list"]
        for p in old:
            pat = '^/category/' if p.startswith('/category/') else '^' + p.rstrip('/') + '/?$'
            lines.append("RedirectMatch 301 %s https://evenrift.com/" % pat)
        lines.append("# END old-wordpress-urls")
        open('.htaccess', 'w', encoding='utf-8', newline='').write(h.rstrip("\n") + "\n" + "\n".join(lines) + "\n")
        print("   .htaccess: redirects for", " ".join(old))
m = open('sitemap.xml.live', encoding='utf-8').read() if os.path.exists('sitemap.xml.live') else ''
m2, k = re.subn(r'(<loc>https://evenrift\.com/</loc>\s*<lastmod>)[0-9-]+(</lastmod>)', r'\g<1>' + os.environ['TODAY'] + r'\g<2>', m)
if k == 1 and m2 != m: open('sitemap.xml', 'w', encoding='utf-8', newline='').write(m2); print("   sitemap.xml lastmod ->", os.environ['TODAY'])
PY
FILES=(index.html); for f in robots.txt llms.txt .htaccess sitemap.xml; do [ -f $f ] && FILES+=($f); done
echo "   files to upload: ${FILES[*]}"; [ -f .htaccess ] && { echo "   .htaccess block:"; sed -n '/BEGIN old-wordpress-urls/,/END old-wordpress-urls/p' .htaccess | sed 's/^/     /'; }
echo "4/8 Backup to ~/$BK"
ssh $H "mkdir -p ~/$BK && cd $R && for f in ${FILES[*]}; do [ -f \$f ] && cp -p \$f ~/$BK/; done; ls -la ~/$BK/"
echo "5/8 Upload (.new + mv, SHA checked)"
for f in $FILES; do
  want=$(sha $f); scp -q $f "$H:$R/$f.new"
  ssh $H "cd $R && [ \$(sha256sum $f.new | cut -d' ' -f1) = $want ] && mv $f.new $f" && echo "   $f live, sha $want" || { echo "STOP: $f upload check failed"; exit 1; }
done
echo "6/8 Flush cache"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
echo "7/8 Verify"
HOME_CODE=$(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/?cb=$(date +%s)")
echo "   home page -> $HOME_CODE (want 200)"
if [ "$HOME_CODE" != 200 ] && [ -f .htaccess ]; then
  echo "   home page broke: restoring .htaccess"
  if [ -f .htaccess.live ]; then ssh $H "cp -p ~/$BK/.htaccess $R/.htaccess"; else ssh $H "rm -f $R/.htaccess"; fi
  ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || true
  echo "   home page now -> $(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/?cb=$(date +%s)")"
fi
echo "   VideoGame keywords on page -> $(curl -fsS "https://evenrift.com/" | grep -c 'fantasy road trip' || true) (want 1)"
echo "   llms.txt genre section -> $(curl -fsS "https://evenrift.com/llms.txt?cb=$(date +%s)" | grep -c 'Genre and status' || true) (want 1)"
echo "   robots.txt OAI-SearchBot -> $(curl -fsS "https://evenrift.com/robots.txt?cb=$(date +%s)" | grep -c 'OAI-SearchBot' || true) (want 1)"
for p in ${=OLD404}; do echo "   $p -> $(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "https://evenrift.com$p")"; done
echo "8/8 IndexNow"
echo "   https://evenrift.com/ -> $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=https%3A%2F%2Fevenrift.com%2F&key=$KEY")"
echo "DONE. Undo: ssh $H \"cp -p ~/$BK/* $R/ && site-tools-client domain-all update id=1 flush_cache=1\""
rm -rf $W
