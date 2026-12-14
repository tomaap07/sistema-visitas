import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, CanvasTexture, Color,
  CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PointLight, Raycaster, RingGeometry, Scene, Vector2, Vector3, WebGLRenderer,
  GLTFLoader, OrbitControls, cloneSkeleton,
} from './vendor/three-recepcion.min.js';

const door = new Vector3(0, 0, -4.35);
const aisle = new Vector3(0, 0, -2.95);
const up = new Vector3(0, 1, 0);
const cameraTarget = new Vector3(0, 0.55, -0.2);
const homeOffset = new Vector3(7.2, 6.8, 10.65);
const slots = [-2.9, -1.5, 1.5, 2.9].flatMap(x =>
  [-1.95, -0.55, 0.85, 2.25].map(z => new Vector3(x, 0, z)));
// Fill the front, then alternate across the central walkway.
slots.sort((a, b) => b.z - a.z || Math.abs(a.x) - Math.abs(b.x) || a.x - b.x);

function makeRoom(scene) {
  const room = new Group();
  const stone = new MeshStandardMaterial({color: 0x233c48, roughness: 0.83});
  const darkStone = new MeshStandardMaterial({color: 0x0e202e, roughness: 0.89});
  const trim = new MeshStandardMaterial({color: 0x56787d, roughness: 0.61, metalness: 0.25});
  const warm = new MeshBasicMaterial({color: 0xd7a463});
  const cyan = new MeshBasicMaterial({color: 0x77cfcc});
  const deepCyan = new MeshBasicMaterial({color: 0x31676d});
  const box = new BoxGeometry(1, 1, 1);
  const tile = [0x203a45, 0x2b4650, 0x25404a].map(color =>
    new MeshStandardMaterial({color, roughness: 0.78}));

  function block(material, x, y, z, width, height, depth, angle = 0) {
    const mesh = new Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.rotation.z = angle;
    room.add(mesh);
    return mesh;
  }

  block(darkStone, 0, -0.58, -0.5, 9.35, 0.48, 8.7);
  block(trim, 0, -0.32, -0.5, 9.49, 0.09, 8.83);
  block(stone, 0, -0.19, -0.5, 9.26, 0.22, 8.63);
  for (let column = 0; column < 9; column++) {
    for (let row = 0; row < 8; row++) {
      block(tile[(column * 7 + row * 5 + column * row) % tile.length],
        column - 4, -0.06, row - 4, 0.98, 0.11, 0.98);
    }
  }
  for (const side of [-1, 1]) {
    block(deepCyan, side * 4.56, -0.06, -0.5, 0.045, 0.09, 8.25);
    block(deepCyan, side * 0.65, 0.007, -0.55, 0.024, 0.012, 7.1);
    block(stone, side * 2.72, 0.14, -4.54, 3.3, 0.28, 0.49);
    block(darkStone, side * 2.8, 1.2, -4.62, 3.15, 2.35, 0.24);
    block(trim, side * 2.8, 2.43, -4.62, 3.15, 0.1, 0.29);
    for (const x of [1.5, 3.75]) {
      block(trim, side * x, 0.18, -4.29, 0.58, 0.36, 0.54);
      block(stone, side * x, 1.42, -4.29, 0.34, 2.45, 0.32);
      block(trim, side * x, 2.69, -4.29, 0.55, 0.19, 0.47);
      block(cyan, side * x, 2.03, -4.105, 0.095, 0.38, 0.04);
      block(deepCyan, side * x, 1.74, -4.101, 0.046, 0.15, 0.04);
    }
    block(deepCyan, side * 2.65, 1.24, -4.47, 0.05, 1.16, 0.025);
    block(warm, side * 2.65, 1.89, -4.46, 0.19, 0.19, 0.03, Math.PI / 4);
    block(stone, side * 4.17, 0.2, 1.7, 0.6, 0.4, 0.7);
    block(trim, side * 4.17, 0.46, 1.7, 0.24, 0.19, 0.3);
    block(warm, side * 4.17, 0.59, 1.7, 0.13, 0.11, 0.15);
  }
  const inlay = new RingGeometry(0.29, 0.306, 32);
  const inlayMaterial = new MeshBasicMaterial({color: 0x41656c});
  for (const slot of slots) {
    const ring = new Mesh(inlay, inlayMaterial);
    ring.position.set(slot.x, 0.013, slot.z);
    ring.rotation.x = -Math.PI / 2;
    room.add(ring);
  }

  const portal = new MeshStandardMaterial({
    color: 0x122e3d, emissive: 0x2c8584, emissiveIntensity: 0.42, roughness: 0.85,
  });
  block(portal, 0, 1.12, -4.64, 1.98, 2.22, 0.11);
  block(cyan, 0, 0.019, -4.34, 1.78, 0.025, 0.12);
  for (const side of [-1, 1]) {
    block(trim, side * 1.055, 0.79, -4.42, 0.22, 1.58, 0.39);
    block(cyan, side * 0.916, 0.79, -4.45, 0.028, 1.56, 0.06);
  }
  // The voussoirs form the upper half of the door arch.
  for (let index = 0; index < 13; index++) {
    const angle = Math.PI * index / 12;
    block(trim, 1.05 * Math.cos(angle), 1.57 + 1.05 * Math.sin(angle), -4.42,
      0.25, 0.28, 0.38, angle);
  }
  block(warm, 0, 2.78, -4.18, 0.18, 0.18, 0.04, Math.PI / 4);
  block(trim, 0, -0.52, 3.83, 2.25, 0.12, 0.28);
  block(deepCyan, 0, -0.315, 3.969, 3.95, 0.029, 0.024);

  const lighting = new PointLight(0x62ecde, 19, 9, 2);
  lighting.position.set(0, 1.55, -3.65);
  room.add(lighting);
  scene.add(room);
  return portal;
}

