import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { crc32, inflateSync } from 'node:zlib';

const languages = ['de', 'en'];
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPng(language) {
  return readFileSync(new URL('../res/test-pyramid_' + language + '.png', import.meta.url));
}

function header(png) {
  assert.deepEqual(png.subarray(0, 8), signature, 'PNG-Signatur');
  assert.equal(png.readUInt32BE(8), 13, 'Länge des PNG-Headers');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'erster PNG-Chunk');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.ok(width >= 1200 && height > 0, 'mindestens 1200 Pixel breit');
  assert.ok([4, 6].includes(png[25]), 'das PNG hat einen Alphakanal');
  return { width, height };
}

function paeth(left, above, upperLeft) {
  const prediction = left + above - upperLeft;
  const fromLeft = Math.abs(prediction - left);
  const fromAbove = Math.abs(prediction - above);
  const fromUpperLeft = Math.abs(prediction - upperLeft);
  if (fromLeft <= fromAbove && fromLeft <= fromUpperLeft) return left;
  return fromAbove <= fromUpperLeft ? above : upperLeft;
}

function decode(language) {
  const png = readPng(language);
  const { width, height } = header(png);
  assert.equal(png[24], 8, '8 Bit pro Kanal');
  assert.equal(png[28], 0, 'Zeilen sind nicht verschachtelt');
  const channels = png[25] === 6 ? 4 : 2;
  const compressed = [];
  let ended = false;
  for (let offset = 8; offset < png.length;) {
    const size = png.readUInt32BE(offset);
    const chunkEnd = offset + 8 + size;
    const type = png.toString('ascii', offset + 4, offset + 8);
    assert.equal(crc32(png.subarray(offset + 4, chunkEnd)), png.readUInt32BE(chunkEnd), type + ' CRC');
    if (type === 'IDAT') compressed.push(png.subarray(offset + 8, chunkEnd));
    offset = chunkEnd + 4;
    if (type === 'IEND') {
      assert.equal(offset, png.length, 'PNG endet mit IEND');
      ended = true;
      break;
    }
  }
  assert.ok(ended && compressed.length, 'vollständige PNG-Bilddaten');
  const rowLength = width * channels;
  const rawLength = height * (rowLength + 1);
  const raw = inflateSync(Buffer.concat(compressed), { maxOutputLength: rawLength });
  assert.equal(raw.length, rawLength, 'vollständige Pixelzeilen');

  const pixels = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowLength;
    const scanline = y * (rowLength + 1);
    const filter = raw[scanline];
    assert.ok(filter <= 4, 'gültiger PNG-Zeilenfilter');
    for (let column = 0; column < rowLength; column++) {
      const index = rowStart + column;
      const left = column >= channels ? pixels[index - channels] : 0;
      const above = y > 0 ? pixels[index - rowLength] : 0;
      const upperLeft = y > 0 && column >= channels ? pixels[index - rowLength - channels] : 0;
      let prediction = 0;
      switch (filter) {
        case 1: prediction = left; break;
        case 2: prediction = above; break;
        case 3: prediction = (left + above) >>> 1; break;
        case 4: prediction = paeth(left, above, upperLeft); break;
      }
      pixels[index] = (raw[scanline + 1 + column] + prediction) & 255;
    }
  }
  return { width, height, channels, pixels };
}

for (const language of languages) {
  test('REQ-144-AC1 Unit: PNG-Header und Alphakanal (' + language + ')', () => {
    header(readPng(language));
  });

  test('REQ-144-AC1 Fidelity: transparente Innen- und Außenflächen (' + language + ')', () => {
    const { width, height, channels, pixels } = decode(language);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.18, 0.18], [0.82, 0.18], [0.5, 0.12], [0.25, 0.83]]) {
      const index = Math.round(y * (height - 1)) * width + Math.round(x * (width - 1));
      assert.equal(pixels[index * channels + channels - 1], 0, 'Hintergrund bei (' + x + ', ' + y + ')');
    }
    assert.ok(pixels.some((value, index) => index % channels === channels - 1 && value === 255), 'sichtbare Zeichnung');
  });
}

test('REQ-144-AC5 Fidelity: nur der Text in der Spitze unterscheidet sich', () => {
  const de = decode('de');
  const en = decode('en');
  assert.equal(de.width, en.width, 'Breite');
  assert.equal(de.height, en.height, 'Höhe');
  assert.equal(de.channels, en.channels, 'Farbdarstellung');

  // Die Skizze setzt die Spitzenbeschriftung ins mittlere Drittel nahe dem ersten Trenner.
  const textStart = Math.floor(de.width * 0.35) * de.channels;
  const textEnd = Math.ceil(de.width * 0.65) * de.channels;
  const rowLength = de.width * de.channels;
  let textDiffers = false;
  for (let y = 0; y < de.height; y++) {
    const start = y * rowLength;
    const end = start + rowLength;
    if (y < de.height * 0.20 || y >= de.height * 0.39) {
      assert.ok(de.pixels.subarray(start, end).equals(en.pixels.subarray(start, end)), 'Abweichung in Zeile ' + y);
    } else {
      assert.ok(de.pixels.subarray(start, start + textStart).equals(en.pixels.subarray(start, start + textStart)), 'linke Seite in Zeile ' + y);
      assert.ok(de.pixels.subarray(start + textEnd, end).equals(en.pixels.subarray(start + textEnd, end)), 'rechte Seite in Zeile ' + y);
      textDiffers ||= !de.pixels.subarray(start + textStart, start + textEnd).equals(en.pixels.subarray(start + textStart, start + textEnd));
    }
  }
  assert.ok(textDiffers, 'Spitzenbeschriftung wechselt mit der Sprache');
});
