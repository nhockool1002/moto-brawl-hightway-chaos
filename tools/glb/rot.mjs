import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]); const sc = doc.getRoot().listScenes()[0];
let sx = 0, sz = 0, n = 0, pts = [];
for (const node of doc.getRoot().listNodes()) { const m = node.getMesh(); if (!m) continue; const M = node.getWorldMatrix(); for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i += 3) { a.getElement(i, v); const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]; pts.push([x, z]); sx += x; sz += z; n++; } } }
sx /= n; sz /= n; let cxx = 0, czz = 0, cxz = 0; for (const [x, z] of pts) { cxx += (x - sx) ** 2; czz += (z - sz) ** 2; cxz += (x - sx) * (z - sz); }
const th = 0.5 * Math.atan2(2 * cxz, cxx - czz); /* angle of the long axis from +x, in the xz plane */
const want = Math.PI / 2 - th; /* turn it so the long axis lies along z */ const a = -want;
console.log('long axis deg', (th * 180 / Math.PI).toFixed(1));
const w = doc.createNode('fix').setRotation([0, Math.sin(a / 2), 0, Math.cos(a / 2)]); for (const c of sc.listChildren()) { sc.removeChild(c); w.addChild(c); } sc.addChild(w);
const b = getBounds(sc); console.log('bounds', b.min.map((x) => x.toFixed(2)).join(','), b.max.map((x) => x.toFixed(2)).join(','));
await io.write(process.argv[3], doc);
