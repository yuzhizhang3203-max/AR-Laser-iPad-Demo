import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { cameraRay, detectGreenLine, intersectWall } from '../v4-green.mjs';

const width = 96, height = 64;
const plane = (buffer, bytesPerRow, w = width, h = height) =>
  ({ buffer, size: { width: w, height: h, bytesPerRow } });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('packed color finds a tilted green stripe with padded rows and ignores a white stripe', () => {
  const stride = width * 4 + 8;
  const buffer = new Uint8Array(height * stride);
  for (let x = 6; x < 90; x++) {
    const y = Math.round(12 + x * 0.31);
    buffer.set([35, 225, 44, 255], y * stride + x * 4);
    buffer.set([255, 255, 255, 255], 8 * stride + x * 4);
  }
  const result = detectGreenLine({ pixelFormat: 'RGBA32', buffers: [plane(buffer, stride)] });
  assert.equal(result.color, true);
  const [a, b] = result.line.sort((p, q) => p[0] - q[0]);
  assert.ok(a[0] < 10 && b[0] > 85);
  for (const [x, y] of [a, b]) assert.ok(Math.abs(y - (12 + x * 0.31)) < 2);
});

test('Viewer Y + interleaved CbCr base64 detects green; luma alone is not reported as color', () => {
  const y = new Uint8Array(width * height).fill(110);
  const uv = new Uint8Array(width * height / 2).fill(128);
  for (let x = 5; x < 43; x++) uv.set([70, 62], 14 * width + 2 * x);
  const buffers = [
    plane(Buffer.from(y).toString('base64'), width),
    plane(Buffer.from(uv).toString('base64'), width, width / 2, height / 2)
  ];
  const pixelFormatType = 'kCVPixelFormatType_420YpCbCr8BiPlanarFullRange';
  const result = detectGreenLine({ pixelFormatType, buffers });
  assert.equal(result.color, true);
  for (const [, py] of result.line) assert.ok(Math.abs(py - 28.5) < 1);
  const byteWidth = [buffers[0], plane(uv, width, width, height / 2)];
  assert.deepEqual(detectGreenLine({ pixelFormatType, buffers: byteWidth }).line, result.line);
  const missing = detectGreenLine({ pixelFormatType, buffers: buffers.slice(0, 1) });
  assert.equal(missing.color, false);
  assert.match(missing.diagnostic, /Missing CbCr buffer.*1 buffers.*Y: 96x64, stride 96 B, payload 6144 B/);
  assert.equal(detectGreenLine({ pixelFormat: 'GRAY8', buffers: buffers.slice(0, 1) }).color, false);
  uv.fill(128);
  assert.equal(detectGreenLine({ pixelFormatType, buffers: [buffers[0], plane(uv, width, width / 2, height / 2)] }).line, null);
});

test('color diagnostics report which plane failed and include decoded buffer sizes', () => {
  const pixelFormatType = 'kCVPixelFormatType_420YpCbCr8BiPlanarFullRange';
  const y = plane(new Uint8Array(width * height), width);
  const short = plane(new Uint8Array(100), width, width / 2, height / 2);
  const result = detectGreenLine({ pixelFormatType, buffers: [y, short] });
  assert.equal(result.color, false);
  assert.match(result.diagnostic, /CbCr: payload needs at least 3072 B.*2 buffers.*CbCr: 48x32, stride 96 B, payload 100 B/);
  const malformed = { ...short, buffer: '###' };
  assert.match(detectGreenLine({ pixelFormatType, buffers: [y, malformed] }).diagnostic, /CbCr: invalid base64/);
});

test('scaled camera intrinsics and portrait remapping produce metric wall heights', () => {
  const image = { width, height };
  const camera = {
    cameraImageResolution: { width: 192, height: 128 },
    cameraIntrinsics: [200, 0, 0, 0, 200, 0, 95.5, 63.5, 1],
    interfaceOrientation: 3
  };
  const origin = [0, 1.5, 0], wallPoint = [0, 0, -3], normal = [0, 0, 1];
  const project = pixel => intersectWall(origin, cameraRay(pixel, image, camera), wallPoint, normal);
  for (const x of [20, 76]) {
    const hit = project([x, 41.5]);
    close(hit[1], 1.2);
    close(hit[2], -3);
  }
  camera.interfaceOrientation = 1;
  const portrait = project([57.5, 31.5]);
  close(portrait[0], 0);
  close(portrait[1], 1.2);
  assert.equal(intersectWall(origin, [1, 0, 0], wallPoint, normal), null);
  assert.equal(intersectWall(origin, [0, 0, 1], wallPoint, normal), null);
});

