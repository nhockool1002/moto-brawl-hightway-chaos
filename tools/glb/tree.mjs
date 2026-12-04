import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, compactPrimitive, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.9); m.setMetallicFactor(0); }
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION').getArray(), idx = prim.getIndices().getArray();
  const src = idx instanceof Uint32Array ? idx : new Uint32Array(idx);
  const [out, err] = MeshoptSimplifier.simplifySloppy(src, new Float32Array(pos), 3, null, Math.floor(+process.argv[4] * 3), 0.08);
  console.log('tris', src.length / 3, '->', out.length / 3, 'err', err.toFixed(4));
  prim.getIndices().setArray(out); compactPrimitive(prim);
}
await doc.transform(prune({ keepAttributes: false }), dedup());
await io.write(process.argv[3], doc);
