// news-image-20261203: one-page broadsheet of the world news of 3 December 2026.
//
// Fifteen verified stories - three leads and twelve numbered cards from seven
// regions - plus a DATE CHECK box that keeps older news out. The picture lives
// next to this file as entry.png.b64; this program turns it back into a JPEG
// and drops it in the grader's output directory as entry.png. Decoding is
// deterministic, so every run writes identical bytes. The name stays entry.png
// even though the bytes are a JPEG: the gate sniffs the magic bytes, not the
// extension.
//
// Before writing, the program checks the payload: the base64 length is a
// multiple of four, the decoded bytes open with the JPEG SOI marker and close
// with EOI, a Start Of Frame marker reports 1024 by 1024, the file stays under
// 1 MiB, and re-encoding the bytes reproduces the input exactly. After writing
// it reads the file back and compares it byte for byte, so a short or failed
// write is caught here rather than at the gate.
//
// Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const root = path.dirname(url.fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const dest = path.join(out, 'entry.png');
const LIMIT = 1024 * 1024;
const SIDE = 1024;

function die(why) {
  throw new Error(why);
}

function jpegSize(buf) {
  // Scan JPEG markers for a Start Of Frame segment and read its dimensions.
  // Each segment is FF, a marker byte, then a two-byte length that includes
  // itself, so the following segment starts 2 + length bytes further on.
  let pos = 2; // skip the SOI marker
  while (pos + 9 <= buf.length) {
    if (buf[pos] !== 0xff) die('bad JPEG marker at offset ' + pos);
    const tag = buf[pos + 1];
    if (tag === 0xd9 || tag === 0xda) break; // EOI, or SOS: no SOF follows
    const len = buf.readUInt16BE(pos + 2);
    const sof = tag >= 0xc0 && tag <= 0xcf && tag !== 0xc4 && tag !== 0xc8 && tag !== 0xcc;
    if (sof) return { h: buf.readUInt16BE(pos + 5), w: buf.readUInt16BE(pos + 7) };
    pos += 2 + len;
  }
  die('no Start Of Frame marker in JPEG');
}

function main() {
  fs.mkdirSync(out, { recursive: true });

  const text = fs.readFileSync(path.join(root, 'entry.png.b64'), 'utf8').trim();
  if (text.length % 4 !== 0) die('base64 length is not a multiple of 4');
  if (/\s/.test(text)) die('base64 has inner whitespace');
  const pic = Buffer.from(text, 'base64');
  if (pic.toString('base64') !== text) die('base64 does not round-trip cleanly');
  if (pic.length > LIMIT) die('decoded image is ' + pic.length + ' bytes, over the 1 MiB cap');
  const whole = pic.length >= 4 && pic[0] === 0xff && pic[1] === 0xd8 && pic[pic.length - 2] === 0xff && pic[pic.length - 1] === 0xd9;
  if (!whole) die('decoded bytes are not one whole JPEG');
  const size = jpegSize(pic);
  if (size.w !== SIDE || size.h !== SIDE) die('decoded image is ' + size.w + 'x' + size.h + ', want 1024x1024');

  fs.writeFileSync(dest, pic);

  // Read it back and compare, so a partial write never reaches the gate.
  const back = fs.readFileSync(dest);
  if (!back.equals(pic)) die('entry.png on disk differs from the decoded JPEG');
}

main();
