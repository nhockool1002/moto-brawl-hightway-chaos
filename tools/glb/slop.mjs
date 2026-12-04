import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION').getArray(), idx = prim.getIndices().getArray();
  const src = idx instanceof Uint32Array ? idx : new Uint32Array(idx), target = Math.floor(+process.argv[4] * 3);
  const [out, err] = MeshoptSimplifier.simplifySloppy(src, new Float32Array(pos), 3, null, target, 0.05);
  console.log('tris', src.length / 3, '->', out.length / 3, 'err', err);
  prim.getIndices().setArray(out);
}
await doc.transform(prune({ keepAttributes: false }), dedup(), quantize());
await io.write(process.argv[3], doc);
