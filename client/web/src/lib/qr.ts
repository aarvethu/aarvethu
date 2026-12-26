// qr.ts — tiny zero-dependency QR Code encoder (byte mode, ECC level M,
// versions 1–10). Returns a boolean module matrix for SVG rendering.

type BlockSpec = { ecPerBlock: number; g1: number; d1: number; g2: number; d2: number };
const SPECS: BlockSpec[] = [
  { ecPerBlock: 10, g1: 1, d1: 16, g2: 0, d2: 0 }, // v1
  { ecPerBlock: 16, g1: 1, d1: 28, g2: 0, d2: 0 }, // v2
  { ecPerBlock: 26, g1: 1, d1: 44, g2: 0, d2: 0 }, // v3
  { ecPerBlock: 18, g1: 2, d1: 32, g2: 0, d2: 0 }, // v4
  { ecPerBlock: 24, g1: 2, d1: 43, g2: 0, d2: 0 }, // v5
  { ecPerBlock: 16, g1: 4, d1: 27, g2: 0, d2: 0 }, // v6
  { ecPerBlock: 18, g1: 4, d1: 31, g2: 0, d2: 0 }, // v7
  { ecPerBlock: 22, g1: 2, d1: 38, g2: 2, d2: 39 }, // v8
  { ecPerBlock: 22, g1: 3, d1: 36, g2: 2, d2: 37 }, // v9
  { ecPerBlock: 26, g1: 4, d1: 43, g2: 1, d2: 44 }, // v10
];
const ALIGN: number[][] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ res.shift()!;
    res.push(0);
    for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

function dataCapacityBytes(version: number): number {
  const s = SPECS[version - 1];
  return s.g1 * s.d1 + s.g2 * s.d2;
}

function encodeDataBytes(text: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const countBits = v >= 10 ? 16 : 8;
    const needed = 4 + countBits + bytes.length * 8;
    if (needed <= dataCapacityBytes(v) * 8) { version = v; break; }
  }
  if (!version) throw new Error('QR payload too large (max ~271 bytes at level M)');
  const countBits = version >= 10 ? 16 : 8;
  const bits: number[] = [];
  const push = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, countBits);
  for (const b of bytes) push(b, 8);
  const capBits = dataCapacityBytes(version) * 8;
  for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    out.push(b);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (out.length < dataCapacityBytes(version)) out.push(pads[pi++ % 2]);
  return [version, ...out];
}

function bchFormat(data: number): number {
  let d = data << 10;
  for (let i = 14; i >= 10; i--) if ((d >>> i) & 1) d ^= 0x537 << (i - 10);
  return ((data << 10) | d) ^ 0x5412;
}

function bchVersion(version: number): number {
  let d = version << 12;
  for (let i = 17; i >= 12; i--) if ((d >>> i) & 1) d ^= 0x1f25 << (i - 12);
  return (version << 12) | d;
}

