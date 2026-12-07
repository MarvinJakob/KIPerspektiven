import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32, inflateSync } from 'node:zlib';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const imagePaths = ['de', 'en'].map((language) => new URL(
  '../res/fidelity-diamond_' + language + '.png', import.meta.url,
));

function readHeader(png) {
  assert.deepEqual(png.subarray(0, 8), pngSignature, 'PNG-Signatur');
  assert.equal(png.readUInt32BE(8), 13, 'Länge des PNG-Headers');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'erster PNG-Block');
  assert.deepEqual([...png.subarray(24, 29)], [8, 6, 0, 0, 0], '8-bit RGBA, ohne Interlacing');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

function paeth(left, above, upperLeft) {
  const estimate = left + above - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const aboveDistance = Math.abs(estimate - above);
  const diagonalDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= aboveDistance && leftDistance <= diagonalDistance) return left;
  if (aboveDistance <= diagonalDistance) return above;
  return upperLeft;
}

function readImage(path) {
  const png = readFileSync(path);
  const { width, height } = readHeader(png);
  const imageData = [];
  let ended = false;
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const end = offset + 8 + length;
    assert.ok(end + 4 <= png.length, 'vollständiger PNG-Block');
    const type = png.toString('ascii', offset + 4, offset + 8);
    assert.equal(crc32(png.subarray(offset + 4, end)), png.readUInt32BE(end), type + '-Prüfsumme');
    if (type === 'IDAT') imageData.push(png.subarray(offset + 8, end));
    offset = end + 4;
    if (type === 'IEND') {
      assert.equal(offset, png.length, 'IEND beendet die Datei');
      ended = true;
    }
  }
  assert.ok(ended && imageData.length, 'Bilddaten und IEND vorhanden');

  const stride = 4 * width;
  const filtered = inflateSync(Buffer.concat(imageData));
  assert.equal(filtered.length, (stride + 1) * height, 'vollständige Bilddaten');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = filtered[start];
    assert.ok(filter <= 4, 'gültiger PNG-Zeilenfilter');
    for (let x = 0; x < stride; x++) {
      const index = y * stride + x;
      const left = x >= 4 ? pixels[index - 4] : 0;
      const above = y > 0 ? pixels[index - stride] : 0;
      const upperLeft = y > 0 && x >= 4 ? pixels[index - stride - 4] : 0;
      let predictor = 0;
      switch (filter) {
        case 1: predictor = left; break;
        case 2: predictor = above; break;
        case 3: predictor = (left + above) >> 1; break;
        case 4: predictor = paeth(left, above, upperLeft); break;
      }
      pixels[index] = (filtered[start + 1 + x] + predictor) & 255;
    }
  }
  return { width, height, stride, pixels, alpha: (x, y) => pixels[y * stride + 4 * x + 3] };
}

test('REQ-146-AC1 (Unit): beide PNG-Header weisen Alphakanal und mindestens 1200 px Breite aus', () => {
  for (const path of imagePaths) {
    const { width, height } = readHeader(readFileSync(path));
    assert.ok(width >= 1200 && height > 0, path.pathname);
  }
});

test('REQ-146-AC1/AC2 (Fidelity): beide PNGs zeigen eine breite Raute mit waagerechtem Trenner auf transparentem Grund', () => {
  for (const path of imagePaths) {
    const { width, height, alpha } = readImage(path);
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1],
      [Math.round(width * 0.3), Math.round(height * 0.43)]]) {
      assert.equal(alpha(x, y), 0, 'transparente Ecke oder freie Innenfläche in ' + path.pathname);
    }

    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    for (let y = Math.floor(height * 0.12); y < Math.floor(height * 0.875); y++) {
      for (let x = 0; x < width; x++) {
        if (alpha(x, y) < 128) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    assert.ok(bottom > top && right - left >= 2 * (bottom - top), 'sichtbare, liegende Raute');
    const center = Math.round((top + bottom) / 2);
    const tolerance = Math.ceil(height * 0.01);
    for (let x = left; x <= right; x++) {
      let hasDivider = false;
      for (let y = center - tolerance; y <= center + tolerance; y++) {
        if (alpha(x, y) >= 128) hasDivider = true;
      }
      assert.ok(hasDivider, 'waagerechter Trenner fehlt in Spalte ' + x);
    }
  }
});

test('REQ-146-AC5 (Fidelity): die PNGs unterscheiden sich nur in den äußeren Textbereichen', () => {
  const [de, en] = imagePaths.map(readImage);
  assert.deepEqual([de.width, de.height], [en.width, en.height], 'gleiche Bildmaße');

  const topEnd = Math.floor(de.height * 0.12) * de.stride;
  const bottomStart = Math.floor(de.height * 0.875) * de.stride;
  assert.ok(de.pixels.subarray(topEnd, bottomStart).equals(en.pixels.subarray(topEnd, bottomStart)),
    'Raute, Trennlinie und mittlere Beschriftungen sind pixelgleich');
  assert.ok(!de.pixels.subarray(0, topEnd).equals(en.pixels.subarray(0, topEnd)), 'oberer Text ist übersetzt');
  assert.ok(!de.pixels.subarray(bottomStart).equals(en.pixels.subarray(bottomStart)), 'unterer Text ist übersetzt');
});
