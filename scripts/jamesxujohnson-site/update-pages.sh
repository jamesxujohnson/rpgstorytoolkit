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
  404.html add05293502f156aba87b7c1fd2b2488de5ede6946a03643d1156f635a11e7ac 70923cabc9f6a13988dd456d982c26e383318faceacc6af63bc36fd758ccc510
  ar/gear/index.html 5ba0421c4052e76cc10436c41c2189645738d086821c25127e7e9e4225d19836 d59f007f7a3e8b7ecc8e83ffb2272ca092a8ceaca4d24005592f7cac00dbcbf6
  ar/index.html bf62567eb11ff8b2630fffcf297da49fd73223f068716dc27660441c9188d20a 339829deec5c7dde182c067b645ddd9bc78a071f7740d54d61e3542f0efee073
  de/gear/index.html 5bcefe23c1e86c10af7a3326476847498bac0eeac75f8dba4735ba077f335e30 fbc83c83d162814a7e2f635ff37aaadbd73dc4fd9560748d4cecb47082f17b13
  de/index.html 09c42f0dda5c70617931a8ab460550f38e1df71bcb20bacb38bd0132a505a5d3 91d3aa155e0e9d5b6783f2da5cc298d98b9616efbdcf8066bc8a1425ca11a21c
  es/gear/index.html c3e0c1775ee7e139a2964ba864e622c6d60fa0d6736431214c54201ab70c3c75 1c344fa44f65e05436e740cff0c447ffca43d13fb40e342ff8873b2db4598264
  es/index.html ee4635a1071c9dc9ccbc4f7e91cb074ef6c52980e1b0c73b345287518771e804 4dbf37938c7130a60b384116513521c871037d0a4cc1c92ed97a9b6d3ae675ad
  gear/index.html 8487ede1d87c875f72e4fa8c7866b99043c88595f72b528f4fcd3a5281fc7572 099092bfd3e2de2658398f6720ea9ba0aa3433a7149e62221675dbd8c406583a
  hi/gear/index.html 560091889c8dee4d02f3f94da77de4b9a5c2ab5a131e186474e3f9f08050548e 8d4d03d14ccb56127ec3d6c70ad842cb399e10dc5752a13674d8dca6796e1a0a
  hi/index.html 66d16e03646ac71a2868f69e599443e96604694b440528b5bf7e1c6314fa4c49 f0157eb2ef03870b04aaff4a643707b5a81c90efb09f37c6ce5e1603e3188ea5
  index.html 6a279c0dcac323ba79c391ccfeb30162c3714f813184ee7f0641d40a6118ada4 fb8e355e4e823de6c030fc0d2b388db5ad9ec5da1660c505a903969ec53e37df
  ja/gear/index.html 350a7bb2dc300a6143b7b2086f27acb8751368b66c24b2bf9edc78cc9fd47ea3 7dbe6099f58a6f8865fa45f8e1e9e1978bdc72d09bfc277af38a628e66190c5e
  ja/index.html 6a9401cbafd7e5be6610895b4351c37c4c2811c04ad8690f711628e315c03e9c 35cb19183462204668222441eb280780634ba26c97ba3ebafb7457239dd4d57d
  pt/gear/index.html b413337e1571ae0f4a75f69946f01346d427bb6a4d0fe50997ac1bbc78ca8bab b4c9d21722d9b46d13e560c49f3efca97ac82da4bcc4923adff8b19616a93f95
  pt/index.html 9036b5c6e167f4ec9d3d4c6d5cd16d8baaad60a8725316a8d132fd3535b8efdb b9d974f5d0ae2818f51de71e4499e4a1b9f9f4dc54e581ec6f76a5aea81952ee
  zh/gear/index.html 24d1de742d0460bdaceceb534e07e1045017c2637e5fe4cd6d15fb5ae3dba6d8 563345b81b48cbff13233235f3c8264eebb17a3522cf80c3fe64698c152f2f17
  zh/index.html cfce8249a856bacc7a5103890a2e335da02283c936915d03dfa19e6632ba8013 aa08ec22750635ba131f5ce235f53660ed49ecc35f19bda834213211c7482330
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
