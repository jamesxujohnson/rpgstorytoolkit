#!/bin/bash
# Put the road version of evenrift.com live: the English page, a page per language (/zh/, /es/, ...), sitemap.xml, robots.txt,
# llms.txt, the heading fonts and the art in /road/. Run on James's Mac, inside a clean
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
BASES="cedd5664d0784705dece2b55d902e1d4b2556907ae99a054366c99d66a122d0e 1c0321ea656cfa66cc5b8b07ed8810799bdf3a926587d8072f2ccc323471aa64 0ece926cf03ccb6aba100ed06dc19e0d37b37aaefa95eeff833f26a24cabc7bd f73be91b9d6a3c8df20215758fb89c425c9c9a855fa01997348ed9d0d01aa268 ce983d78e69a42e327021128b6be8cc63635147419f2854491d482d15e43e557 711cea55fd00d145f55831e7675d99207d512b016e17f7a3f13b0b132be41355 e6a070b9722d8aec2b7e0ea156993a1ad35792ed07248d072df22569aca21eba e67d91490fb9cdc8fa5d64b03e9236853dbe7e07391b8cfe550745eb0ecc5b56"
BK=site-backups/evenrift-$(date +%Y%m%d-%H%M%S)-road
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
LANGS="zh es de pt-br hi ar ja"   # /pt is the Patreon short link
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }

grep -q 'data-art="/road/"' out-road/index.html || { echo "STOP: out-road/index.html isn't the road page"; exit 1; }
grep -q 'content="noindex"' out-road/index.html && { echo "STOP: that's the preview copy"; exit 1; }
# everything except the art, laid out as it goes on the server
mkdir -p "$T/site/fonts"; cp out-road/index.html server/robots.txt server/llms.txt "$T/site/"; cp assets/fonts/pixel-*.woff2 "$T/site/fonts/"
for l in $LANGS; do grep -q "rel=\"canonical\" href=\"https://evenrift.com/$l/\"" "out-road/$l/index.html" || { echo "STOP: out-road/$l isn't built"; exit 1; }; mkdir "$T/site/$l"; cp "out-road/$l/index.html" "$T/site/$l/"; done
sed "s/TODAY/$(date +%Y-%m-%d)/" out-road/sitemap.xml > "$T/site/sitemap.xml"
(cd "$T/site" && find . -type f | sed 's|^\./||' | sort | xargs shasum -a 256) > "$T/site.sha"
NEW=$(sha out-road/index.html)
(cd road/art && shasum -a 256 *.png) > "$T/art.sha"

echo "1/6 Pre-flight"
for l in $LANGS; do   # a short link in .htaccess can swallow a language folder (it happened to /pt/ on 24 Dec 2026)
  t=$(curl -s -o /dev/null -w '%{redirect_url}' "https://evenrift.com/$l/?cb=$RANDOM$RANDOM"); [ -z "$t" ] || { echo "STOP: /$l/ is a short link to $t"; exit 1; }
done
LIVE=$(ssh $H "sha256sum $R/index.html | cut -d' ' -f1")
case " $BASES $NEW " in *" $LIVE "*) echo "   live index.html is the version we expect";; *) echo "STOP: live index.html is $LIVE, not a known version. Nothing uploaded."; exit 1;; esac
ssh $H "cd $R && if [ -d road ]; then cd road && sha256sum *.png 2>/dev/null; fi; true" > "$T/have.sha"
while read -r s f; do
  h=$(awk -v f="$f" '$2==f{print $1}' "$T/have.sha")
  [ -z "$h" ] || [ "$h" = "$s" ] || { echo "STOP: /road/$f is on the server with different content (images are cached for a year: use a new name)"; exit 1; }
done < "$T/art.sha"
for f in fonts/inter-latin.woff2 fonts/pixelify-sans-latin.woff2 img/james.jpg; do
  [ "$(ssh $H "sha256sum $R/$f | cut -d' ' -f1")" = "$(sha assets/$f)" ] || { echo "STOP: $f isn't on the server as expected"; exit 1; }
done
# robots.txt and llms.txt: nothing that is live now may get lost (a line changed on the server only has to come into server/ first)
for f in robots.txt llms.txt; do
  ssh $H "cat $R/$f" | tr -d '\r' | grep -v '^ *$' | grep -vxF -f "server/$f" -f server/retired-lines.txt > "$T/lost" || true
  [ ! -s "$T/lost" ] || { echo "STOP: the live $f has lines that server/$f doesn't:"; cat "$T/lost"; exit 1; }
