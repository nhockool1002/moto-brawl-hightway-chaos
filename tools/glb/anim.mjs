import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]);
for (const a of doc.getRoot().listAnimations()) { let d = 0; for (const s of a.listSamplers()) { const i = s.getInput().getArray(); d = Math.max(d, i[i.length - 1]); } console.log(a.getName(), d.toFixed(2), a.listChannels().length); }
