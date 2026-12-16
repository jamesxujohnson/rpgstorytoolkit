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
  ar/index.html 9f1c464092a75ed12bef897f0e23182612a3352b74b0cd61de2498c78ea6638e bf62567eb11ff8b2630fffcf297da49fd73223f068716dc27660441c9188d20a
  de/index.html 4227ec82dd6961ef913ad03590f753e0802f90e108445fa8a68ab9a9fac963e1 09c42f0dda5c70617931a8ab460550f38e1df71bcb20bacb38bd0132a505a5d3
  es/index.html dba4685ccfaca1d92063e3c3b0090186e79336e32657666644d9c496d0b133cc ee4635a1071c9dc9ccbc4f7e91cb074ef6c52980e1b0c73b345287518771e804
  hi/index.html 40bc1fb983525c6cdd6afc1733442062bfbe3fc90cc20176cf48a8964fc0c8ca 66d16e03646ac71a2868f69e599443e96604694b440528b5bf7e1c6314fa4c49
  index.html ec6c8293749243726b55f4668aeb42ede05c1bfaa71eef42ff61584bb58b5be0 6a279c0dcac323ba79c391ccfeb30162c3714f813184ee7f0641d40a6118ada4
  ja/index.html 07e287eda7fce0ad7436b677309ad04934ef4534206065f8525c24b22af876e6 6a9401cbafd7e5be6610895b4351c37c4c2811c04ad8690f711628e315c03e9c
  pt/index.html b036669e400eb43b8d69559ff1e41b2023e7601b16ef16e47c073c04bd598239 9036b5c6e167f4ec9d3d4c6d5cd16d8baaad60a8725316a8d132fd3535b8efdb
  zh/index.html b566caa5b11356dbeea63ac98afd3b97687be24d8a4b0b8a157584e299466470 cfce8249a856bacc7a5103890a2e335da02283c936915d03dfa19e6632ba8013
  llms.txt 24d9d0eb20165d96e2c0250bff48fccca6fd71bb3c8245715b27eef9437e67e5 3bdd7331f0ea4db32f5c0042e3d09304e3f10654ed1ebfc506c914f1c165f7c6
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
