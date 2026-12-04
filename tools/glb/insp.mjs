import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) { const doc = await io.read(f); const r = doc.getRoot(); let tris = 0; for (const m of r.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; const b = getBounds(r.listScenes()[0]); console.log(f, 'tris', tris, 'meshes', r.listMeshes().length, 'mats', r.listMaterials().length, 'tex', r.listTextures().map((t) => t.getSize() + ':' + t.getMimeType().split('/')[1]).join(','), 'min', b.min.map((x) => x.toFixed(2)).join(','), 'max', b.max.map((x) => x.toFixed(2)).join(','), 'anim', r.listAnimations().length, 'ext', r.listExtensionsUsed().map((e) => e.extensionName).join(',')); }
