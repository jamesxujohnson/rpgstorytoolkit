#!/bin/zsh
# Put site/ live on jamesxujohnson.com. Run on James's Mac, inside a clean clone of rpgst_main:
#   ./upload.sh <git ref of the version that is live now>
# Uploads only files that changed since that ref. Stops before touching anything if a live file
# isn't the version we expect. Never deletes server files. .htaccess goes last and is rolled back
# by itself if the site stops answering.
set -eu
cd "$(dirname "$0")"
OLD=$1
H=sg-jamesxujohnson
R=www/jamesxujohnson.com/public_html
S=https://jamesxujohnson.com
KEY=646628b74f024c5af1c2ef2606d9532a
BK=site-backups/jamesxujohnson-$(date +%Y%m%d-%H%M%S)-before-upload
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
git diff --name-only --diff-filter=d --relative "$OLD" HEAD -- site | sed 's#^site/##' > $T/files
[ -s $T/files ] || { echo "Nothing changed since $OLD."; exit 0; }
echo "1/5 Pre-flight: $(wc -l < $T/files) changed files"
(cd site && tr '\n' '\0' < $T/files | xargs -0 shasum -a 256) > $T/new.sha
ssh $H "cd $R && while IFS= read -r f; do [ -f \"\$f\" ] && sha256sum \"\$f\"; done; true" < $T/files > $T/live.sha
: > $T/todo
while IFS= read -r f; do
  new=$(awk -v f="$f" '$2==f{print $1}' $T/new.sha) live=$(awk -v f="$f" '$2==f{print $1}' $T/live.sha)
  [ "$live" = "$new" ] && continue
  if [ -n "$live" ]; then
    old=$(git show "$OLD:./site/$f" 2>/dev/null | shasum -a 256 | cut -d' ' -f1)
    [ "$live" = "$old" ] || { echo "STOP: live $f isn't the version from $OLD. Nothing uploaded."; exit 1; }
    echo "$f" >> $T/replace
  fi
  echo "$f" >> $T/todo
done < $T/files
[ -s $T/todo ] || { echo "Everything is already live."; exit 0; }
touch $T/replace
echo "2/5 Backup of $(wc -l < $T/replace) files that will be replaced"
ssh $H "mkdir -p ~/$BK/new && cd $R && tar czf ~/$BK/before.tar.gz -T - && ls -l ~/$BK/before.tar.gz" < $T/replace
echo "3/5 Upload $(wc -l < $T/todo) files, check them, then move them into place"
COPYFILE_DISABLE=1 tar czf - -C site -T $T/todo | ssh $H "tar --warning=no-unknown-keyword -xzf - -C ~/$BK/new"
awk 'NR==FNR{want[$0]=1;next} {f=substr($0,67)} f in want' $T/todo $T/new.sha > $T/check.sha
ssh $H "cd ~/$BK/new && sha256sum -c --quiet -" < $T/check.sha
# assets first, then pages, .htaccess last
{ grep '^assets/' $T/todo || true; grep -v -e '^assets/' -e '^\.htaccess$' $T/todo || true; } > $T/order
ssh $H "cd $R && while IFS= read -r f; do mkdir -p \"\$(dirname \"\$f\")\" && cp ~/$BK/new/\"\$f\" \"\$f.new\" && mv \"\$f.new\" \"\$f\" || exit 1; done" < $T/order
code() { curl -s -o /dev/null -w '%{http_code}' "$S/$1?cb=$RANDOM$RANDOM"; }
[ "$(code '')" = 200 ] || { echo "PROBLEM: home page answers $(code '')"; exit 1; }
if grep -q '^\.htaccess$' $T/todo; then
  ssh $H "cd $R && cp ~/$BK/new/.htaccess .htaccess.new && mv .htaccess.new .htaccess"
  sleep 1
  if [ "$(code '')" != 200 ] || [ "$(code robots.txt)" != 200 ]; then
    ssh $H "cd $R && tar xzf ~/$BK/before.tar.gz .htaccess"
    echo "PROBLEM: the new .htaccess broke the site, so the old one is back (home page now $(code ''))."; exit 1
  fi
fi
echo "4/5 Flush cache + verify"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   cache flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
bad=0
while IFS= read -r f; do
  [ "$f" = .htaccess ] && continue
  u="$S/${f%index.html}"
  [ "$(curl -fsS "$u?cb=$RANDOM$RANDOM" | shasum -a 256 | cut -d' ' -f1)" = "$(awk -v f="$f" '$2==f{print $1}' $T/new.sha)" ] || { echo "   MISMATCH $u"; bad=1; }
done < $T/todo
[ $bad = 0 ] && echo "   every file matches"
echo "5/5 IndexNow"
grep -E 'index\.html$|^privacy\.html$' $T/todo | while IFS= read -r f; do
  u="$S/${f%index.html}"
  grep -q "<loc>$u</loc>" site/sitemap.xml || continue
  echo "   $u -> $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "$u")&key=$KEY")"
done
echo "DONE. Undo: ssh $H \"cd $R && tar xzf ~/$BK/before.tar.gz && site-tools-client domain-all update id=1 flush_cache=1\""
