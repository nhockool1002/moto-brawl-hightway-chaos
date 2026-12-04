import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]);
doc.getRoot().listNodes().forEach((n) => { if (!n.getMesh()) return; const b = getBounds(n); let t = 0; for (const p of n.getMesh().listPrimitives()) t += p.getIndices() ? p.getIndices().getCount() / 3 : 0; console.log(n.getName().slice(0, 28).padEnd(28), t, b.min.map((x) => x.toFixed(2)).join(','), b.max.map((x) => x.toFixed(2)).join(',')); });
