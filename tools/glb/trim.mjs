import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(process.argv[2]); const T = +process.argv[4];
for (const a of doc.getRoot().listAnimations()) for (const s of a.listSamplers()) { const i = s.getInput(), o = s.getOutput(), t = i.getArray(), es = o.getElementSize(); let n = 0; while (n < t.length && t[n] <= T) n++; n = Math.max(n, 1);
  const ni = doc.createAccessor().setType(i.getType()).setArray(t.slice(0, n)).setBuffer(i.getBuffer()), no = doc.createAccessor().setType(o.getType()).setNormalized(o.getNormalized()).setArray(o.getArray().slice(0, n * es)).setBuffer(o.getBuffer()); s.setInput(ni).setOutput(no); }
await doc.transform(prune(), dedup()); await io.write(process.argv[3], doc);
