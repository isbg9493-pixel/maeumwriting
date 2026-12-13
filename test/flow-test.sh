#!/bin/sh
# 독립판 흐름·규칙 시험: 가짜 SDK(규칙 흉내)로 묶어 Node 에서 돌린다
set -e
cd "$(dirname "$0")/.."
node tools/build-rules.mjs >/dev/null
A=./test/fake-sdk-node.mjs
npx esbuild test/flow.test.mjs --bundle --platform=node --format=esm --log-level=error \
  --alias:firebase/app=$A --alias:firebase/auth=$A --alias:firebase/database=$A --alias:firebase/app-check=$A --alias:firebase/ai=$A \
  --outfile=/tmp/flow.test.bundle.mjs
node /tmp/flow.test.bundle.mjs
