import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough, prune } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]);
await doc.transform(metalRough(), prune()); for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(Math.min(m.getMetallicFactor(), 0.3)); m.setRoughnessFactor(Math.max(m.getRoughnessFactor(), 0.55)); }
await io.write(process.argv[3], doc);
