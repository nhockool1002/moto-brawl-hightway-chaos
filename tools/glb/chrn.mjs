import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, resample, quantize, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.85); m.setMetallicFactor(0); }
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { p.setAttribute('NORMAL', null); p.setAttribute('TANGENT', null); }
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +process.argv[4], error: +process.argv[5], lockBorder: false }), resample({ tolerance: 0.002 }), prune(), dedup());
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) { const n = prim.getIndices().getCount() / 3; if (n > 9e9) { const pos = prim.getAttribute('POSITION').getArray(), idx = prim.getIndices().getArray(), src = idx instanceof Uint32Array ? idx : new Uint32Array(idx); let lo = 0.002, out = src; for (let k = 0; k < 6 && out.length / 3 > 9000; k++) { [out] = MeshoptSimplifier.simplifySloppy(src, new Float32Array(pos), 3, null, 8000 * 3, lo); lo *= 2.2; } console.log('sloppy', n, '->', out.length / 3); prim.getIndices().setArray(out); compactPrimitive(prim); } }
await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeWeight: 8 }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 76 }));
let an = 0; for (const a of doc.getRoot().listAnimations()) for (const sm of a.listSamplers()) an += sm.getInput().getByteLength() + sm.getOutput().getByteLength(); console.log('anim bytes', an);
let t = 0; for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) t += p.getIndices().getCount() / 3;
console.log(process.argv[2], 'tris', t);
await io.write(process.argv[3], doc);
