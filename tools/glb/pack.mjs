// GLB -> file model của game.  node pack.mjs <in.glb> <key>   => ../../dist/<key>.js
// Game không fetch được file (CSP của artifact), nên model nằm trong 1 file .js gán vào self.__MDL[key].
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const [src, key] = process.argv.slice(2); if (!src || !/^[a-z0-9_]+$/.test(key || '')) { console.error('node pack.mjs <in.glb> <key: a-z 0-9 _>'); process.exit(1); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const { json, resources } = await io.writeJSON(await io.read(src));
const mime = (u) => u.endsWith('.webp') ? 'image/webp' : u.endsWith('.png') ? 'image/png' : /\.jpe?g$/.test(u) ? 'image/jpeg' : 'application/octet-stream';
const b64 = (u, m) => 'data:' + m + ';base64,' + Buffer.from(resources[u]).toString('base64');
for (const b of json.buffers || []) if (b.uri && resources[b.uri]) b.uri = b64(b.uri, 'application/octet-stream');
for (const im of json.images || []) if (im.uri && resources[im.uri]) im.uri = b64(im.uri, mime(im.uri));
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../dist', key + '.js');
fs.writeFileSync(out, `(self.__MDL=self.__MDL||{})["${key}"]=${JSON.stringify(json)};`);
console.log(out, (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
