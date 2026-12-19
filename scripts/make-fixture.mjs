// Writes tests/fixtures/photo.png — a small synthetic "portrait" for E2E uploads.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const W = 360, H = 450;
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W; x++) {
    const o = y * (W * 3 + 1) + 1 + x * 3;
    let r = 250, g = 236 - y / 8, b = 220 - y / 6; // warm background
    const dx = x - W / 2, dy = y - 150;
    if (dx * dx + dy * dy < 70 * 70) { r = 198; g = 140; b = 105; } // face
    if (y > 230 && Math.abs(dx) < 110 - (y - 230) / 6) { r = 60; g = 90; b = 200; } // shirt
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
  }
}
const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc = (buf) => {
  let c = -1;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw)),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync("tests/fixtures", { recursive: true });
writeFileSync("tests/fixtures/photo.png", png);
writeFileSync("tests/fixtures/not-an-image.png", "this is definitely not a png");
console.log("fixtures written", png.length, "bytes");
