import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const PREVIEWABLE_FORMATS = new Set(["GLB", "GLTF", "OBJ", "STL", "FBX", "PLY"]);

export function canPreviewFormat(format) {
  return PREVIEWABLE_FORMATS.has((format || "").toUpperCase());
}

function createGltfLoader() {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.186.0/examples/jsm/libs/draco/gltf/");
  return new GLTFLoader()
    .setDRACOLoader(dracoLoader)
    .setMeshoptDecoder(MeshoptDecoder);
}

async function parseModelSource({ url, buffer, format }) {
  const fmt = (format || "GLB").toUpperCase();

  if (fmt === "GLB" || fmt === "GLTF") {
    const loader = createGltfLoader();
    const gltf = buffer
      ? await loader.parseAsync(buffer, "")
      : await loader.loadAsync(url);
    return { root: gltf.scene, animations: gltf.animations || [] };
  }

  if (fmt === "OBJ") {
    const loader = new OBJLoader();
    const text = buffer
      ? new TextDecoder().decode(buffer)
      : await (await fetch(url)).text();
    const obj = loader.parse(text);
    obj.traverse((child) => {
      if (child.isMesh && !child.material) {
        child.material = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5, metalness: 0.1 });
      }
    });
    return { root: obj, animations: [] };
  }

  if (fmt === "STL") {
    const loader = new STLLoader();
    const rawBuffer = buffer || (await (await fetch(url)).arrayBuffer());
    const geometry = loader.parse(rawBuffer);
    if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.2 }),
    );
    return { root: mesh, animations: [] };
  }

  if (fmt === "FBX") {
    const loader = new FBXLoader();
    const rawBuffer = buffer || (await (await fetch(url)).arrayBuffer());
    const obj = loader.parse(rawBuffer, "");
    return { root: obj, animations: obj.animations || [] };
  }

  if (fmt === "PLY") {
    const loader = new PLYLoader();
    const rawBuffer = buffer || (await (await fetch(url)).arrayBuffer());
    const geometry = loader.parse(rawBuffer);
    for (const name of Object.keys(geometry.attributes)) {
      const attr = geometry.getAttribute(name);
      if (attr.array instanceof Float64Array) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(attr.array, attr.itemSize));
      }
    }
    if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      vertexColors: geometry.hasAttribute("color"),
      roughness: 0.5,
    });
    return { root: new THREE.Mesh(geometry, material), animations: [] };
  }

  throw new Error(`3D preview unavailable for .${fmt.toLowerCase()} files`);
}

export function normalizeAndMeasure(root) {
  const wrapper = new THREE.Group();
  wrapper.add(root);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = 2.4 / maxDim;

  root.scale.multiplyScalar(scale);
  root.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );
  wrapper.updateMatrixWorld(true);

  let triangles = 0;
  let vertices = 0;
  let meshes = 0;

  root.traverse((child) => {
    if (child.isMesh) {
      meshes += 1;
      child.castShadow = true;
      child.receiveShadow = true;
      const geom = child.geometry;
      if (geom) {
        const pos = geom.getAttribute("position");
        if (pos) vertices += pos.count;
        if (geom.index) {
          triangles += Math.round(geom.index.count / 3);
        } else if (pos) {
          triangles += Math.round(pos.count / 3);
        }
      }
    }
  });

  const normalizedBox = new THREE.Box3().setFromObject(wrapper);
  const normalizedCenter = normalizedBox.getCenter(new THREE.Vector3());

  return {
    wrapper,
    center: normalizedCenter,
    stats: { triangles, vertices, meshes },
  };
}

export function disposeObjectSubtree(object) {
  if (!object) return;
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const val of Object.values(mat)) {
          if (val?.isTexture) val.dispose();
        }
        mat.dispose();
      }
    }
    if (typeof child.dispose === "function" && child !== object) {
      child.dispose();
    }
  });
}

