import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]); const r = doc.getRoot();
console.log('skins', r.listSkins().length, 'joints', r.listSkins()[0]?.listJoints().length, 'anims', r.listAnimations().map((a) => a.getName() + ':' + a.listChannels().length));
console.log(r.listSkins()[0]?.listJoints().map((j) => j.getName()).join(' '));
