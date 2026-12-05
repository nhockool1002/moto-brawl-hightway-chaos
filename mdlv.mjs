// Build step: a short content hash for every model file, so the game can ask for "name.js?v=<hash>".
// A file that did not change keeps its address across builds and stays in the browser cache; it also tells the game which hd/ files exist.
import fs from 'fs'; import crypto from 'crypto';
const out = {}, skip = new Set(['game.js', 'api-config.js']);
for (const [dir, pre] of [['dist', ''], ['dist/hd', 'hd/']]) for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.js') || skip.has(f)) continue; out[pre + f.slice(0, -3)] = crypto.createHash('md5').update(fs.readFileSync(dir + '/' + f)).digest('hex').slice(0, 8); }
fs.writeFileSync('src/mdlv.js', 'export const MDLV = ' + JSON.stringify(out) + ';\n');
// models every race needs: let the browser fetch them while the game script is still being read
const first = ['v_tx2', 'v_atomic', 'v_sport', 'v_suv1', 'v_van5', 'v_bus1', 'v_trk3', 'r_cyber', 'r_marine'];
fs.writeFileSync('.preload.html', first.filter((k) => out[k]).map((k) => `<link rel="preload" as="script" href="${k}.js?v=${out[k]}">`).join(''));
console.log(Object.keys(out).length + ' model files hashed');
