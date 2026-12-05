import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, resample, quantize, metalRough } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [, , src, out, target, tex, keep] = process.argv; const doc = await io.read(src);
await doc.transform(metalRough());
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.9); m.setMetallicFactor(0); for (const e of m.listExtensions()) e.dispose(); }
if (keep !== undefined) { const names = keep.split(','); for (const a of doc.getRoot().listAnimations()) if (!names.includes(a.getName())) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) { const i = s.getInput(), o = s.getOutput(); s.dispose(); if (i && i.listParents().length <= 1) i.dispose(); if (o && o.listParents().length <= 1) o.dispose(); } a.dispose(); } }
let n0 = 0; for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) n0 += p.getIndices().getCount() / 3;
if (n0 > +target * 1.2) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +target / n0, error: 0.01, lockBorder: false }));
await doc.transform(resample({ tolerance: 0.002 }), prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeWeight: 8 }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+tex, +tex], quality: 78 }));
await io.write(out, doc);
