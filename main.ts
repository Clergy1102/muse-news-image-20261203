// news-image-20261203 entry (Node 22, standard library only).
//
// A one-page broadsheet front page that sums up the world news of Thursday
// 3 December 2026: 15 verified stories (3 leads + 12 numbered cards) across
// 7 regions, with a DATE CHECK box that leaves older news out.
//
// The picture is stored beside this file as entry.png.b64. This program
// decodes that base64 text back into the JPEG and writes it to the output
// directory the grader provides, as entry.png. The decode is deterministic,
// so two runs write the same bytes. The output keeps the name entry.png even
// though the bytes are a JPEG: the gate tells PNG from JPEG by the first
// bytes, not by the name.
//
// Checks before writing: the base64 text length is a multiple of four, the
// decoded bytes start with the JPEG SOI marker (FF D8) and end with EOI
// (FF D9), a Start Of Frame marker says 1024 by 1024, and the whole file is
// at most 1 MiB. After writing, the file is read back and compared byte for
// byte, so a partial or failed write is caught here instead of reaching
// the gate.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const target = join(outDir, 'entry.png');
const MAX_BYTES = 1024 * 1024;
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;

function fail(message) {
  throw new Error(message);
}

function readJpegDimensions(bytes) {
  // Walk the JPEG markers until a Start Of Frame marker gives the size.
  // Every segment here is FF, marker, then a 2-byte length that counts
  // itself, so the next segment starts 2 + length bytes later.
  let offset = 2; // past the SOI marker
  while (offset + 9 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      fail('not a JPEG: bad marker at offset ' + offset);
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd9) break; // EOI: end of image
    if (marker === 0xda) break; // SOS: image data follows, no SOF after it
    const length = bytes.readUInt16BE(offset + 2);
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  fail('not a JPEG with a Start Of Frame marker');
}

function main() {
  mkdirSync(outDir, { recursive: true });

  const encoded = readFileSync(join(here, 'entry.png.b64'), 'utf8').trim();
  if (encoded.length % 4 !== 0) {
    fail('entry.png.b64 is not valid base64: length is not a multiple of 4');
  }
  const jpg = Buffer.from(encoded, 'base64');

  if (jpg.length > MAX_BYTES) {
    fail('decoded image is ' + jpg.length + ' bytes, over the 1 MiB cap');
  }
  const wholeJpeg =
    jpg.length >= 4 &&
    jpg[0] === 0xff &&
    jpg[1] === 0xd8 &&
    jpg[jpg.length - 2] === 0xff &&
    jpg[jpg.length - 1] === 0xd9;
  if (!wholeJpeg) {
    fail('entry.png.b64 does not decode to a whole JPEG');
  }
  const size = readJpegDimensions(jpg);
  if (size.width !== EXPECTED_WIDTH || size.height !== EXPECTED_HEIGHT) {
    fail(
      'decoded image is ' +
        size.width +
        'x' +
        size.height +
        ', expected 1024x1024',
    );
  }

  writeFileSync(target, jpg);

  // Read the file back and compare it with the decoded bytes, so a partial
  // or failed write is caught here instead of reaching the gate.
  const written = readFileSync(target);
  if (!written.equals(jpg)) {
    fail('entry.png on disk does not match the decoded JPEG');
  }
}

main();
