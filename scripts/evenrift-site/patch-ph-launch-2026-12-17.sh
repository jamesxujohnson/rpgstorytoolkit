#!/bin/zsh
# evenrift.com: during Product Hunt launch week (5 Jan 2027 08:01 UTC to 12 Jan 08:00 UTC) the footer's
# "Story and data written in RPG Story Toolkit" line also says "live on Product Hunt this week" (switched on by date
# in the page; hidden before and after). Patches the LIVE text; stops unless the footer line matches exactly once.
# Standing approval: James approved (project instructions, 7 Dec 2026) uploading site changes to evenrift.com over SSH.
set -eu
H=sg-evenrift; R=www/evenrift.com/public_html
TS=$(date +%Y%m%d-%H%M); BK=site-backups/evenrift-$TS-ph-launch
W=$(mktemp -d /tmp/evenrift-ph.XXXX); cd $W
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
echo "1/5 Download live index.html"
scp -q "$H:$R/index.html" index.html.live && echo "   $(sha index.html.live)"
echo "2/5 Patch locally"
python3 - <<'PY'
import sys
OLD = '  <p>Story and data written in <a href="https://rpgstorytoolkit.com/?utm_source=evenrift&amp;utm_medium=referral&amp;utm_campaign=built_with" target="_blank" rel="noopener">RPG Story Toolkit</a></p>'
NEW = '  <p>Story and data written in <a href="https://rpgstorytoolkit.com/?utm_source=evenrift&amp;utm_medium=referral&amp;utm_campaign=built_with" target="_blank" rel="noopener">RPG Story Toolkit</a><span id="ph-live" hidden> · <a href="https://www.producthunt.com/posts/rpg-story-toolkit" target="_blank" rel="noopener">live on Product Hunt this week</a></span></p><script>(function(){var n=Date.now();if(n>=Date.UTC(2027,0,5,8,1)&&n<Date.UTC(2027,0,12,8,0)){var e=document.getElementById("ph-live");if(e)e.hidden=false;}})();</script>'
s = open('index.html.live', encoding='utf-8').read()
if 'id="ph-live"' in s: sys.exit("ALREADY: the launch-week line is live. Nothing to do.")
n = s.count(OLD)
if n != 1: sys.exit(f"STOP: footer line found {n} times (expected 1). Nothing uploaded.")
open('index.html', 'w', encoding='utf-8', newline='').write(s.replace(OLD, NEW))
print("   index.html patched")
PY
echo "3/5 Backup to ~/$BK"
ssh $H "mkdir -p ~/$BK && cp -p $R/index.html ~/$BK/ && ls -l ~/$BK/"
echo "4/5 Upload (.new + mv, SHA checked)"
want=$(sha index.html); scp -q index.html "$H:$R/index.html.new"
ssh $H "cd $R && [ \$(sha256sum index.html.new | cut -d' ' -f1) = $want ] && mv index.html.new index.html" && echo "   index.html live, sha $want" || { echo "STOP: upload check failed"; exit 1; }
echo "5/5 Flush cache + verify"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
for u in "https://evenrift.com/?cb=$(date +%s)" "https://evenrift.com/"; do
  echo "   $u -> launch line found $(curl -fsS "$u" | grep -c 'id="ph-live"' || true) (want 1)"
done
echo "DONE. Undo: ssh $H \"cp -p ~/$BK/index.html $R/ && site-tools-client domain-all update id=1 flush_cache=1\""
rm -rf $W
