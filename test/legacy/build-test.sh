#!/bin/sh
# 시험용 빌드: 진짜 Firebase 대신 가짜 SDK를 끼워 test/site/ 에 만든다
set -e
cd "$(dirname "$0")/.."
rm -rf test/site && mkdir -p test/site/assets
cp docs/index.html test/site/
npx tailwindcss -i src/styles.css -o test/site/assets/app.css 2>/dev/null
npx esbuild src/main.jsx --bundle --format=iife --jsx=automatic --loader:.js=jsx --log-level=error \
  --alias:firebase/app=./test/fake-firebase-sdk.js --alias:firebase/auth=./test/fake-firebase-sdk.js --alias:firebase/database=./test/fake-firebase-sdk.js \
  --outfile=test/site/assets/app.js
cat > test/site/config.js <<'CFG'
window.MAEUM_CONFIG = { firebase: { apiKey: 'TEST', authDomain: 'x', databaseURL: 'https://x', projectId: 'x' }, gasUrl: 'https://fake-gas.test/exec' };
CFG
echo test-built