done
ssh $H "cd $R && ls -d $LANGS 2>/dev/null; true" | tr '\n' ' ' | sed 's/^/   language folders there now: /'; echo
echo "   www: $(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' https://www.evenrift.com/)  http: $(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' http://evenrift.com/)"
# .htaccess: everything that is there stays, only our own block of security headers is added or renewed
ssh $H "cat $R/.htaccess 2>/dev/null; true" > "$T/htaccess.live"
{ sed '/^# BEGIN security-headers/,/^# END security-headers/d' "$T/htaccess.live" | awk 1; cat htaccess-block.txt; } > "$T/htaccess"
echo "   .htaccess: $(wc -l < "$T/htaccess.live" | tr -d ' ') lines now, $(wc -l < "$T/htaccess" | tr -d ' ') after"
grep -niE 'content-security-policy|strict-transport|x-frame' "$T/htaccess.live" | cut -c1-90 || true
[ "${1:-}" = go ] || { echo "Pre-flight OK. Nothing uploaded. Run again with: go"; exit 0; }

echo "2/6 Backup"
ssh $H "mkdir -p ~/$BK && cd $R && cp -p index.html sitemap.xml robots.txt llms.txt ~/$BK/ && for l in $LANGS; do [ ! -d \$l ] || cp -Rp \$l ~/$BK/; done && cd ~ && { [ ! -f $R/.htaccess ] || cp -p $R/.htaccess ~/$BK/; } && ls -lA ~/$BK/"

echo "3/6 Art"
ssh $H "mkdir -p $R/road ~/$BK-new"
scp -q road/art/*.png "$H:$BK-new/"
ssh $H "cd ~/$BK-new && sha256sum -c --quiet -" < "$T/art.sha"
ssh $H "cp ~/$BK-new/*.png $R/road/ && cd $R/road && sha256sum -c --quiet -" < "$T/art.sha"
echo "   $(wc -l < "$T/art.sha" | tr -d ' ') pictures in /road/"
while read -r s f; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/road/$f"); [ "$c" = 200 ] || { echo "STOP: /road/$f answers $c. The page wasn't changed."; exit 1; }
done < "$T/art.sha"

echo "4/6 Page"
scp -qr "$T/site" "$H:$BK-new/"
ssh $H "cd ~/$BK-new/site && sha256sum -c --quiet -" < "$T/site.sha"
# languages and fonts first, then the files that point to them, the home page last. Each file is swapped in whole.
ssh $H "set -e; cd ~/$BK-new/site; put() { mkdir -p ~/$R/\$(dirname \$1); cp \$1 ~/$R/\$1.new; mv ~/$R/\$1.new ~/$R/\$1; }; for f in fonts/*; do put \$f; done; for l in $LANGS; do put \$l/index.html; done; for f in robots.txt llms.txt sitemap.xml index.html; do put \$f; done; echo '   moved into place'"
ssh $H "cd $R && sha256sum -c --quiet -" < "$T/site.sha"
if ! cmp -s "$T/htaccess" "$T/htaccess.live"; then
  scp -q "$T/htaccess" "$H:$R/.htaccess.new"; ssh $H "cd $R && mv .htaccess.new .htaccess"; sleep 2
  c=$(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/?cb=$RANDOM$RANDOM")
  if [ "$c" != 200 ]; then
    ssh $H "cd $R && if [ -f ~/$BK/.htaccess ]; then cp -p ~/$BK/.htaccess .htaccess; else mv .htaccess ~/$BK/htaccess.broken; fi"
    echo "   PROBLEM: the site answered $c with the security headers, so .htaccess is back as it was"
  else echo "   security headers in place"; fi
fi
UNDO="ssh $H \"cp -Rp ~/$BK/. $R/ && site-tools-client domain-all update id=1 flush_cache=1\""

echo "5/6 Flush cache + check"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   cache flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
while read -r s f; do
  p=${f%index.html}
  for u in "https://evenrift.com/$p?cb=$RANDOM$RANDOM" "https://evenrift.com/$p"; do
    [ "$(curl -fsS "$u" | shasum -a 256 | cut -d' ' -f1)" = "$s" ] && echo "   ok $u" || echo "   PROBLEM: $u doesn't serve exactly the new file"
  done
done < "$T/site.sha"
curl -sI "https://evenrift.com/?cb=$(date +%s)" | tr -d '\r' | grep -iE '^(content-security|strict-transport|x-content|x-frame|referrer|permissions)' | cut -c1-70 | sed 's/^/   /' || true
echo "6/6 IndexNow"
for l in "" $LANGS; do   # Bing, Yandex, Naver, Seznam and Yep share what they get here
  echo "   /$l $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=https%3A%2F%2Fevenrift.com%2F${l:+$l%2F}&key=$KEY")"
done
echo "DONE $NEW"
echo "Undo: $UNDO"
