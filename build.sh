#!/bin/sh
# 빌드: src/ → docs/assets/  (Claude가 고칠 때마다 실행해서 함께 올린다. 선생님은 실행할 필요 없음)
set -e
cd "$(dirname "$0")"
node tools/build-rules.mjs && cp database.rules.json docs/database.rules.json   # setup.html 의 [규칙 복사]가 이 파일을 읽는다
npx tailwindcss -i src/styles.css -o docs/assets/app.css --minify 2>/dev/null
npx esbuild src/main.jsx --bundle --minify --format=iife --target=safari14 --jsx=automatic --loader:.js=jsx \
  --external:./styles.css --outfile=docs/assets/app.js --legal-comments=none
V=$(date +%y%m%d%H%M)
sed -i "s/app\.\(js\|css\)?v=[0-9]*/app.\1?v=$V/g" docs/index.html
echo "built v$V"
