import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

class Cat3D {
  constructor(container) {
    this.container = container;
    this.ready = false;
    this.spinAngle = 0;
    this.state = {
      walking: false, sleeping: false, eating: false,
      petting: false, dragging: false, inhale: false,
      gulping: false, goggles: false, puff: 0, vx: 0
    };

    const w = 130, h = 130;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.set(0, 0.78, 3.15);
    this.camera.lookAt(0, 0.62, 0);

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const dom = this.renderer.domElement;
    dom.id = 'cat3d-canvas';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.pointerEvents = 'none';
    this.container.appendChild(dom);

    // Warm studio lighting
    this.scene.add(new THREE.AmbientLight(0xffffff, 2.0));
    const key = new THREE.DirectionalLight(0xfff6e8, 1.4);
    key.position.set(2.5, 4.5, 4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xeef6ff, 0.6);
    fill.position.set(-3, 2, -2);
    this.scene.add(fill);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.buildProps();
    this.loadModel();
  }

  buildProps() {
    // Cozy cushion for sleep
    const cushGeo = new THREE.CylinderGeometry(0.72, 0.82, 0.16, 28);
    const cushMat = new THREE.MeshStandardMaterial({ color: 0xf6e3c2, roughness: 0.9 });
    this.cushion = new THREE.Mesh(cushGeo, cushMat);
    this.cushion.position.set(0, 0.08, 0);
    this.cushion.visible = false;
    this.scene.add(this.cushion);

    // Crunchy fish/kibble treat for eat
    this.treatGroup = new THREE.Group();
    const treatMat = new THREE.MeshStandardMaterial({ color: 0xe8a448, roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), treatMat);
    body.scale.set(1.4, 0.65, 0.75);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 8), treatMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.15;
    this.treatGroup.add(body, tail);
    this.treatGroup.position.set(0, 0.74, 0.55);
    this.treatGroup.visible = false;
    this.pivot.add(this.treatGroup);

