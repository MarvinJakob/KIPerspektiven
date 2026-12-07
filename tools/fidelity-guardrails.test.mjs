import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crc32, inflateSync } from 'node:zlib';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const graphic = (language) => new URL(`../res/fidelity-guardrails_${language}.png`, import.meta.url);

for (const language of ['de', 'en']) {
  test(`REQ-145-AC1 Unit: ${language} ist ein PNG ab 1200 px mit Alphakanal`, () => {
    const bytes = readFileSync(graphic(language));
    assert.deepEqual(bytes.subarray(0, 8), pngSignature);
    assert.equal(bytes.readUInt32BE(8), 13, 'Länge des PNG-Headers');
    assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
    assert.ok(bytes.readUInt32BE(16) >= 1200, 'Bildbreite mindestens 1200 px');
    assert.ok([4, 6].includes(bytes[25]), 'Graustufen oder RGB mit eigenem Alphakanal');
  });

  test(`REQ-145-AC1 Fidelity: ${language} enthält intakte Bilddaten und eine transparente Ecke`, () => {
    const bytes = readFileSync(graphic(language));
    const data = [];
    let lastChunk;
    for (let offset = 8; offset < bytes.length;) {
      const length = bytes.readUInt32BE(offset);
      const end = offset + 8 + length;
      assert.ok(end + 4 <= bytes.length, 'PNG-Chunk einschließlich Prüfsumme vollständig');
      const type = bytes.toString('ascii', offset + 4, offset + 8);
      assert.equal(crc32(bytes.subarray(offset + 4, end)), bytes.readUInt32BE(end), `PNG-Prüfsumme für ${type}`);
      if (type === 'IDAT') data.push(bytes.subarray(offset + 8, end));
      lastChunk = type;
      offset = end + 4;
    }
    assert.equal(lastChunk, 'IEND', 'PNG-Datei endet mit IEND');
    const scanlines = inflateSync(Buffer.concat(data));
    const bytesPerSample = bytes[24] / 8;
    const alphaOffset = 1 + (bytes[25] === 6 ? 3 : 1) * bytesPerSample;
    // In der ersten Zeile und Spalte sind alle Nachbarwerte des PNG-Filters null.
    // Das gilt auch für das erste Pixel des ersten Durchlaufs eines Adam7-PNG.
    assert.deepEqual(
      scanlines.subarray(alphaOffset, alphaOffset + bytesPerSample),
      Buffer.alloc(bytesPerSample),
      'Das erste Pixel ist vollständig transparent',
    );
  });
}

test('REQ-145-AC4 Unit: Deutsch und Englisch enthalten dieselbe Grafik', () => {
  assert.deepEqual(readFileSync(graphic('de')), readFileSync(graphic('en')));
});
