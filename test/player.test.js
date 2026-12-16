import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { animation } from "../scripts/animation.js";

// Load the same classic scripts as the offline page without a DOM or WebGL.
const player = createContext({ atob });
for (const name of ["motion.js", "geometry.js", "languages.js"]) {
  const source = readFileSync(
    new URL(`../src/${name}`, import.meta.url),
    "utf8",
  );
  runInContext(source, player, { filename: name });
}
const motion = player.unpackMotion(animation());
const { moves, frames } = motion;
const last = frames - 1;

test("all moves obey the puzzle rules in both directions", () => {
  assert.equal(frames, 17336);
  assert.equal(moves.length, 341);
  const reverse = player.reverseMoves(moves, last);
  assert.deepEqual(player.reverseMoves(reverse, last), moves);
  for (const path of [moves, reverse]) {
    let state = path === moves ? 511 : 0;
    for (const [index, move] of path.entries()) {
      const { ring, remove, begin, entry, exit, end } = move;
      const bit = 1 << (ring - 1);
      assert.equal(move.state, state);
      assert.equal(remove, Boolean(state & bit));
      // A ring other than the first can move only when the previous ring
      // is on and every earlier ring is off.
      assert.equal(state & (bit - 1), bit >> 1);
      state ^= bit;
      assert.equal(player.locate(path, begin), index);
      assert.equal(player.locate(path, end), index);
      assert.equal(entry - begin, end - exit);
      assert.ok(entry < exit);
      if (index) assert.equal(begin - path[index - 1].end, motion.gap);
    }
    assert.equal(state, path === moves ? 0 : 511);
  }
  assert.equal(moves[85].ring, 9);
  assert.equal(reverse[255].entry, last - moves[85].exit);
});

test("cubic controls interpolate every CSV knot", () => {
  const width = 2 + 7 * motion.offsets.length;
  for (const [side, name] of ["off", "on"].entries()) {
    const csv = readFileSync(
      new URL(`../data/passage_${name}.csv`, import.meta.url),
      "utf8",
    );
    const rows = csv.trim().split(/\r?\n/).slice(1);
    const size = motion.controls.length / 2;
    const table = motion.controls.subarray(side * size, (side + 1) * size);
    assert.equal(size, (rows.length + 2) * width);
    for (const [i, row] of rows.entries()) {
      const values = row.split(",").map(Number);
      assert.equal(values.length, width);
      for (const [j, expected] of values.entries()) {
        const k = i * width + j;
        const value =
          (table[k] + 4 * table[k + width] + table[k + 2 * width]) / 6;
        assert.ok(
          Math.abs(value - expected) < 0.00001,
          `${name}, knot ${i}, column ${j}`,
        );
      }
    }
  }
});

// Transform the point on the stem's local Y axis or the ring's local Z axis.
function joint(pose, dy, dz) {
  const [x, y, z, qx, qy, qz, qw] = pose;
  return [
    x + 2 * dy * (qx * qy - qz * qw) + 2 * dz * (qx * qz + qy * qw),
    y + dy * (1 - 2 * (qx * qx + qz * qz)) + 2 * dz * (qy * qz - qx * qw),
    z + 2 * dy * (qy * qz + qx * qw) + dz * (1 - 2 * (qx * qx + qy * qy)),
  ];
}

test("each ring stays attached to its stem throughout playback", () => {
  const sample = player.createSampler(motion);
  let maxDrift = 0;
  for (let i = 0; i <= last * 4; i++) {
    const poses = sample(i / 4);
    for (let j = 1; j <= 9; j++) {
      const a = joint(poses[j], motion.eye, 0);
      const b = joint(poses[j + 9], 0, -3);
      maxDrift = Math.max(
        maxDrift,
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
      );
    }
  }
  assert.ok(maxDrift < 0.001, `Maximum joint drift: ${maxDrift}`);
});

test("the four shared meshes have valid triangles and unit normals", () => {
  const meshes = player.makeMeshes(motion);
  assert.equal(meshes.length, 4);
  for (const { vertices, indices } of meshes) {
    assert.equal(vertices.length % 6, 0);
    assert.equal(indices.length % 3, 0);
    assert.ok(indices.length > 0);
    for (const index of indices) assert.ok(index < vertices.length / 6);
    for (let i = 0; i < vertices.length; i += 6) {
      assert.ok(
        Number.isFinite(vertices[i] + vertices[i + 1] + vertices[i + 2]),
      );
      assert.ok(
        Math.abs(
          Math.hypot(vertices[i + 3], vertices[i + 4], vertices[i + 5]) - 1,
        ) < 1e-6,
      );
    }
  }
});

test("language preferences fall back to English", () => {
  assert.equal(
    player.browserLanguage({ languages: ["zh-Hant-TW", "en"] }),
    "zh",
  );
  assert.equal(player.browserLanguage({ languages: ["fr", "zh-CN"] }), "zh");
  assert.equal(player.browserLanguage({ languages: ["en-US", "zh"] }), "en");
  assert.equal(player.browserLanguage({ language: "zh" }), "zh");
  assert.equal(player.browserLanguage({ language: "de-DE" }), "en");
});
