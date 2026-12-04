#!/bin/sh
set -e
B=$(date +%m%d%H%M)
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/game.js --log-level=warning --define:BUILD_ID=\"$B\"
sed "s/__BUILD__/$B/g" src/index.html > dist/index.html
ls -la dist | sed 1d
