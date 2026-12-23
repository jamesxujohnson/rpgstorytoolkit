#!/bin/bash
# Put the road version of evenrift.com live (out-road/index.html + its art in /road/). Run on James's Mac, inside a clean
# clone of rpgst_main. James said go on 23 Dec 2026. Nothing on the server is deleted. The art goes first, under new
# names, so the current page keeps working until the last step swaps index.html.
#   bash go-live-road.sh        pre-flight only, uploads nothing
#   bash go-live-road.sh go     does it
set -eu
cd "$(dirname "$0")"
H=sg-evenrift
R=www/evenrift.com/public_html
KEY=646628b74f024c5af1c2ef2606d9532a
# the page before the road (out/index.html), then every road page that has been live. Add the live sha before the next change.
BASES="e6a070b9722d8aec2b7e0ea156993a1ad35792ed07248d072df22569aca21eba e67d91490fb9cdc8fa5d64b03e9236853dbe7e07391b8cfe550745eb0ecc5b56"
BK=site-backups/evenrift-$(date +%Y%m%d-%H%M%S)-road
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }

grep -q 'data-art="/road/"' out-road/index.html || { echo "STOP: out-road/index.html isn't the road page"; exit 1; }
grep -q 'content="noindex"' out-road/index.html && { echo "STOP: that's the preview copy"; exit 1; }
printf '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://evenrift.com/</loc>\n    <lastmod>%s</lastmod>\n  </url>\n</urlset>\n' "$(date +%Y-%m-%d)" > "$T/sitemap.xml"
NEW=$(sha out-road/index.html); MAP=$(sha "$T/sitemap.xml")
(cd road/art && shasum -a 256 *.png) > "$T/art.sha"

echo "1/6 Pre-flight"
LIVE=$(ssh $H "sha256sum $R/index.html | cut -d' ' -f1")
[ "$LIVE" = "$NEW" ] && { echo "   the road page is already live"; exit 0; }
case " $BASES " in *" $LIVE "*) echo "   live index.html is the version we expect";; *) echo "STOP: live index.html is $LIVE, not a known version. Nothing uploaded."; exit 1;; esac
ssh $H "cd $R && if [ -d road ]; then cd road && sha256sum *.png 2>/dev/null; fi; true" > "$T/have.sha"
while read -r s f; do
  h=$(awk -v f="$f" '$2==f{print $1}' "$T/have.sha")
  [ -z "$h" ] || [ "$h" = "$s" ] || { echo "STOP: /road/$f is on the server with different content (images are cached for a year: use a new name)"; exit 1; }
done < "$T/art.sha"
for f in fonts/inter-latin.woff2 fonts/pixelify-sans-latin.woff2 img/james.jpg; do
  [ "$(ssh $H "sha256sum $R/$f | cut -d' ' -f1")" = "$(sha assets/$f)" ] || { echo "STOP: $f isn't on the server as expected"; exit 1; }
done
echo "   security headers now: $(curl -sI https://evenrift.com/ | tr -d '\r' | grep -i '^content-security-policy' || echo 'no content-security-policy')"
[ "${1:-}" = go ] || { echo "Pre-flight OK. Nothing uploaded. Run again with: go"; exit 0; }

echo "2/6 Backup"
ssh $H "mkdir -p ~/$BK && cp -p $R/index.html $R/sitemap.xml ~/$BK/ && ls -l ~/$BK/"

echo "3/6 Art"
ssh $H "mkdir -p $R/road ~/$BK/new"
scp -q road/art/*.png "$H:$BK/new/"
ssh $H "cd ~/$BK/new && sha256sum -c --quiet -" < "$T/art.sha"
ssh $H "cp ~/$BK/new/*.png $R/road/ && cd $R/road && sha256sum -c --quiet -" < "$T/art.sha"
echo "   $(wc -l < "$T/art.sha" | tr -d ' ') pictures in /road/"
while read -r s f; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/road/$f"); [ "$c" = 200 ] || { echo "STOP: /road/$f answers $c. The page wasn't changed."; exit 1; }
done < "$T/art.sha"

echo "4/6 Page"
scp -q out-road/index.html "$H:$R/index.html.new"
scp -q "$T/sitemap.xml" "$H:$R/sitemap.xml.new"
ssh $H "cd $R && [ \$(sha256sum index.html.new | cut -d' ' -f1) = $NEW ] && [ \$(sha256sum sitemap.xml.new | cut -d' ' -f1) = $MAP ] && mv index.html.new index.html && mv sitemap.xml.new sitemap.xml && echo '   moved into place'"
UNDO="ssh $H \"cp -p ~/$BK/index.html ~/$BK/sitemap.xml $R/ && site-tools-client domain-all update id=1 flush_cache=1\""

echo "5/6 Flush cache + check"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   cache flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
for u in "https://evenrift.com/?cb=$(date +%s)" "https://evenrift.com/"; do
  [ "$(curl -fsS "$u" | shasum -a 256 | cut -d' ' -f1)" = "$NEW" ] && echo "   $u serves the road page" || echo "   PROBLEM: $u doesn't serve exactly the new page"
done
echo "6/6 IndexNow"
echo "   $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=https%3A%2F%2Fevenrift.com%2F&key=$KEY")"
echo "DONE $NEW"
echo "Undo: $UNDO"