export class ModelViewport {
  constructor(container, options = {}) {
    this.container = container;
    this.preserveDrawingBuffer = Boolean(options.preserveDrawingBuffer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c10);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 100);
    this.camera.position.set(2.8, 2.0, 3.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: this.preserveDrawingBuffer,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.85;
    room.dispose();
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotate = options.autoRotate ?? true;
    this.controls.autoRotateSpeed = 1.6;
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 15;

    this.setupLights();

    this.grid = new THREE.GridHelper(6, 18, 0x333945, 0x1b1f27);
    this.grid.position.y = -0.002;
    this.scene.add(this.grid);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.currentGroup = null;
    this.mixer = null;
    this.animations = [];
    this.activeAction = null;
    this.animPlaying = true;
    this.wireframe = false;
    this.defaultTarget = new THREE.Vector3(0, 0.9, 0);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x1f242d, 0.55);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.position.set(4, 6, 4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xfdba74, 0.9);
    this.rimLight.position.set(-4, 3, -4);
    this.scene.add(this.rimLight);
  }

  setLightingPreset(preset) {
    if (preset === "sunset") {
      this.scene.background = new THREE.Color(0x14100d);
      this.keyLight.color.setHex(0xffa96b);
      this.keyLight.intensity = 2.6;
      this.rimLight.color.setHex(0x94a3b8);
      this.rimLight.intensity = 1.0;
      this.hemiLight.color.setHex(0xfef3c7);
      this.scene.environmentIntensity = 0.75;
    } else if (preset === "arctic") {
      this.scene.background = new THREE.Color(0x090e14);
      this.keyLight.color.setHex(0xe0f2fe);
      this.keyLight.intensity = 2.4;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.4;
      this.hemiLight.color.setHex(0xbae6fd);
      this.scene.environmentIntensity = 0.75;
    } else if (preset === "bright") {
      this.scene.background = new THREE.Color(0xe5e7eb);
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 2.5;
      this.rimLight.color.setHex(0xd1d5db);
      this.rimLight.intensity = 0.9;
      this.hemiLight.color.setHex(0xffffff);
      this.scene.environmentIntensity = 1.0;
    } else {
      this.scene.background = new THREE.Color(0x0b0c10);
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 2.2;
      this.rimLight.color.setHex(0xfdba74);
      this.rimLight.intensity = 0.9;
      this.hemiLight.color.setHex(0xf1f5f9);
      this.scene.environmentIntensity = 0.85;
    }
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  setGridVisible(visible) {
    this.grid.visible = visible;
  }

  setWireframe(enabled) {
    this.wireframe = enabled;
    if (!this.currentGroup) return;
    this.currentGroup.traverse((child) => {
      if (child.isMesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          m.wireframe = enabled;
        });
      }
    });
  }

  resetCamera() {
    this.controls.target.copy(this.defaultTarget);
    this.camera.position.set(
      this.defaultTarget.x + 2.6,
      this.defaultTarget.y + 1.4,
      this.defaultTarget.z + 2.8,
    );
    this.controls.update();
  }

  async loadModel(source) {
    this.clearModel();
    const { root, animations } = await parseModelSource(source);
    const { wrapper, center, stats } = normalizeAndMeasure(root);

    this.currentGroup = wrapper;
    this.scene.add(wrapper);
    this.defaultTarget.copy(center);
    this.resetCamera();

    if (this.wireframe) this.setWireframe(true);

    this.animations = animations;
    if (animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(root);
      this.playAnimation(0);
    }

    return {
      ...stats,
      animations: animations.map((clip, i) => ({
        index: i,
        name: clip.name || `Clip ${i + 1}`,
      })),
    };
  }

  playAnimation(index) {
    if (!this.mixer || !this.animations[index]) return;
    if (this.activeAction) this.activeAction.stop();
    this.activeAction = this.mixer.clipAction(this.animations[index]);
    this.activeAction.play();
    this.animPlaying = true;
  }

  toggleAnimation() {
    if (!this.activeAction) return false;
    this.animPlaying = !this.animPlaying;
    this.activeAction.paused = !this.animPlaying;
    return this.animPlaying;
  }

  clearModel() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
      this.activeAction = null;
      this.animations = [];
    }
    if (this.currentGroup) {
      this.scene.remove(this.currentGroup);
      disposeObjectSubtree(this.currentGroup);
      this.currentGroup = null;
    }
  }

  captureSnapshot(width = 480, height = 360) {
    this.renderer.render(this.scene, this.camera);
    const srcCanvas = this.renderer.domElement;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");

    const srcAspect = srcCanvas.width / srcCanvas.height;
    const dstAspect = width / height;
    let sx = 0, sy = 0, sw = srcCanvas.width, sh = srcCanvas.height;
    if (srcAspect > dstAspect) {
      sw = sh * dstAspect;
      sx = (srcCanvas.width - sw) / 2;
    } else {
      sh = sw / dstAspect;
      sy = (srcCanvas.height - sh) / 2;
    }

    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, width, height);
    return out.toDataURL("image/png");
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  renderFrame() {
    this.timer.update();
    const delta = this.timer.getDelta();
    this.controls.update(delta);
    if (this.mixer && this.animPlaying) {
      this.mixer.update(delta);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.resizeObserver.disconnect();
    this.timer.dispose();
    this.controls.dispose();
    this.clearModel();
    this.envRT?.dispose();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

export class ModelThumbnailer {
  constructor() {
    this.queue = Promise.resolve();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.envRT = null;
  }

  ensureRenderer() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(480, 360);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d0f13);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.9;
    room.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e242d, 0.55);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 6, 4);
    const rim = new THREE.DirectionalLight(0xfdba74, 0.9);
    rim.position.set(-4, 2, -3);
    this.scene.add(hemi, key, rim);

    this.camera = new THREE.PerspectiveCamera(42, 480 / 360, 0.05, 50);
  }

  renderThumbnail(source) {
    const task = this.queue.then(async () => {
      this.ensureRenderer();
      const { root } = await parseModelSource(source);
      const { wrapper, center, stats } = normalizeAndMeasure(root);
      this.scene.add(wrapper);

      this.camera.position.set(center.x + 2.4, center.y + 1.25, center.z + 2.55);
      this.camera.lookAt(center);
      this.renderer.render(this.scene, this.camera);

      const dataUrl = this.renderer.domElement.toDataURL("image/png");
      this.scene.remove(wrapper);
      disposeObjectSubtree(wrapper);
      return { dataUrl, stats };
    });

    this.queue = task.catch(() => {});
    return task;
  }
}
