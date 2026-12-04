import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, quantize, flatten, join, palette } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]); const target = +process.argv[4], TS = +process.env.TS || 512;
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); if (m.getMetallicRoughnessTexture()) { m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.5); m.setMetallicFactor(0.15); } }
const count = () => { let t = 0; for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) t += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; return t; };
for (const m of doc.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (!t) continue; const sz = t.getSize(); if (!sz || Math.max(sz[0], sz[1]) > 128) continue; const st = await sharp(Buffer.from(t.getImage())).stats(); const f = m.getBaseColorFactor(); const lin = (v) => Math.pow(v / 255, 2.2); m.setBaseColorFactor([f[0] * lin(st.channels[0].mean), f[1] * lin((st.channels[1] || st.channels[0]).mean), f[2] * lin((st.channels[2] || st.channels[0]).mean), f[3]]); m.setBaseColorTexture(null); }
for (const m of doc.getRoot().listMaterials()) { if (m.getBaseColorTexture() || m.getEmissiveTexture()) continue; const c = m.getBaseColorFactor().map((v, i) => (i < 3 ? Math.round(v * 5) / 5 : Math.round(v * 2) / 2)); m.setBaseColorFactor(c); m.setRoughnessFactor(0.5); m.setMetallicFactor(0.2); m.setEmissiveFactor(m.getEmissiveFactor().map((v) => Math.round(v))); m.setName('m'); m.setDoubleSided(true); for (const e of m.listExtensions()) e.dispose(); }
const n0 = count();
await doc.transform(prune(), dedup(), flatten());
try { await doc.transform(palette({ min: 4 })); } catch (e) { console.log('palette skipped', e.message); }
await doc.transform(dedup(), join(), prune());
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { p.setAttribute('NORMAL', null); p.setAttribute('TANGENT', null); }
if (n0 > target * 1.2) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: target / n0, error: +process.argv[5] || 0.01, lockBorder: false }), prune());
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TS, TS], quality: 80 }));
const r = doc.getRoot(); console.log(process.argv[2], n0, '->', count(), 'meshes', r.listMeshes().length, 'prims', r.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0), 'mats', r.listMaterials().length, 'tex', r.listTextures().length);
await io.write(process.argv[3], doc);
