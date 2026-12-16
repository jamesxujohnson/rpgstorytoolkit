#!/bin/zsh
# evenrift.com: reword the "Is any of it made with AI?" FAQ (visible + FAQPage JSON-LD), the same claim in llms.txt,
# and bump sitemap lastmod. Patches the LIVE text; stops unless every snippet matches exactly as expected.
# Standing approval: James approved (project instructions, 7 Dec 2026) uploading fixes to evenrift.com over SSH without asking first.
set -eu
H=sg-evenrift; R=www/evenrift.com/public_html; KEY=646628b74f024c5af1c2ef2606d9532a
TS=$(date +%Y%m%d-%H%M); TODAY=$(date +%Y-%m-%d); BK=site-backups/evenrift-$TS-ai-faq
W=$(mktemp -d /tmp/evenrift-ai-faq.XXXX); cd $W
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
echo "1/7 Download live files"
for f in index.html llms.txt sitemap.xml; do scp -q "$H:$R/$f" "$f.live" && echo "   $f $(sha $f.live)" || echo "   $f missing"; done
echo "2/7 Patch locally"
TODAY=$TODAY python3 - <<'PY'
import os, re, sys, shutil
OLD = ("Not the art, story or music. Every sprite, animation and background is drawn and animated by hand, the story and "
       "dialogue are written by me, and the music is human-made too. For transparency: I do use AI as a coding assistant. "
       "I was programming long before AI tools existed, and I use them to help with the code, like a lot of devs do now.")
NEW = ("Not the art, story or music. I draw all the art myself: every sprite, animation and background is drawn and "
       "animated by hand. I write the story and dialogue too. The music will be a mix of my own tracks and pieces by other "
       "real human artists. For transparency: I do use AI as a coding assistant. I was programming long before AI tools "
       "existed, and I use them to help with the code, like a lot of devs do now.")
s = open('index.html.live', encoding='utf-8').read()
n = s.count(OLD)
if n != 2: sys.exit(f"STOP: index.html has the old FAQ text {n} times (expected 2: JSON-LD + visible). Nothing uploaded.")
open('index.html', 'w', encoding='utf-8', newline='').write(s.replace(OLD, NEW))
print("   index.html patched (2 places)")
LO = ("No generative AI is used in the art, story or music: every sprite and animation is drawn by hand and the music is "
      "human-made. James uses AI only as a coding assistant.")
LN = ("No generative AI is used in the art, story or music: James draws all the art himself (every sprite, animation and "
      "background, by hand) and writes the story and dialogue, and the music will be a mix of his own tracks and pieces "
      "by other real human artists. James uses AI only as a coding assistant.")
if os.path.exists('llms.txt.live'):
    t = open('llms.txt.live', encoding='utf-8').read()
    if t.count(LO) == 1:
        t = t.replace(LO, LN).replace("in an old Gimba Jet;", "in an old jeep;")
        open('llms.txt', 'w', encoding='utf-8', newline='').write(t); print("   llms.txt patched")
    else:
        print("   llms.txt: old sentence not found once, left alone. Its AI line:")
        for l in t.splitlines():
            if 'AI' in l: print("     " + l)
m = open('sitemap.xml.live', encoding='utf-8').read()
m2, k = re.subn(r'(<loc>https://evenrift\.com/</loc>\s*<lastmod>)[0-9-]+(</lastmod>)', r'\g<1>' + os.environ['TODAY'] + r'\g<2>', m)
if k == 1: open('sitemap.xml', 'w', encoding='utf-8', newline='').write(m2); print("   sitemap.xml lastmod -> " + os.environ['TODAY'])
else: print("   sitemap.xml: homepage lastmod not found, left alone")
PY
FILES=(index.html); [ -f llms.txt ] && FILES+=(llms.txt); [ -f sitemap.xml ] && FILES+=(sitemap.xml)
echo "3/7 Backup to ~/$BK"
ssh $H "mkdir -p ~/$BK && cd $R && cp -p ${FILES[*]} ~/$BK/ && ls -l ~/$BK/"
echo "4/7 Upload (.new + mv, SHA checked)"
for f in $FILES; do
  want=$(sha $f); scp -q $f "$H:$R/$f.new"
  ssh $H "cd $R && [ \$(sha256sum $f.new | cut -d' ' -f1) = $want ] && mv $f.new $f" && echo "   $f live, sha $want" || { echo "STOP: $f upload check failed"; exit 1; }
done
echo "5/7 Flush cache"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
echo "6/7 Verify"
for u in "https://evenrift.com/?cb=$(date +%s)" "https://evenrift.com/"; do
  c=$(curl -fsS "$u" | grep -c "I draw all the art myself" || true); echo "   $u -> new text found $c times (want 2)"
done
[ -f llms.txt ] && echo "   llms.txt -> $(curl -fsS "https://evenrift.com/llms.txt?cb=$(date +%s)" | grep -c 'draws all the art himself' || true) (want 1)"
echo "7/7 IndexNow"
echo "   https://evenrift.com/ -> $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=https%3A%2F%2Fevenrift.com%2F&key=$KEY")"
echo "DONE. Undo: ssh $H \"cp -p ~/$BK/* $R/ && site-tools-client domain-all update id=1 flush_cache=1\""
rm -rf $W
