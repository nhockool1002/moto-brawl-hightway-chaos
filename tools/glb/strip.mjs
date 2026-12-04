import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); if (m.getMetallicRoughnessTexture()) { m.setMetallicRoughnessTexture(null); m.setRoughnessFactor(0.55); m.setMetallicFactor(0.1); } m.setOcclusionTexture(null); }
await doc.transform(prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
await io.write(process.argv[3], doc);