function buildMatrix(version: number, dataBytes: number[], mask: number): boolean[][] {
  const size = 17 + version * 4;
  const m: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const set = (r: number, c: number, v: boolean) => {
    if (r >= 0 && c >= 0 && r < size && c < size) m[r][c] = v;
  };
  // Finder patterns + separators
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const rr = r0 + r, cc = c0 + c;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const inRing = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const dark = inRing && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      m[rr][cc] = dark;
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (m[6][i] === null) m[6][i] = i % 2 === 0;
    if (m[i][6] === null) m[i][6] = i % 2 === 0;
  }
  // Alignment patterns
  const centers = ALIGN[version - 1];
  for (const cr of centers) for (const cc of centers) {
    if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      m[cr + r][cc + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
    }
  }
  // Dark module
  m[size - 8][8] = true;
  // Reserve format areas
  for (let i = 0; i < 9; i++) { if (i !== 6) { if (m[8][i] === null) m[8][i] = false; if (m[i][8] === null) m[i][8] = false; } }
  if (m[8][6] === null) m[8][6] = false; if (m[6][8] === null) m[6][8] = false;
  for (let i = 0; i < 8; i++) { if (m[8][size - 1 - i] === null) m[8][size - 1 - i] = false; if (m[size - 1 - i][8] === null) m[size - 1 - i][8] = false; }
  // Version info
  if (version >= 7) {
    const vi = bchVersion(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vi >>> i) & 1) === 1;
      const a = Math.floor(i / 3), b = size - 11 + (i % 3);
      m[a][b] = bit; m[b][a] = bit;
    }
  }
  // Data placement
  let bitIdx = 0;
  const totalBits = dataBytes.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let k = 0; k < 2; k++) {
        const c = col - k;
        if (m[row][c] !== null) continue;
        const bit = bitIdx < totalBits ? (dataBytes[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1 : 0;
        bitIdx++;
        // Mask patterns
        let inv = false;
        switch (mask) {
          case 0: inv = (row + c) % 2 === 0; break;
          case 1: inv = row % 2 === 0; break;
          case 2: inv = c % 3 === 0; break;
          case 3: inv = (row + c) % 3 === 0; break;
          case 4: inv = (Math.floor(row / 2) + Math.floor(c / 3)) % 2 === 0; break;
          case 5: inv = ((row * c) % 2) + ((row * c) % 3) === 0; break;
          case 6: inv = (((row * c) % 2) + ((row * c) % 3)) % 2 === 0; break;
          case 7: inv = (((row + c) % 2) + ((row * c) % 3)) % 2 === 0; break;
        }
        m[row][c] = (bit === 1) !== inv;
      }
    }
    upward = !upward;
  }
  // Format info (ECC M = 00)
  const fmt = bchFormat((0b00 << 3) | mask);
  const bit = (i: number) => ((fmt >>> i) & 1) === 1;
  const coords: [number, number][] = [];
  for (let i = 0; i <= 5; i++) coords.push([8, i]);
  coords.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) coords.push([14 - i, 8]);
  coords.forEach(([r, c], i) => { m[r][c] = bit(14 - i); });
  for (let i = 0; i < 8; i++) m[8][size - 1 - i] = bit(i);
  for (let i = 0; i < 7; i++) m[size - 1 - i][8] = bit(14 - i);
  return m.map((row) => row.map((v) => v === true));
}

function penalty(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) run++;
      else { if (run >= 5) p += run - 2; run = 1; }
    }
    if (run >= 5) p += run - 2;
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) run++;
      else { if (run >= 5) p += run - 2; run = 1; }
    }
    if (run >= 5) p += run - 2;
  }
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++;
    if (r < n - 1 && c < n - 1) {
      const v = (m[r][c] ? 1 : 0) + (m[r + 1][c] ? 1 : 0) + (m[r][c + 1] ? 1 : 0) + (m[r + 1][c + 1] ? 1 : 0);
      if (v === 0 || v === 4) p += 3;
    }
  }
  const total = n * n;
  p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return p;
}

export function qrMatrix(text: string): boolean[][] {
  const [version, ...data] = encodeDataBytes(text || ' ');
  const spec = SPECS[version - 1];
  const dataBlocks: number[][] = [];
  let idx = 0;
  for (let i = 0; i < spec.g1; i++) dataBlocks.push(data.slice(idx, (idx += spec.d1)));
  for (let i = 0; i < spec.g2; i++) dataBlocks.push(data.slice(idx, (idx += spec.d2)));
  const ecBlocks = dataBlocks.map((b) => rsEncode(b, spec.ecPerBlock));
  const interleaved: number[] = [];
  const maxData = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxData; i++) for (const b of dataBlocks) if (i < b.length) interleaved.push(b[i]);
  for (let i = 0; i < spec.ecPerBlock; i++) for (const b of ecBlocks) interleaved.push(b[i]);

  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = buildMatrix(version, interleaved, mask);
    const score = penalty(candidate);
    if (score < bestScore) { bestScore = score; best = candidate; }
  }
  return best!;
}