function makeShadow() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 32;
  const context = surface.getContext('2d');
  const gradient = context.createRadialGradient(16, 16, 2, 16, 16, 15);
  gradient.addColorStop(0, '#000b13af');
  gradient.addColorStop(1, '#000b1300');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new MeshBasicMaterial({map: new CanvasTexture(surface), transparent: true, depthWrite: false});
}

export async function createScene(viewport, onSelect, onLost) {
  const url = new URL('./modelos/caballero-plewr.glb', import.meta.url);
  const { scene: source } = await new GLTFLoader().loadAsync(url.href);
  let renderer;
  try {
    renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'low-power'});
  } catch (error) {
    disposeResources(source);
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.29;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', onLost);
  viewport.replaceChildren(canvas);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xb4efff, 0x4e4e5f, 1.75));
  scene.add(new AmbientLight(0xb7cde1, 0.55));
  const key = new DirectionalLight(0xffe5ca, 2.65);
  key.position.set(3, 7, 5);
  scene.add(key);
  const rim = new DirectionalLight(0x5cdef0, 1.35);
  rim.position.set(-4, 4, -3);
  scene.add(rim);
  const portal = makeRoom(scene);
  const camera = new PerspectiveCamera(39, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(cameraTarget);
  controls.enablePan = false;
  controls.minDistance = 4.8;
  controls.maxDistance = 29;
  controls.minPolarAngle = 0.37;
  controls.maxPolarAngle = 1.3;
  controls.minAzimuthAngle = -1.08;
  controls.maxAzimuthAngle = 1.08;
  controls.zoomSpeed = 0.8;

  const shadowMaterial = makeShadow();
  const shadowGeometry = new PlaneGeometry(1.35, 1.12);
  const ringGeometry = new RingGeometry(0.43, 0.48, 48);
  const ringMaterial = new MeshBasicMaterial({color: new Color(0xf7c978)});
  const hitGeometry = new CylinderGeometry(0.45, 0.42, 1.23, 8);
  const hitMaterial = new MeshBasicMaterial({visible: false});
  const boundingBox = new Box3().setFromObject(source, true);
  const mid = boundingBox.getCenter(new Vector3());
  const unitScale = 1.22 / Math.max(0.01, boundingBox.max.y - boundingBox.min.y);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const characters = new Map();
  const departing = new Set();
  const ray = new Raycaster();
  let selectedId, pointerDown, nextFrame = 0;
  let visible = true;
  let disposed = false;

  function makeCharacter(id, slot) {
    const group = new Group();
    const pivot = new Group();
    const model = cloneSkeleton(source);
    model.position.add(new Vector3(-mid.x, -boundingBox.min.y, -mid.z).multiplyScalar(unitScale));
    model.scale.multiplyScalar(unitScale);
    model.rotation.y = -Math.PI / 2;
    pivot.add(model);
    const shadow = new Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.024;
    const ring = new Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.visible = false;
    const hit = new Mesh(hitGeometry, hitMaterial);
    hit.userData.visitId = id;
    hit.position.y = 0.61;
    group.add(shadow, ring, pivot, hit);
    const legs = ['Bone003', 'Bone005'].flatMap(name => {
      const bone = model.getObjectByName(name);
      return bone ? [{bone, rest: bone.quaternion.clone()}] : [];
    });
    group.position.copy(slots[slot]);
    group.rotation.y = 0.23;
    scene.add(group);
    return {group, pivot, ring, hit, legs, slot, movement: undefined};
  }

  function highlight(id) {
    selectedId = id;
    for (const [key, character] of characters) character.ring.visible = key === id;
    draw();
  }

  function removeCharacter(character) {
    character.group.traverse(node => { if (node.isSkinnedMesh) node.skeleton.dispose(); });
    character.group.removeFromParent();
  }

  function animate(character, points, exiting) {
    const path = [character.group.position.clone(), ...points];
    const lengths = path.slice(1).map((point, index) => point.distanceTo(path[index]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    character.movement = {path, lengths, total, start: performance.now(), exiting};
  }

  function advance(character, now) {
    const movement = character.movement;
    if (!movement) return false;
    const {path, lengths, total, start, exiting} = movement;
    const distance = motion.matches ? total : (now - start) * 0.0039;
    if (distance >= total) {
      character.group.position.copy(path.at(-1));
      character.group.rotation.y = 0.23;
      character.pivot.position.y = 0;
      for (const {bone, rest} of character.legs) bone.quaternion.copy(rest);
      character.movement = undefined;
      if (exiting) {
        departing.delete(character);
        removeCharacter(character);
      }
      return false;
    }
    let index = 0;
    let covered = 0;
    while (distance >= covered + lengths[index]) covered += lengths[index++];
    const origin = path[index];
    const destination = path[index + 1];
    character.group.position.lerpVectors(origin, destination, (distance - covered) / lengths[index]);
    character.group.rotation.y = Math.atan2(destination.x - origin.x, destination.z - origin.z);
    const stride = distance * 10;
    character.pivot.position.y = Math.abs(Math.sin(stride)) * 0.058;
    character.legs.forEach(({bone, rest}, side) => {
      bone.quaternion.copy(rest);
      bone.rotateZ(Math.sin(stride + side * Math.PI) * 0.53);
    });
    return true;
  }

  function draw(now = performance.now()) {
    if (disposed || !visible || !viewport.clientWidth) return;
    let moving = false;
    for (const character of [...characters.values(), ...departing]) {
      moving = advance(character, now) || moving;
    }
    viewport.dataset.characters = String(characters.size);
    viewport.dataset.departing = String(departing.size);
    portal.emissiveIntensity = moving ? 0.65 : 0.34;
    renderer.render(scene, camera);
    if (moving && !nextFrame) {
      nextFrame = requestAnimationFrame(time => {
        nextFrame = 0;
        draw(time);
      });
    }
  }

  function sync(ids, previous, current) {
    const wanted = new Set(ids);
    for (const [id, character] of characters) {
      if (wanted.has(id)) continue;
      characters.delete(id);
      if (previous?.has(id) && !current.has(id) && !motion.matches) {
        character.ring.visible = false;
        const lane = new Vector3(0, 0, character.group.position.z);
        animate(character, [lane, aisle, door], true);
        departing.add(character);
      } else {
        removeCharacter(character);
      }
    }
    const occupied = new Set([...characters.values()].map(character => character.slot));
    for (const id of ids) {
      if (characters.has(id)) continue;
      const slot = slots.findIndex((_, index) => !occupied.has(index));
      occupied.add(slot);
      const character = makeCharacter(id, slot);
      characters.set(id, character);
      if (previous && !previous.has(id) && !motion.matches) {
        character.group.position.copy(door);
        animate(character, [aisle, new Vector3(0, 0, slots[slot].z), slots[slot]], false);
      }
    }
    highlight(selectedId);
  }

  function resetCamera() {
    controls.target.copy(cameraTarget);
    const scale = camera.aspect < 1.36 ? 1.36 / camera.aspect : 1;
    camera.position.copy(homeOffset).multiplyScalar(Math.min(1.87, scale)).add(cameraTarget);
    controls.update();
  }

  function moveCamera(action) {
    const delta = camera.position.clone().sub(controls.target);
    if (action === 'reset') {
      resetCamera();
    } else {
      if (action === 'closer' || action === 'farther') {
        const distance = delta.length() * (action === 'closer' ? 0.83 : 1.2);
        delta.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, distance)));
      } else {
        delta.applyAxisAngle(up, action === 'left' ? -0.26 : 0.26);
      }
      camera.position.copy(controls.target).add(delta);
      controls.update();
    }
    draw();
  }

  canvas.addEventListener('pointerdown', event => {
    pointerDown = event.isPrimary && event.button === 0
      ? new Vector2(event.clientX, event.clientY) : undefined;
  });
  canvas.addEventListener('pointercancel', () => { pointerDown = undefined; });
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || !pointerDown) return;
    const {clientX, clientY} = event;
    const origin = pointerDown;
    pointerDown = undefined;
    if (origin.distanceTo(new Vector2(clientX, clientY)) > 8) return;
    const bounds = canvas.getBoundingClientRect();
    const point = new Vector2((clientX - bounds.left) / bounds.width * 2 - 1,
      1 - (clientY - bounds.top) / bounds.height * 2);
    ray.setFromCamera(point, camera);
    const [picked] = ray.intersectObjects([...characters.values()].map(character => character.hit), false);
    if (picked) onSelect(picked.object.userData.visitId);
  });

  function resize() {
    const {clientWidth: width, clientHeight: height} = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  const size = new ResizeObserver(resize);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    draw();
  });
  resize();
  resetCamera();
  controls.addEventListener('change', () => draw());
  size.observe(viewport);
  intersection.observe(viewport);

  return {
    sync,
    highlight,
    moveCamera,
    dispose() {
      disposed = true;
      cancelAnimationFrame(nextFrame);
      canvas.removeEventListener('webglcontextlost', onLost);
      controls.dispose();
      size.disconnect();
      intersection.disconnect();
      for (const character of [...characters.values(), ...departing]) removeCharacter(character);
      disposeResources(scene);
      disposeResources(source);
      for (const geometry of [shadowGeometry, ringGeometry, hitGeometry]) geometry.dispose();
      shadowMaterial.map.dispose();
      for (const material of [shadowMaterial, ringMaterial, hitMaterial]) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function disposeResources(root) {
  const resources = new Set();
  root.traverse(object => {
    if (!object.isMesh) return;
    resources.add(object.geometry);
    for (const material of [object.material].flat()) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) resources.add(value);
      }
    }
    if (object.isSkinnedMesh) resources.add(object.skeleton);
  });
  for (const resource of resources) resource.dispose();
}
