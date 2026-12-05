#!/bin/sh
set -e
B=$(date +%m%d%H%M)
node mdlv.mjs
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/game.js --log-level=warning --define:BUILD_ID=\"$B\"
sed "s/__BUILD__/$B/g" src/index.html > dist/index.html
node -e "const fs=require('fs');const p='dist/index.html';fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('<!--PRELOAD-->',fs.readFileSync('.preload.html','utf8')))"
ls -la dist | sed 1d
