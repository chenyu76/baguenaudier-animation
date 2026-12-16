import { readFileSync } from "node:fs";

// Positive numbers remove a ring, negative numbers install it.
function* solve(count, install = false) {
  if (count <= 0) return;
  if (install) yield* solve(count - 1, true);
  yield* solve(count - 2);
  yield install ? -count : count;
  yield* solve(count - 2, true);
  if (!install) yield* solve(count - 1);
}

function packSteps() {
  const bytes = [];
  for (const [index, move] of [...solve(9)].entries()) {
    const ring = Math.abs(move);
    const slide = ring === 1 ? 0 : 5 + 3 * (ring - 1);
    // Slow the first five moves and the long reaches.
    const duration = index < 5 || ring >= 7 ? 56 : 36;
    bytes.push(move, slide, duration);
  }
  return Buffer.from(bytes).toString("base64");
}

// Uniform cubic B-splines satisfy c[i-1] + 4*c[i] + c[i+1] = 6*y[i].
// Not-a-knot ends fix the second and penultimate controls. Solve the
// tridiagonal interior, then extend by one control at each end.
function splineControls(y) {
  const n = y.length;
  const c = new Float64Array(n);
  const upper = new Float64Array(n);
  c[1] = (8 * y[1] - y[0] - y[2]) / 6;
  c[n - 2] = (8 * y[n - 2] - y[n - 3] - y[n - 1]) / 6;
  for (let i = 2; i < n - 2; i++) {
    upper[i] = 1 / (4 - upper[i - 1]);
    c[i] = (6 * y[i] - c[i - 1]) * upper[i];
  }
  for (let i = n - 3; i >= 2; i--) c[i] -= upper[i] * c[i + 1];
  c[0] = 6 * y[1] - 4 * c[1] - c[2];
  c[n - 1] = 6 * y[n - 2] - 4 * c[n - 2] - c[n - 3];
  const left = 6 * y[0] - 4 * c[0] - c[1];
  const right = 6 * y[n - 1] - 4 * c[n - 1] - c[n - 2];
  return [left, ...c, right];
}

function packTable(name) {
  const url = new URL(`../data/passage_${name}.csv`, import.meta.url);
  const rows = readFileSync(url, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("#"))
    .map((line) => line.split(",").map(Number));
  const width = rows[0].length;
  const buffer = Buffer.alloc(4 * (rows.length + 2) * width);
  for (let j = 0; j < width; j++) {
    const column = splineControls(rows.map((row) => row[j]));
    column.forEach((value, i) =>
      buffer.writeFloatLE(value, 4 * (i * width + j)),
    );
  }
  return buffer;
}

export function animation() {
  return {
    fps: 24,
    introHold: 18,
    introMove: 30,
    gap: 3,
    separation: 28,
    finalHold: 44,
    initialPlate: [-2.48344779, -7.85806608],
    initialPair: [0, 2.59696876, 0, 0, 60, 0, 0],
    restHeight: -9.8,
    drop: -3,
    eye: 2.2639917,
    on: [0, 1.54, 0, 0, 64, 0, 0],
    off: [0, -1.21, 0, 0, 64, 0, 0],
    offsets: [0, -1, -2, 1, -3, -4, -5],
    plateX: -0.00030836,
    plateOffset: -8.0243876,
    steps: packSteps(),
    controls: Buffer.concat(["off", "on"].map(packTable)).toString("base64"),
  };
}