function runPageTest(code) {
  const html = readFileSync(new URL('../index_V4.html', import.meta.url), 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
    .replace(/^\s*import .+;$/gm, '')
    .replace(/^    init\(\);\r?\n    animate\(\);/m, '');
  const elements = new Map();
  const ctx = vm.createContext({
    window: {}, performance: { now: () => 500 },
    document: { getElementById(id) {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    } },
    assert, detectGreenLine, ArrayBuffer, Uint8Array, btoa,
  });
  vm.runInContext(script + code, ctx);
}

test('queued frames retain color when the original Viewer callback clears and reuses buffers', () => {
  runPageTest(`
    const y = new Uint8Array(96 * 64).fill(110);
    const uv = new Uint8Array(96 * 32).fill(128);
    for (let x = 5; x < 43; x++) uv.set([70, 62], 14 * 96 + 2 * x);
    const frame = {
      pixelFormatType: 'kCVPixelFormatType_420YpCbCr8BiPlanarFullRange',
      buffers: [
        { size: { width: 96, height: 64, bytesPerRow: 96 }, buffer: btoa(String.fromCharCode(...y)) },
        { size: { width: 48, height: 32, bytesPerRow: 96 }, buffer: uv }
      ]
    };
    window.setTimeout = () => 1;
    window.webkit = { messageHandlers: { startSendingComputerVisionData: { postMessage() {} } } };
    window.onComputerVisionData = detail => {
      for (const plane of detail.frame.buffers) {
        if (ArrayBuffer.isView(plane.buffer)) plane.buffer.fill(0);
        plane.buffer = null;
        plane.size.width = 0;
      }
    };
    xrSession = {};
    startCamera();
    window.onComputerVisionData({ frame });
    assert.equal(frame.buffers[0].buffer, null);
    assert.equal(frame.buffers[1].buffer, null);
    const result = detectGreenLine(pendingFrame.frame);
    assert.equal(result.color, true);
    assert.ok(result.line);
  `);
});

test('finish freezes the green reference while blue changes; recalibration clears it but keeps the floor', () => {
  runPageTest(`
    let starts = 0, stops = 0;
    drawCalibration = syncCalibrationUI;
    rebuildLaserGroup = () => {};
    startCamera = () => starts++;
    stopCamera = () => stops++;
    xrSession = {};
    floorY = -0.2;
    green = { height: 1.21, points: [{ distanceTo: () => 2 }, {}] };
    lastSolution = 450;
    setHeight(1.25);
    assert.ok(Math.abs(manualOffset - 0.04) < 1e-6);
    finishCalibration();
    assert.equal(mode, 'locked');
    assert.equal(stops, 1);
    setHeight(1.537);
    assert.equal(blueHeight, 1.537);
    assert.equal(green.height, 1.21);
    assert.equal(finishButton.disabled, true);
    startCalibration();
    assert.equal(mode, 'tracking');
    assert.equal(green, null);
    assert.equal(manualOffset, 0);
    assert.equal(floorY, -0.2);
    assert.equal(starts, 1);
    assert.equal(stops, 2);
  `);
});

test('camera stream timeout tries one frame and distinguishes empty callbacks from silence', () => {
  runPageTest(`
    let timer, streams = 0, requests = 0, forwarded = 0, stops = 0;
    window.setTimeout = callback => { timer = callback; return 1; };
    window.clearTimeout = () => { timer = null; };
    const original = () => forwarded++;
    window.onComputerVisionData = original;
    window.webkit = { messageHandlers: {
      startSendingComputerVisionData: { postMessage: () => streams++ },
      requestComputerVisionData: { postMessage: () => requests++ },
      stopSendingComputerVisionData: { postMessage: () => stops++ }
    } };
    xrSession = {};
    startCamera();
    assert.equal(streams, 1);
    assert.equal(requests, 0);
    timer();
    assert.equal(requests, 1);
    timer();
    assert.match(calStatus.textContent, /No camera callback received/);
    window.onComputerVisionData({ frame: { buffers: [] } });
    timer();
    assert.match(calStatus.textContent, /1; no pixel buffers received/);
    window.onComputerVisionData({ frame: { buffers: [{}] } });
    assert.equal(framesReceived, 1);
    assert.equal(nextCameraRequestAt, 660);
    assert.equal(forwarded, 2);
    stopCamera();
    assert.equal(stops, 1);
    assert.equal(window.onComputerVisionData, original);
    assert.equal(nextCameraRequestAt, Infinity);
  `);
});
