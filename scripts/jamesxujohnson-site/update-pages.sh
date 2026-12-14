#!/bin/zsh
# Upload changed jamesxujohnson.com pages. Generated list: path, live sha it replaces, new sha.
# Run on James's Mac from the folder holding this script (site/ beside it). Stops at the first problem.
set -eu
cd "$(dirname "$0")"
H=sg-jamesxujohnson
R=www/jamesxujohnson.com/public_html
KEY=646628b74f024c5af1c2ef2606d9532a
BK=site-backups/jamesxujohnson-$(date +%Y%m%d-%H%M)-update
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
FILES=(
  ar/index.html 031b57379eaf6e8b1996c14a70e03df9f2433347d04dd8df4b53c1af6ecfca50 f81e4f71d5b99ada2eaa2be578c59092db361e63a6a7e3c27cd036859fd21800
  de/index.html 32a5bb61f5bd0214acfa710d5c8ad2703e949be50c84da8b8861849c4a2e507a fc5ce76a0e3199fb14255adc03d8c0b58591db2c63f92a9437fe17d58c62f99a
  es/index.html 09aaceaf1043242a17a76bf1d16fd2effb24f7173a3ee9bf57b443713b700845 c67e4400aae8d1c67907d9da2ac5cd7e1c2c5386ecfea58db62d85cc0afd1d1f
  hi/index.html 7afd1570afe6c690c57d104b45a526e353344cf69f5e6520fdffbecd41933b46 3cda04b121c02ab094b6450e403fa7ae5732e3460d7e5db6949515e58528409a
  index.html 13b0bc8f5452d59216eb56d7fbfac209d110d589f3fe347b6c4660a013464548 d32b471cf5ace4b97a12c92771b1ca66656ac84ad31b1f59aadcdd55f4c7200e
  ja/index.html 97726e9ee7c4880c94f340b41c6c3ea05d0c1d3e84834611222d9590ad8d8298 c1c4989e8fb7e616b559d300455223c21b861cf3820c25178436b6c3c7fe722a
  pt/index.html 527016e68c28b3240559ab2475da7ea4dff9782b3e248f05669b72bf0f7807b0 bd8bec517f8787d1c7201c44f3ac34385a1cf7779558251f7754d2f3572a66a9
  zh/index.html 7b0cbc8858a2838c10dfd27e5f290fa7169e7cb7087d36e9625611c42477d9b2 131d2838dd813014cbe6b84bc9e12e34ae49994ea598dff540edbce1d3dddb80
)
echo "1/5 Pre-flight"
todo=()
for ((i=1; i<=${#FILES}; i+=3)); do
  f=${FILES[i]} old=${FILES[i+1]} new=${FILES[i+2]}
  [ "$(sha site/$f)" = "$new" ] || { echo "STOP: local site/$f is not the expected build"; exit 1; }
  live=$(ssh $H "sha256sum $R/$f | cut -d' ' -f1")
  if [ "$live" = "$new" ]; then echo "   already live: $f"
  elif [ "$live" = "$old" ]; then todo+=($f)
  else echo "STOP: live $f changed ($live). Nothing uploaded."; exit 1; fi
done
[ ${#todo} -eq 0 ] && { echo "Nothing to do."; exit 0; }
echo "2/5 Backup"
ssh $H "mkdir -p ~/$BK && cd $R && tar czf ~/$BK/pages.tar.gz ${todo[*]} && ls -l ~/$BK/"
echo "3/5 Upload (.new + mv)"
for f in $todo; do
  scp -q site/$f "$H:$R/$f.new"
  ssh $H "cd $R && [ \$(sha256sum $f.new | cut -d' ' -f1) = $(sha site/$f) ] && mv $f.new $f" && echo "   $f"
done
echo "4/5 Flush cache + verify"
ssh $H "site-tools-client domain-all update id=1 flush_cache=1" || echo "   cache flush failed: Site Tools > Speed > Caching > Flush"
sleep 3
for f in $todo; do
  u="https://jamesxujohnson.com/${f%index.html}"
  s=$(curl -fsS "$u?cb=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)
  [ "$s" = "$(sha site/$f)" ] && echo "   OK $u" || echo "   MISMATCH $u"
done
echo "5/5 IndexNow"
for f in $todo; do
  u="https://jamesxujohnson.com/${f%index.html}"
  echo "   $u -> $(curl -s -o /dev/null -w '%{http_code}' "https://api.indexnow.org/indexnow?url=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "$u")&key=$KEY")"
done
echo "DONE. Undo: ssh $H \"cd $R && tar xzf ~/$BK/pages.tar.gz && site-tools-client domain-all update id=1 flush_cache=1\""
