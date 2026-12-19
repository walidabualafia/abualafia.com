set -eu
node_modules/.bin/tsc --noEmit
node --experimental-strip-types --test tests/routine.test.mjs
node_modules/.bin/esbuild src/index.tsx --bundle --minify --jsx=automatic --target=es2020 --legal-comments=none --outfile=../journal.js
node_modules/.bin/esbuild src/app/globals.css --minify --outfile=../journal.css
for mod in react react-dom scheduler lucide-react; do echo "$mod"; cat node_modules/$mod/LICENSE; echo; done > ../licenses.txt
