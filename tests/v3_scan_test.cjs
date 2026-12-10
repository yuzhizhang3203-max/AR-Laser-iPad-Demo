const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const path = require('path');

class Vec {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(p) { return this.set(p.x, p.y, p.z); }
  clone() { return new Vec(this.x, this.y, this.z); }
  add(p) { return this.set(this.x + p.x, this.y + p.y, this.z + p.z); }
  addVectors(a, b) { return this.copy(a).add(b); }
  subVectors(a, b) { return this.set(a.x - b.x, a.y - b.y, a.z - b.z); }
  multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { return this.multiplyScalar(1 / this.length()); }
  distanceTo(p) { return this.clone().subVectors(this, p).length(); }
  setFromMatrixPosition(m) { return this.set(m.values[12], m.values[13], m.values[14]); }
}
class Quat {
  set(x, y, z, w) { Object.assign(this, { x, y, z, w }); return this; }
  copy(q) { Object.assign(this, q); return this; }
  setFromUnitVectors() { return this; }
}
class Obj {
  constructor() {
    this.children = []; this.position = new Vec(); this.quaternion = new Quat();
    this.matrix = { values: [], fromArray(a) { this.values = a; } };
  }
  add(o) { this.children.push(o); }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); }
  addEventListener(type, cb) { this[type] = cb; }
}
class Geometry {
  rotateX() { return this; }
  dispose() { this.disposed = true; }
}
class Material { constructor(params) { Object.assign(this, params); } dispose() { this.disposed = true; } }
class Mesh extends Obj { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; } }
class Camera extends Obj { updateProjectionMatrix() {} }
class Box {
  constructor() { this.min = new Vec(Infinity, Infinity, Infinity); this.max = new Vec(-Infinity, -Infinity, -Infinity); }
  expandByPoint(p) {
    for (const k of ['x', 'y', 'z']) { this.min[k] = Math.min(this.min[k], p[k]); this.max[k] = Math.max(this.max[k], p[k]); }
  }
  getCenter(v) { return v.addVectors(this.min, this.max).multiplyScalar(0.5); }
  getSize(v) { return v.subVectors(this.max, this.min); }
}
class Element {
  constructor() {
    this.clientWidth = 210; this.clientHeight = 140; this.style = {}; this.events = {};
    this.classList = { toggle: (key, value) => { this[key] = value; }, contains: key => !!this[key] };
  }
  addEventListener(type, cb) { this.events[type] = cb; }
  appendChild() {}
  prepend() {}
  focus() {}
}
const elements = new Map();
const document = {
  body: new Element(),
  createElement: () => new Element(),
  getElementById(id) { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); }
};
const source = { cancelled: false, cancel() { this.cancelled = true; } };
const session = {
  domOverlayState: { type: 'screen' },
  requestReferenceSpace: async () => ({}),
  requestHitTestSource: async () => source
};
class Renderer {
  constructor() {
    this.domElement = new Element();
    this.xr = {
      getController: () => new Obj(), addEventListener(type, cb) { this[type] = cb; },
      getReferenceSpace: () => ({}), getSession: () => session
    };
  }
  setPixelRatio() {} setSize() {} setAnimationLoop(fn) { this.loop = fn; } render() {}
}
class Controls {
  constructor(camera) { this.object = camera; this.target = new Vec(); }
  update() {}
}
const THREE = {
  Vector3: Vec, Quaternion: Quat, Scene: Obj, Group: Obj, Mesh,
  PerspectiveCamera: Camera, WebGLRenderer: Renderer, Box3: Box,
  Color: class {}, GridHelper: Obj, ArrowHelper: Obj,
  RingGeometry: Geometry, CircleGeometry: Geometry, CylinderGeometry: Geometry,
  SphereGeometry: Geometry, BufferGeometry: Geometry, MeshBasicMaterial: Material
};
const context = { THREE, OrbitControls: Controls, ARButton: { createButton: () => new Element() }, document,
  window: { innerWidth: 1024, innerHeight: 768, devicePixelRatio: 1, addEventListener() {} },
  performance: { now: () => context.time }, time: 1000, console, assert };
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index_V3.html'), 'utf8');
const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
assert(match);
const script = match[1].replace(/^\s*import .*;$/gm, '');
const tests = `
(async () => {
  renderer.xr.sessionstart();
  await requestHitTest(xrSession);
  assert.strictEqual(hitTestSource, sourceForTest);
  let timestamp = 100;
  function hit(x, y, z, vertical = true) {
    timestamp += 200;
    const matrix = vertical
      ? [1,0,0,0,0,0,1,0,0,-1,0,0,x,y,z,1]
      : [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
    render(timestamp, {
      getViewerPose: () => ({ transform: { position: {x: 2,y: 1,z: 3}, orientation: {x: 0,y: 0,z: 0,w: 1} } }),
      getHitTestResults: () => [{ getPose: () => ({ transform: { matrix } }) }]
    });
  }
  hit(0, 0, 0, false);
  onScreenTap();
  assert.strictEqual(floorY, 0);
  assert.strictEqual(mapGrid.visible, true);
  assert.strictEqual(mapData.children.length, 1);
  assert.strictEqual(mapDevice.position.x, 2);
  for (let i=0;i<8;i++) hit(i * 0.06, 0, 0, false);
  assert.strictEqual(wallSegments.length, 0, 'floor cannot create a wall');
  for (let i=0;i<7;i++) hit(i * 0.06, 1, 2);
  assert.strictEqual(wallSegments.length, 1);
  assert.strictEqual(document.getElementById('val-length').innerText, '0.360');
  assert.strictEqual(mapData.children.length, 3);
  assert.strictEqual(wallSegments[0].start.y, 1.2);
  const saved = fitWall([
    new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.1, 1, 0.1),
    new THREE.Vector3(0.2, 1, -0.1), new THREE.Vector3(0.3, 1, 0.1),
    new THREE.Vector3(0.4, 1, -0.1)
  ]);
  assert.strictEqual(saved, null, 'non-collinear samples must not be accepted');
  window.changeHeight(0.1);
  assert(Math.abs(wallSegments[0].start.y - 1.3) < 1e-9);
  assert(Math.abs(mapData.children[1].position.y - 1.3) < 1e-9);
  for (let i=0;i<7;i++) hit(0.36, 1, 2 + i * 0.06);
  assert.strictEqual(wallSegments.length, 2, 'perpendicular wall is a separate segment');
  assert(Number(document.getElementById('val-length').innerText) < 0.8);
  hit(2, 1, 2);
  assert.strictEqual(wallSegments.length, 2, 'unscanned gap cannot become a segment');
  window.calibrateWall();
  assert(calibrationPending);
  document.getElementById('map-panel').events.touchstart();
  onScreenTap();
  assert.strictEqual(calibrations, 0, 'UI interaction cannot calibrate');
  time += 501;
  hit(2, 0, 2, false);
  onScreenTap();
  assert.strictEqual(calibrations, 0, 'floor cannot calibrate a wall');
  hit(2, 1, 2);
  onScreenTap();
  assert.strictEqual(calibrations, 1);
  assert.strictEqual(calibrationPending, false);
  window.calibrateWall();
  hit(2, 1, 2);
  onScreenTap();
  assert.strictEqual(calibrations, 2);
  assert(document.getElementById('calibrate-wall').disabled);
  window.calibrateWall();
  assert.strictEqual(calibrationPending, false);
  document.getElementById('map-expand').events.click();
  assert.strictEqual(mapControls.enabled, true);
  onScreenTap();
  assert.strictEqual(calibrations, 2);
  document.getElementById('map-close').events.click();
  assert.strictEqual(mapControls.enabled, false);
  let prevented = false;
  document.getElementById('map-panel').events.beforexrselect({preventDefault() { prevented = true; }});
  assert(prevented);
  render(timestamp + 200, { getViewerPose: () => null, getHitTestResults: () => [] });
  assert(trackingLost);
  assert.strictEqual(scanSamples.length, 0);
  window.resetAll();
  assert.strictEqual(mapData.children.length, 0);
  assert.strictEqual(mapGrid.visible, false);
  assert.strictEqual(document.getElementById('val-points').innerText, '0');
  assert.strictEqual(calibrations, 0);
  hit(1, 0, 0, false);
  onScreenTap();
  renderer.xr.sessionend();
  assert.strictEqual(floorY, null);
  assert.strictEqual(mapDevice.visible, false);
  assert.strictEqual(sourceForTest.cancelled, true);
  console.log('V3 flow: floor rejection, wall fitting, height, corners, gaps, calibration, map, tracking loss, reset passed');
})()
`;
context.sourceForTest = source;
vm.runInNewContext(script + tests, context).catch(error => { console.error(error); process.exitCode = 1; });
