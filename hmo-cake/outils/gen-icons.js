// Dessine les icônes (un gâteau) en PNG, sans dépendance.
const fs = require("fs"), path = require("path"), zlib = require("zlib");

function png(n) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    let c = [42, 15, 74];
    if (u > .22 && u < .78 && v > .48 && v < .76) c = [255, 79, 184];
    if (u > .22 && u < .78 && v > .42 && v < .53) c = [255, 246, 233];
    if (Math.abs(u - .5) < .025 && v > .26 && v < .42) c = [127, 216, 247];
    if (Math.hypot(u - .5, v - .21) < .045) c = [255, 216, 74];
    if (u > .16 && u < .84 && v > .76 && v < .8) c = [255, 216, 74];
    raw.set(c, y * (n * 3 + 1) + 1 + x * 3);
  }
  const bloc = (type, data) => {
    const corps = Buffer.concat([Buffer.from(type), data]), long = Buffer.alloc(4), crc = Buffer.alloc(4);
    long.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(corps));
    return Buffer.concat([long, corps, crc]);
  };
  const tete = Buffer.alloc(13);
  tete.writeUInt32BE(n, 0); tete.writeUInt32BE(n, 4); tete[8] = 8; tete[9] = 2;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), bloc("IHDR", tete), bloc("IDAT", zlib.deflateSync(raw)), bloc("IEND", Buffer.alloc(0))]);
}
for (const n of [192, 512]) fs.writeFileSync(path.join(__dirname, `../icon-${n}.png`), png(n));
