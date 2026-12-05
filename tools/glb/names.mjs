import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]);
console.log('skins', doc.getRoot().listSkins().length, 'mats', doc.getRoot().listMaterials().map(m => m.getName()).join(','));
for (const n of doc.getRoot().listNodes()) if (n.getMesh()) { const b = getBounds(n); console.log(n.getName(), b.min.map(x => x.toFixed(2)).join(','), b.max.map(x => x.toFixed(2)).join(',')); }
