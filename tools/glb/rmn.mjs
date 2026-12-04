import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]); const names = process.argv.slice(4);
for (const n of doc.getRoot().listNodes()) if (names.includes(n.getName())) { console.log('drop', n.getName()); n.setMesh(null); }
await doc.transform(prune()); await io.write(process.argv[3], doc);
