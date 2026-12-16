#!/bin/zsh
# Put the evenrift.com redesign live. Run on James's Mac from the folder holding this script.
# Stops at the first problem. Accepts either live base: the 7 Dec page (a5446ebf) or the
# 13 Dec video-hero build (ef7047f4). New files are added (never overwriting a different file),
# then index.html + sitemap.xml are swapped in via .new + mv after a backup.
set -eu
cd "$(dirname "$0")"
H=sg-evenrift
R=www/evenrift.com/public_html
KEY=646628b74f024c5af1c2ef2606d9532a
BASES="ec27f03c7817aff9c7f6aa27138236d44f4b45fe31060358cb3e01ceec3ce97c be3e068e9ec23f50115f231604a38985e5d308851388294efa67cd4285e416e9 3a9462116dce517db14f94651ace32c5193e4997d6fe0ca6c8e2143e0574ff2b 8bd28daeb055af515912b4b8f84ab30d284acb951d6de88fd65f8caba5a4420c a5446ebf933bf1a2f4e1e7700066502e6e198a1b45b9abe4e0a0f737b234e4d0 ef7047f44690d1d338a43bcff3b2d0a5eb6d827d41250c624119fec180cde0b9"
# The hero clip lives on the Mac only: a seamless ping-pong loop (17.9 s) cut from
# footage/devlog/gameplay_2026-12-08.mp4 at 4:21.5-4:30.5, letterbox cropped, exact 2:1 / 4:1 downscale.
V=~/evenrift-site-work/hero-video
typeset -A VSHA
VSHA=(hero-night-1920x900.mp4 4152fa40cc29a92b2213f9f12a38a02124db6228f3109fdda793ed3d03cfdbb1
      hero-night-1920x900.jpg 73524670e8812c9dcb773a330e6569036ab40e6a5d7e4119b66d79b91bee2889
      hero-night-960x450.mp4 f81f69e3e99b6f5bc3d7d5116e00c1e87df44529107a06baf3bb0b6b1b5e5c64
      hero-night-960x450.jpg d9ec1ecdb86d608962931da877004612d0c14dffa6b65566239e32aabc0e41da)
TODAY=$(date +%Y-%m-%d)
BK=site-backups/evenrift-$(date +%Y%m%d-%H%M)-redesign
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }

grep -q 'evenrift-redesign-2026-12' out/index.html || { echo "out/index.html has no marker"; exit 1; }
grep -q 'content="noindex"' out/index.html && { echo "out/index.html is a preview copy"; exit 1; }
for f in ${(k)VSHA}; do [ "$(sha $V/$f)" = "${VSHA[$f]}" ] || { echo "hero file missing or changed: $V/$f"; exit 1; }; done
printf '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://evenrift.com/</loc>\n    <lastmod>%s</lastmod>\n  </url>\n</urlset>\n' "$TODAY" > out/sitemap.xml
NEW_INDEX=$(sha out/index.html); NEW_MAP=$(sha out/sitemap.xml)

echo "1/8 Pre-flight"
LIVE=$(ssh $H "cd $R && sha256sum index.html | cut -d' ' -f1")
case " $BASES " in *" $LIVE "*) echo "   live index.html is a known base";; *) echo "STOP: live index.html changed ($LIVE). Nothing uploaded."; exit 1;; esac
ssh $H "cd $R && test -s favicon.png && test -s privacy.html" || { echo "STOP: favicon.png or privacy.html missing"; exit 1; }

echo "2/8 New files (added, never overwriting a different file)"
ssh $H "mkdir -p $R/img $R/fonts"
put() { # local remote
  local want have; want=$(sha "$1")
  have=$(ssh $H "cd $R && if [ -f '$2' ]; then sha256sum '$2' | cut -d' ' -f1; fi")
  if [ "$have" = "$want" ]; then echo "   already there: $2"; return; fi
  [ -n "$have" ] && { echo "STOP: $2 exists on the server with different content"; exit 1; }
  scp -q "$1" "$H:$R/$2.new"
  ssh $H "cd $R && [ \$(sha256sum '$2.new' | cut -d' ' -f1) = $want ] && mv '$2.new' '$2'" && echo "   added: $2"
}
put assets/fonts/inter-latin.woff2 fonts/inter-latin.woff2
put assets/fonts/pixelify-sans-latin.woff2 fonts/pixelify-sans-latin.woff2
put assets/img/james.jpg img/james.jpg
put assets/img/og-image.jpg og-image.jpg
for f in ${(k)VSHA}; do put $V/$f $f; done

echo "3/8 Backup"
ssh $H "mkdir -p ~/$BK && cp -p $R/index.html $R/sitemap.xml ~/$BK/ && ls -l ~/$BK/"

echo "4/8 Upload page"
scp -q out/index.html "$H:$R/index.html.new"
scp -q out/sitemap.xml "$H:$R/sitemap.xml.new"
ssh $H "cd $R && [ \$(sha256sum index.html.new | cut -d' ' -f1) = $NEW_INDEX ] && [ \$(sha256sum sitemap.xml.new | cut -d' ' -f1) = $NEW_MAP ] && mv index.html.new index.html && mv sitemap.xml.new sitemap.xml && echo '   moved into place'"

echo "5/8 Remove old preview pages"
ssh $H "cd $R && rm -f _preview-redesign.html _preview-2026-12-13.html"

echo "6/8 Flush cache"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   cache flush failed: Site Tools > Speed > Caching > Flush"

echo "7/8 Verify"
[ "$(ssh $H "sha256sum $R/index.html | cut -d' ' -f1")" = "$NEW_INDEX" ] && echo "   server index.html OK" || echo "   server index.html MISMATCH"
sleep 3
for u in "https://evenrift.com/?cb=$(date +%s)" "https://evenrift.com/"; do
  if curl -fsS "$u" | grep -q 'evenrift-redesign-2026-12'; then echo "   $u serves the new page"; else echo "   $u still serves the OLD page (purge in Site Tools > Speed > CDN)"; fi
done
for f in hero-night-1920x900.mp4 hero-night-960x450.mp4 hero-night-1920x900.jpg hero-night-960x450.jpg fonts/inter-latin.woff2 img/james.jpg og-image.jpg; do
  echo "   /$f -> $(curl -s -o /dev/null -w '%{http_code}' "https://evenrift.com/$f")"
done

echo "8/8 IndexNow"
c=$(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=https%3A%2F%2Fevenrift.com%2F&key=$KEY")
echo "   https://evenrift.com/ -> $c"
echo "DONE. Undo: ssh $H \"cp -p ~/$BK/index.html ~/$BK/sitemap.xml $R/ && site-tools-client domain-all update id=1 flush_cache=1\""
