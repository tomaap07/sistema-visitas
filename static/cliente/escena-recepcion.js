import {
  ACESFilmicToneMapping, AmbientLight, Box3, BoxGeometry, CanvasTexture, Color,
  CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PointLight, Raycaster, RingGeometry, Scene, Shape, ShapeGeometry, Vector2, Vector3, WebGLRenderer,
  GLTFLoader, OrbitControls, cloneSkeleton,
} from './vendor/three-recepcion.min.js?v=2';

const door = new Vector3(0, 0, -4.55);
const aisle = new Vector3(0, 0, -2.95);
const up = new Vector3(0, 1, 0);
const cameraTarget = new Vector3(0, 0.55, -0.2);
const homeOffset = new Vector3(7.6, 7.25, 11.25);
const slots = [-2.9, -1.5, 1.5, 2.9].flatMap(x =>
  [-1.95, -0.55, 0.85, 2.25].map(z => new Vector3(x, 0, z)));
// Fill the front, then alternate across the central walkway.
slots.sort((a, b) => b.z - a.z || Math.abs(a.x) - Math.abs(b.x) || a.x - b.x);

function makeRoom(scene, {wall, floor, detail}) {
  const room = new Group();
  const stone = new MeshStandardMaterial({color: 0x253746, roughness: 0.83});
  const darkStone = new MeshStandardMaterial({color: 0x101a27, roughness: 0.89});
  const trim = new MeshStandardMaterial({color: 0x84939e, roughness: 0.64, metalness: 0.21});
  const bronze = new MeshStandardMaterial({color: 0x907454, roughness: 0.61, metalness: 0.25});
  const warm = new MeshBasicMaterial({color: 0xddae75});
  const cyan = new MeshBasicMaterial({color: 0x77cfcc});
  const deepCyan = new MeshBasicMaterial({color: 0x31676d});
  const windowLight = new MeshBasicMaterial({color: 0x4c859c});
  const windowPane = new MeshStandardMaterial({color: 0x182b40, emissive: 0x1a4761});
  const box = new BoxGeometry(1, 1, 1);

  for (const [model, tint] of [[wall, 0x748d9c], [floor, 0x658b9c], [detail, 0x7893a3]]) {
    model.traverse(mesh => {
      if (mesh.isMesh) mesh.material.color.multiply(new Color(tint));
    });
  }

  function block(material, x, y, z, width, height, depth, angle = 0) {
    const mesh = new Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.rotation.z = angle;
    room.add(mesh);
    return mesh;
  }

  function lancet(width, height) {
    const shape = new Shape();
    shape.moveTo(-width, 0);
    shape.lineTo(width, 0);
    shape.lineTo(width, height * 0.57);
    shape.quadraticCurveTo(width, height * 0.77, 0, height);
    shape.quadraticCurveTo(-width, height * 0.77, -width, height * 0.57);
    shape.closePath();
    return new ShapeGeometry(shape, 12);
  }

  block(darkStone, 0, -0.64, -0.7, 9.46, 0.50, 9.1);
  block(trim, 0, -0.40, -0.7, 9.58, 0.07, 9.23);
  block(stone, 0, -0.28, -0.7, 9.48, 0.22, 9.14);
  block(stone, 0, 0.006, -0.53, 1.29, 0.025, 7.44);
  for (const z of [-2.82, -1.1, 0.65, 2.42]) {
    const marker = block(deepCyan, 0, 0.021, z, 0.11, 0.009, 0.11);
    marker.rotation.y = Math.PI / 4;
  }
  const windowFrame = lancet(0.285, 1.76);
  const pane = lancet(0.224, 1.56);
  for (const side of [-1, 1]) {
    for (const depth of [-2.91, 1.405]) {
      const tile = floor.clone();
      tile.position.set(side * 2.35, -0.32, depth);
      tile.scale.set(1.17, 0.64, 1.076);
      room.add(tile);
    }
    const wing = wall.clone();
    wing.position.set(side * 2.88, 0, -5.06);
    wing.scale.set(0.89, 0.72, 0.70);
    wing.rotation.y = Math.PI;
    room.add(wing);
    for (const x of [side * 2.19, side * 3.61]) {
      const frame = new Mesh(windowFrame, windowLight);
      frame.position.set(x, 0.60, -4.207);
      const glass = new Mesh(pane, windowPane);
      glass.position.set(x, 0.66, -4.199);
      room.add(frame, glass);
      block(trim, x, 1.18, -4.194, 0.032, 1.02, 0.028);
      block(trim, x, 1.05, -4.192, 0.45, 0.025, 0.028);
    }
    const pillar = detail.clone();
    pillar.position.set(side * 4.25, 0, 0.55);
    pillar.scale.set(0.34, 0.34, 0.34);
    room.add(pillar);
    block(darkStone, side * 4.45, 0.13, -1.07, 0.35, 0.25, 4.1);
    block(bronze, side * 4.45, 0.27, -1.07, 0.15, 0.035, 4.04);
    block(deepCyan, side * 0.65, 0.029, -0.55, 0.024, 0.018, 7.05);
    for (const z of [-3.04, 1.96]) {
      block(bronze, side * 4.15, 0.21, z, 0.25, 0.40, 0.25);
      block(warm, side * 4.15, 0.47, z, 0.20, 0.18, 0.20);
      block(trim, side * 4.15, 0.59, z, 0.26, 0.06, 0.26);
    }
  }
  const inlay = new RingGeometry(0.29, 0.306, 32);
  const inlayMaterial = new MeshBasicMaterial({color: 0x41656c});
  for (const slot of slots) {
    const ring = new Mesh(inlay, inlayMaterial);
    ring.position.set(slot.x, 0.028, slot.z);
    ring.rotation.x = -Math.PI / 2;
    room.add(ring);
  }

  // The outline is shared by the lintel, its inlay and the recessed portal.
  const spring = 1.47;
  const opening = 0.92;
  function arch(width, inset = 0) {
    const shape = new Shape();
    shape.moveTo(width, inset);
    shape.lineTo(width, spring);
    shape.absarc(0, spring, width, 0, Math.PI, false);
    shape.lineTo(-width, inset);
    shape.closePath();
    return shape;
  }
  // The bottom of each frame is open. The extruded jambs terminate at the threshold.
  function openFrame(outer, inner, depth, material, z) {
    const shape = new Shape();
    shape.moveTo(outer, 0.024);
    shape.lineTo(outer, spring);
    shape.absarc(0, spring, outer, 0, Math.PI, false);
    shape.lineTo(-outer, 0.024);
    shape.lineTo(-inner, 0.024);
    shape.lineTo(-inner, spring);
    shape.absarc(0, spring, inner, Math.PI, 0, true);
    shape.lineTo(inner, 0.024);
    shape.closePath();
    const mesh = new Mesh(new ExtrudeGeometry(shape, {
      depth, steps: 1, curveSegments: 20, bevelEnabled: false,
    }), material);
    mesh.position.z = z;
    room.add(mesh);
  }
  openFrame(1.23, opening, 0.56, stone, -4.63);
  openFrame(1.20, 1.11, 0.036, trim, -4.092);
  openFrame(1.01, 0.97, 0.04, bronze, -4.091);
  const portal = new MeshStandardMaterial({
    color: 0x14253c, emissive: 0x357b88, emissiveIntensity: 0.42, roughness: 0.78,
  });
  const glass = new Mesh(new ShapeGeometry(arch(opening + 0.01, 0.021), 24), portal);
  glass.position.z = -4.62;
  room.add(glass);
  block(stone, 0, -0.05, -4.48, 2.37, 0.15, 0.94);
  block(bronze, 0, 0.025, -4.049, 2.25, 0.026, 0.068);
  block(cyan, 0, 0.027, -4.05, 1.78, 0.032, 0.028);
  block(warm, 0, 2.655, -4.02, 0.17, 0.17, 0.06, Math.PI / 4);
  block(trim, 0, -0.46, 3.84, 2.45, 0.10, 0.25);

  const lighting = new PointLight(0x67c9e4, 14, 9, 2);
  lighting.position.set(0, 1.12, -4.29);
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
  const loader = new GLTFLoader();
  const paths = ['caballero-plewr.glb', 'mazmorra/template-wall-detail-a.glb',
    'mazmorra/template-floor-layer.glb', 'mazmorra/template-detail.glb'];
  const loaded = await Promise.allSettled(paths.map(path =>
    loader.loadAsync(new URL('./modelos/' + path, import.meta.url).href)));
  const failed = loaded.find(result => result.status === 'rejected');
  if (failed) {
    for (const result of loaded) {
      if (result.status === 'fulfilled') disposeResources(result.value.scene);
    }
    throw failed.reason;
  }
  const [source, wall, floor, detail] = loaded.map(result => result.value.scene);
  let renderer;
  try {
    renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'low-power'});
  } catch (error) {
    disposeResources(source);
    disposeResources(wall);
    disposeResources(floor);
    disposeResources(detail);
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
  const portal = makeRoom(scene, {wall, floor, detail});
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
  const silhouette = new MeshBasicMaterial({color: 0x030508});
  const glowingEyes = new MeshStandardMaterial({
    color: 0xa9d2ef, emissive: 0xe5f6ff, emissiveIntensity: 1.35, toneMapped: false,
  });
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

  function makeCharacter(id, slot, isHistory) {
    const group = new Group();
    const pivot = new Group();
    const model = cloneSkeleton(source);
    if (isHistory) {
      model.traverse(mesh => {
        if (mesh.isMesh) mesh.material = mesh.material.name === 'eyes' ? glowingEyes : silhouette;
      });
    }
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
    character.movement = {path, lengths, total, lastFrame: performance.now(), distance: 0, exiting};
  }

  function advance(character, now) {
    const movement = character.movement;
    if (!movement) return false;
    const {path, lengths, total, exiting} = movement;
    movement.distance += Math.min(50, Math.max(0, now - movement.lastFrame)) * 0.0039;
    movement.lastFrame = now;
    const distance = movement.distance;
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
    character.pivot.position.y = motion.matches ? 0 : Math.abs(Math.sin(stride)) * 0.058;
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

  function sync(ids, previous, current, isHistory = false) {
    const wanted = new Set(ids);
    for (const [id, character] of characters) {
      if (wanted.has(id)) continue;
      characters.delete(id);
      if (previous?.has(id) && !current.has(id)) {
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
      const character = makeCharacter(id, slot, isHistory);
      characters.set(id, character);
      if (previous && !previous.has(id)) {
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
      for (const material of [shadowMaterial, ringMaterial, hitMaterial, silhouette, glowingEyes]) material.dispose();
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
