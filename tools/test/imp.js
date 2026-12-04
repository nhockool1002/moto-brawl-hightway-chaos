import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = 1024, H = 512, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.setClearColor(0, 0); r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x777066, 2.6)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 5, 3); sc.add(d);
new GLTFLoader().load('tiger.glb', (g) => { try {
  const m = g.scene, bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), k = 2.45 / Math.max(sz.x, sz.z); m.scale.setScalar(k); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k); sc.add(m);
  const R = 1.7 * 0.92, cam = new THREE.OrthographicCamera(-R, R, 1.6 * R, -0.4 * R, 0.1, 50); const q = new URLSearchParams(location.search), sv = +(q.get('s') || 1), fv = +(q.get('f') || 1);
  r.setScissorTest(true);
  cam.position.set(10 * sv, 0, 0); cam.lookAt(0, 0, 0); cam.position.y = 0; cam.updateMatrixWorld(); r.setViewport(0, 0, 512, 512); r.setScissor(0, 0, 512, 512); r.render(sc, cam);
  cam.position.set(0, 0, 10 * fv); cam.rotation.set(0, fv > 0 ? 0 : Math.PI, 0); cam.updateMatrixWorld(); r.setViewport(512, 0, 512, 512); r.setScissor(512, 0, 512, 512); r.render(sc, cam);
  window.__imp = [r.domElement.toDataURL('image/png'), sz.toArray().join(',')]; } catch (e) { window.__imp = 'ERR ' + e.message; } }, undefined, (e) => { window.__imp = 'ERR ' + e.message; });
