// T138b: writes the cream tile 3 x 3 (to see that it wraps without a seam) as a PNG. node creamPng.mjs out.png
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { creamImage } from "../../../../src/world/dessert/creamTex.js";
const img = creamImage(), N = 3, W = img.w * N, H = img.h * N, raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; for (let x = 0; x < W; x++) { const s = ((y % img.h) * img.w + (x % img.w)) * 4; img.data.copy ? 0 : 0; for (let c = 0; c < 4; c++) raw[y * (W * 4 + 1) + 1 + x * 4 + c] = img.data[s + c]; } }
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(process.argv[2] || "cream-3x3.png", Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
console.log("mean", img.mean.map((v) => v.toFixed(3)).join(" "));
