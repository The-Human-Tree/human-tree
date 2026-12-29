#!/bin/sh
# Builds the website and its API into .vercel/output, ready for: npx vercel deploy --prebuilt --prod --scope <team>
set -e
cd "$(dirname "$0")/.."
OUT=.vercel/output; FN=$OUT/functions/api.func; WEB=.cache/web
test -f $WEB/graph.bin || { echo "Missing $WEB/graph.bin. See docs/hosting.md"; exit 1; }
rm -rf .vercel/output; mkdir -p $FN/data
node --import tsx scripts/home-data.ts || echo "Using the main page data from the last build"
npx vite build --outDir $OUT/static --emptyOutDir --logLevel warn
cp shared/openapi.json $OUT/static/openapi.json
npx vite build --ssr src/server.tsx --outDir .cache/ssr --emptyOutDir --logLevel warn
if test -f $WEB/pages.json; then
  node --import tsx scripts/pages/render.ts "$PWD/$OUT/static" "$PWD/.cache/ssr/server.js" $WEB/pages.json $OUT/functions/pages.func
  npx esbuild server/pages.ts --bundle --platform=node --target=node22 --format=esm --outfile=$OUT/functions/pages.func/index.mjs --log-level=warning
  echo '{ "runtime": "nodejs22.x", "handler": "index.mjs", "launcherType": "Nodejs", "shouldAddHelpers": false, "supportsResponseStreaming": true, "maxDuration": 10, "regions": ["iad1"] }' > $OUT/functions/pages.func/.vc-config.json
else echo "Missing $WEB/pages.json. See 'Pages for search engines' in docs/hosting.md"; exit 1; fi
node --import tsx scripts/prerender.ts "$PWD/$OUT/static" "$PWD/.cache/ssr/server.js"
npx esbuild server/vercel.ts --bundle --platform=node --target=node22 --format=esm --outfile=$FN/index.mjs --log-level=warning \
  --banner:js="import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url), __filename = __fu(import.meta.url), __dirname = __dn(__filename);"
npx esbuild server/open-graph.ts --bundle --platform=node --target=node22 --format=esm --outfile=$FN/open-graph.mjs --log-level=warning --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);"
cp $WEB/graph.bin $WEB/start.json $FN/data/
cat > $FN/.vc-config.json <<J
{ "runtime": "nodejs22.x", "handler": "index.mjs", "launcherType": "Nodejs", "shouldAddHelpers": false, "supportsResponseStreaming": true, "maxDuration": 300, "regions": ["iad1"], "environment": { "DATA_DIR": "/var/task/data" } }
J
cat > $OUT/config.json <<J
{ "version": 3, "crons": [{ "path": "/api/upkeep/run", "schedule": "20 4 * * *" }], "routes": [
  { "src": "/assets/(.*)", "headers": { "cache-control": "public, max-age=31536000, immutable" }, "continue": true },
  { "src": "/(.*)", "headers": { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY" }, "continue": true },
  { "src": "/api/(.*)", "dest": "/api" },
  { "src": "^/mcp/?$", "dest": "/api" },
  { "src": "^/openapi[.]json$", "headers": { "access-control-allow-origin": "*" }, "continue": true },
  { "src": "^/llms[.]txt$", "headers": { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" }, "continue": true },
  { "src": "^/(?:family-trees|related|lists)(?:/[^/]*)?/?$", "dest": "/pages" },
  { "src": "^/(?:index|shell|person|help-doubtful|help-missing)[.]html$", "status": 404 },
  { "src": "^/person/[0-9]+/?$", "dest": "/person.html" },
  { "src": "^/help/?$", "has": [{ "type": "query", "key": "show", "value": "doubtful" }], "dest": "/help-doubtful.html" },
  { "src": "^/help/?$", "has": [{ "type": "query", "key": "show", "value": "missing" }], "dest": "/help-missing.html" },
  { "src": "^/help/?$", "missing": [{ "type": "query", "key": "person" }, { "type": "query", "key": "show" }], "dest": "/help.html" },
  { "src": "^/add/?$", "missing": [{ "type": "query", "key": "step" }], "dest": "/add.html" },
  { "src": "^/connect/?$", "missing": [{ "type": "query", "key": "a" }, { "type": "query", "key": "b" }], "dest": "/connect.html" },
  { "src": "^/(about|changes|ai|developers|privacy|terms)/?$", "dest": "/\$1.html" },
  { "handle": "filesystem" },
  { "src": "/(.*)", "dest": "/shell.html" } ] }
J
du -sh $OUT/static $FN $OUT/functions/pages.func
