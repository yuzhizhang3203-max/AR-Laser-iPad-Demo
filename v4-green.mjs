function readPlane(plane) {
  const { width, height, bytesPerRow } = plane?.size ?? {};
  let data = plane?.buffer;
  let error;
  if (typeof data === 'string') {
    try {
      data = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    } catch (e) {
      if (e.name !== 'InvalidCharacterError') throw e;
      data = null;
      error = 'invalid base64';
    }
  } else if (ArrayBuffer.isView(data)) {
    data = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  } else if (data instanceof ArrayBuffer) {
    data = new Uint8Array(data);
  } else {
    error = data == null ? 'missing payload' : 'unsupported payload type';
    data = null;
  }
  return { width, height, bytesPerRow, data, error };
}

function checkPlane(plane, rowBytes) {
  const { width, height, bytesPerRow, data, error } = plane;
  if (error) return error;
  if (![width, height, bytesPerRow, rowBytes].every(value => Number.isSafeInteger(value) && value > 0)) {
    return 'invalid dimensions or stride';
  }
  if (bytesPerRow < rowBytes) return `stride needs at least ${rowBytes} B`;
  const required = bytesPerRow * (height - 1) + rowBytes;
  if (data.byteLength < required) return `payload needs at least ${required} B`;
  return null;
}

function planeInfo(name, plane) {
  const number = value => Number.isSafeInteger(value) ? value : '?';
  return `${name}: ${number(plane.width)}x${number(plane.height)}, stride ${number(plane.bytesPerRow)} B, payload ${plane.data?.byteLength ?? '?'} B`;
}

export function detectGreenLine(frame) {
  const format = frame.pixelFormatType ?? frame.pixelFormat;
  const packed = /^(RGBA|BGRA)32$/.test(format);
  const yuv = /^(YUV420P|YUV420SP_NV12|kCVPixelFormatType_420YpCbCr8BiPlanarFullRange|kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange)$/.test(format);
  const buffers = frame.buffers ?? [];
  if (!packed && !yuv) return { color: false, format, diagnostic: `Unsupported format; ${buffers.length} buffers.` };
  const image = readPlane(buffers[0]);
  const uv = yuv ? readPlane(buffers[1]) : null;
  const imageName = yuv ? 'Y' : 'RGBA/BGRA';
  const diagnostic = `${buffers.length} buffers | ${planeInfo(imageName, image)}` +
    (uv ? ` | ${planeInfo('CbCr', uv)}` : '');
  const fail = message => ({ color: false, format, diagnostic: `${message} | ${diagnostic}` });
  const imageError = checkPlane(image, image.width * (packed ? 4 : 1));
  if (imageError) return fail(`${imageName}: ${imageError}`);
  if (uv) {
    if (!buffers[1]) return fail('Missing CbCr buffer');
    const chromaWidth = Math.ceil(image.width / 2);
    const chromaRowBytes = chromaWidth * 2;
    const chromaError = checkPlane(uv, chromaRowBytes);
    if (chromaError) return fail(`CbCr: ${chromaError}`);
    // Interleaved CbCr width may be reported in sample pairs or in bytes.
    if ((uv.width !== chromaWidth && uv.width !== chromaRowBytes) ||
        uv.height !== Math.ceil(image.height / 2)) {
      return fail(`CbCr: expected width ${chromaWidth} samples or ${chromaRowBytes} B, height ${Math.ceil(image.height / 2)}`);
    }
  }

  const { width, height, bytesPerRow, data } = image;
  const bgra = format === 'BGRA32';
  const step = Math.max(1, Math.floor(Math.max(width, height) / 320));
  const points = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      let r, g, b;
      if (packed) {
        const i = y * bytesPerRow + 4 * x;
        [r, g, b] = [data[i + (bgra ? 2 : 0)], data[i + 1], data[i + (bgra ? 0 : 2)]];
      } else {
        const i = (y >> 1) * uv.bytesPerRow + 2 * (x >> 1);
        const cb = uv.data[i] - 128, cr = uv.data[i + 1] - 128;
        const luma = format.endsWith('VideoRange')
          ? (data[y * bytesPerRow + x] - 16) * 1.164 : data[y * bytesPerRow + x];
        r = luma + 1.402 * cr;
        g = luma - 0.344 * cb - 0.714 * cr;
        b = luma + 1.772 * cb;
      }
      if (g >= 95 && g - Math.max(r, b) >= 30) points.push([x, y]);
    }
  }

  const result = { color: true, format, width, height, line: null };
  const span = Math.max(16, Math.min(width, height) * 0.18);
  const tolerance = Math.max(2, step * 2);
  if (points.length < 10 || points.length > Math.ceil(width / step) * Math.ceil(height / step) * 0.12) return result;

  let seed = 17;
  const sample = () => points[(seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % points.length];
  let best = null;
  for (let trial = 0; trial < 100; trial++) {
    const [x, y] = sample();
    const [x2, y2] = sample();
    const length = Math.hypot(x2 - x, y2 - y);
    if (length < span) continue;
    const dx = (x2 - x) / length, dy = (y2 - y) / length;
    let count = 0, offset = 0, min = Infinity, max = -Infinity;
    for (const [px, py] of points) {
      const d = (py - y) * dx - (px - x) * dy;
      if (Math.abs(d) > tolerance) continue;
      const along = (px - x) * dx + (py - y) * dy;
      count++;
      offset += d;
      min = Math.min(min, along);
      max = Math.max(max, along);
    }
    if (count < 10 || count * step < (max - min) * 0.55 || (best && count <= best.count)) continue;
    offset /= count;
    best = { count, line: [[x + min * dx - offset * dy, y + min * dy + offset * dx],
                           [x + max * dx - offset * dy, y + max * dy + offset * dx]] };
  }
  result.line = best?.line ?? null;
  return result;
}

export function cameraRay(pixel, image, camera) {
  const k = camera.cameraIntrinsics;
  const resolution = camera.cameraImageResolution ?? image;
  if (k?.length !== 9 || !Array.from(k).every(Number.isFinite) ||
      !(k[0] > 0 && k[4] > 0 && resolution.width > 0 && resolution.height > 0)) return null;
  const [u, v] = pixel;
  const x = ((u + 0.5) * resolution.width / image.width - 0.5 - k[6]) / k[0];
  const y = -((v + 0.5) * resolution.height / image.height - 0.5 - k[7]) / k[4];
  const degrees = camera.cameraOrientation ?? ({ 1: -90, 2: 90, 3: 0, 4: 180 })[camera.interfaceOrientation];
  if (![0, 90, -90, 180].includes(degrees)) return null;
  const angle = degrees * Math.PI / 180;
  return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), -1];
}

export function intersectWall(origin, ray, wallPoint, normal) {
  const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
  const denominator = dot(ray, normal);
  if (Math.abs(denominator) < 0.12 * Math.hypot(...ray)) return null;
  const distance = dot(wallPoint.map((x, i) => x - origin[i]), normal) / denominator;
  return distance > 0.05 && distance <= 12 ? origin.map((x, i) => x + distance * ray[i]) : null;
}