    // Focus glasses
    this.goggles = new THREE.Group();
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1b, roughness: 0.4, metalness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45, roughness: 0.1 });
    const rimGeo = new THREE.TorusGeometry(0.11, 0.018, 10, 20);
    const glassGeo = new THREE.CircleGeometry(0.10, 16);

    const lRim = new THREE.Mesh(rimGeo, rimMat); lRim.position.set(-0.15, 0.82, 0.48);
    const lGl = new THREE.Mesh(glassGeo, glassMat); lGl.position.set(-0.15, 0.82, 0.48);
    const rRim = new THREE.Mesh(rimGeo, rimMat); rRim.position.set(0.15, 0.82, 0.48);
    const rGl = new THREE.Mesh(glassGeo, glassMat); rGl.position.set(0.15, 0.82, 0.48);
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), rimMat);
    bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.82, 0.49);
    this.goggles.add(lRim, lGl, rRim, rGl, bridge);
    this.goggles.visible = false;
    this.pivot.add(this.goggles);
  }

  loadModel() {
    const texLoader = new THREE.TextureLoader();
    const tex = texLoader.load('model/texture.png', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
    });

    const fbxLoader = new FBXLoader();
    fbxLoader.load('model/cat.fbx', (obj) => {
      // Apply texture cleanly to all meshes
      obj.traverse((child) => {
        if (child.isMesh) {
          child.material = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.72,
            metalness: 0.04
          });
        }
      });

      // Measure bounding box and normalize to height ~ 1.25 units, bottom at y = 0
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = 1.25 / Math.max(size.x, size.y, size.z, 0.001);
      obj.scale.setScalar(scale);

      // Recompute after scale
      obj.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(obj);
      const c2 = new THREE.Vector3();
      box2.getCenter(c2);
      obj.position.set(-c2.x, -box2.min.y, -c2.z);

      this.model = obj;
      this.pivot.add(obj);
      this.ready = true;
      console.log('[Cat3D] loaded cat.fbx size:', size.x.toFixed(2), size.y.toFixed(2), size.z.toFixed(2));
    }, undefined, (err) => {
      console.error('[Cat3D] FBX load error:', err);
    });
  }

  update(dt, sec, st) {
    if (!this.ready) return;

    this.cushion.visible = !!st.sleeping;
    this.treatGroup.visible = !!st.eating && !st.sleeping;
    this.goggles.visible = !!st.goggles && !st.sleeping && !st.walking;

    // Reset base transforms
    let px = 0, py = 0, pz = 0;
    let rx = 0, ry = 0, rz = 0;
    let sx = 1, sy = 1, sz = 1;

    if (st.sleeping) {
      // Curled / lying cozy on cushion
      const br = Math.sin(sec * 1.7);
      py = 0.14;
      rx = 0.35;
      rz = 0.18;
      ry = -0.35;
      sy = 0.85 + br * 0.025;
      sx = 1.06 - br * 0.012;
      sz = 1.06 - br * 0.012;
      this.spinAngle = 0;
    } else if (st.inhale) {
      // Spinning fast like a tornado vacuum!
      this.spinAngle += dt * 18;
      ry = this.spinAngle;
      py = 0.08 + Math.abs(Math.sin(sec * 16)) * 0.08;
      sx = 1.12; sy = 0.94; sz = 1.12;
    } else if (st.walking) {
      // No paws -> turns in a circle (OIIA / Mei Mei spin!) + cute bouncy hop
      const dir = st.vx >= 0 ? 1 : -1;
      this.spinAngle += dt * 11 * dir;
      ry = this.spinAngle;
      const hop = Math.abs(Math.sin(sec * 13));
      py = hop * 0.18;
      rz = Math.sin(sec * 13) * 0.08;
      sy = 1 - hop * 0.06;
      sx = 1 + hop * 0.04;
      sz = 1 + hop * 0.04;
    } else if (st.eating) {
      // Lean forward & bob happily nibbling the fish treat
      this.spinAngle *= 0.82;
      ry = this.spinAngle;
      const chew = Math.abs(Math.sin(sec * 24));
      rx = 0.16 + chew * 0.14;
      py = chew * 0.04;
      sy = 1 - chew * 0.05;
      sx = 1 + chew * 0.05;
      this.treatGroup.position.y = 0.74 + chew * 0.06;
      this.treatGroup.rotation.z = Math.sin(sec * 24) * 0.25;
    } else if (st.petting) {
      // Happy wiggle + gentle circle sway
      this.spinAngle = Math.sin(sec * 7) * 0.45;
      ry = this.spinAngle;
      rz = Math.sin(sec * 12) * 0.12;
      py = Math.abs(Math.sin(sec * 10)) * 0.08;
    } else if (st.dragging) {
      this.spinAngle = Math.sin(sec * 8) * 0.35;
      ry = this.spinAngle;
      rz = Math.sin(sec * 9) * 0.15;
      py = 0.15;
    } else if (st.gulping) {
      this.spinAngle += dt * 8;
      ry = this.spinAngle;
      const g = Math.abs(Math.sin(sec * 14));
      sx = 1 + 0.1 * g; sy = 1 - 0.06 * g; sz = 1 + 0.1 * g;
    } else {
      // Idle: smoothly return to facing front + gentle breathing
      this.spinAngle *= Math.pow(0.02, dt);
      ry = this.spinAngle + Math.sin(sec * 0.9) * 0.12;
      const br = Math.sin(sec * 2.2);
      sy = 1 + br * 0.02;
      sx = 1 - br * 0.01;
      sz = 1 - br * 0.01;
    }

    const puff = 1 + (st.puff || 0) * 0.14;
    this.pivot.position.set(px, py, pz);
    this.pivot.rotation.set(rx, ry, rz);
    this.pivot.scale.set(sx * puff, sy, sz * puff);

    this.renderer.render(this.scene, this.camera);
  }
}

window.Cat3D = Cat3D;
