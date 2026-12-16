// Timeline frames are zero-based. State bit 0 represents the first ring.
const RING_COUNT = 9;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

function unpackMotion({ steps, controls, ...settings }) {
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const packed = new Int8Array(bytes(steps).buffer);
  const moves = [];
  let begin = settings.introHold + settings.introMove;
  let state = (1 << RING_COUNT) - 1;
  for (let i = 0; i < packed.length; i += 3) {
    const ring = Math.abs(packed[i]),
      slide = packed[i + 1];
    const entry = begin + slide,
      exit = entry + packed[i + 2],
      end = exit + slide;
    moves.push({ begin, entry, exit, end, ring, remove: packed[i] > 0, state });
    state ^= 1 << (ring - 1);
    begin = end + settings.gap;
  }
  const frames = begin + settings.separation + settings.finalHold + 1;
  return {
    ...settings,
    moves,
    frames,
    controls: new Float32Array(bytes(controls).buffer),
  };
}

// Reverse the interval boundaries as well as the action. Both clocks count up.
function reverseMoves(moves, last) {
  return moves
    .slice()
    .reverse()
    .map(({ begin, entry, exit, end, ring, remove, state }) => ({
      begin: last - end,
      entry: last - exit,
      exit: last - entry,
      end: last - begin,
      ring,
      remove: !remove,
      state: state ^ (1 << (ring - 1)),
    }));
}

function locate(moves, frame) {
  let lo = 0,
    hi = moves.length;
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1;
    if (moves[mid].begin <= frame) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Interpolate the joint controls at the requested point in the passage.
// The two tables have uniform knots and one extra control at each end.
function passageKey(table, width, time) {
  const t =
    (time < 0.2
      ? 2.5 * time * time
      : time > 0.8
        ? 0.8 - 2.5 * (1 - time) ** 2
        : time - 0.1) / 0.8;
  const intervals = table.length / width - 3;
  const x = t * intervals,
    i = Math.min(Math.floor(x), intervals - 1);
  const f = x - i,
    g = 1 - f;
  const weights = [
    g ** 3,
    4 - 6 * f * f + 3 * f ** 3,
    4 - 6 * g * g + 3 * g ** 3,
    f ** 3,
  ];
  const q = new Float64Array(width);
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < width; j++)
      q[j] += (weights[k] * table[(i + k) * width + j]) / 6;
  return q;
}

// The shaft leans toward the eye while
// the ring rotates about it. Store both poses relative to the slot.
function pairPoses(eye, height, [x, h, z, yaw, tilt, roll, az]) {
  const rad = Math.PI / 360;
  const dy = h - height,
    len = Math.hypot(x, dy, z);
  const norm = Math.sqrt(2 * len * (len + dy));
  const a = z / norm,
    b = -x / norm,
    w = (len + dy) / norm;
  const ca = Math.cos(az * rad),
    sa = Math.sin(az * rad);
  const stem = [
    x - (eye * x) / len,
    h - (eye * dy) / len,
    z - (eye * z) / len,
    a * ca - b * sa,
    w * sa,
    b * ca + a * sa,
    w * ca,
  ];
  const cx = Math.cos(tilt * rad),
    sx = Math.sin(tilt * rad),
    cy = Math.cos(yaw * rad),
    sy = Math.sin(yaw * rad),
    cz = Math.cos(roll * rad),
    sz = Math.sin(roll * rad);
  // Intrinsic YXZ rotations, stored as xyzw quaternions.
  const qx = cy * sx * cz + sy * cx * sz,
    qy = sy * cx * cz - cy * sx * sz,
    qz = cy * cx * sz - sy * sx * cz,
    qw = cy * cx * cz + sy * sx * sz;
  const ring = [
    x + 6 * (qx * qz + qy * qw),
    h + 6 * (qy * qz - qx * qw),
    z + 3 - 6 * (qx * qx + qy * qy),
    qx,
    qy,
    qz,
    qw,
  ];
  return [new Float64Array(stem), new Float64Array(ring)];
}

function samplePassage(table, duration, eye, offsets) {
  const width = 2 + 7 * offsets.length;
  return Array.from({ length: 2 * duration + 1 }, (_, k) => {
    const q = passageKey(table, width, k / (2 * duration));
    const pairs = offsets.map((_, j) =>
      pairPoses(eye, q[1], q.subarray(2 + 7 * j, 9 + 7 * j)),
    );
    return { slide: q[0], height: q[1], pairs };
  });
}

// Only the next ring's state and the duration affect a passage. Cache the
// half-frame poses once per combination and play installations backwards.
function compilePassages({ controls, moves, eye, offsets }) {
  const cache = new Map();
  const half = controls.length / 2;
  return moves.map(({ ring, state, entry, exit }) => {
    const rear = (state >> ring) & 1;
    const duration = exit - entry;
    const key = 2 * duration + rear;
    if (!cache.has(key)) {
      const table = controls.subarray(rear * half, (rear + 1) * half);
      cache.set(key, samplePassage(table, duration, eye, offsets));
    }
    return cache.get(key);
  });
}

const ease = (t) => t * t * (3 - 2 * t);
function openingPoses({
  introMove,
  initialPlate,
  initialPair,
  restHeight,
  on,
  eye,
}) {
  const [slide, initialHeight] = initialPlate;
  return Array.from({ length: 2 * introMove + 1 }, (_, k) => {
    const t = ease(k / (2 * introMove));
    const height = initialHeight + (restHeight - initialHeight) * t;
    const joints = on.map((v, j) => initialPair[j] + (v - initialPair[j]) * t);
    return {
      slide: slide * (1 - t),
      height,
      pair: pairPoses(eye, height, joints),
    };
  });
}

function createSampler(data) {
  const { moves, eye, restHeight, offsets, off, on } = data;
  const rest = [off, on].map((joints) => pairPoses(eye, restHeight, joints));
  const passages = compilePassages(data);
  const intro = openingPoses(data);
  const separationStart = moves.at(-1).end + data.gap;

  function writeKeyframe(frame, poses) {
    const i = locate(moves, frame);
    const { begin, entry, exit, end, ring, remove } = moves[i];
    const active = ring - 1;
    let state = moves[i].state,
      slide = 0,
      height = restHeight,
      drop = 0,
      path,
      opening;
    if (frame < begin) {
      opening = intro[2 * Math.max(0, frame - data.introHold)];
      slide = opening.slide;
      height = opening.height;
    } else if (frame >= separationStart) {
      state = 0;
      drop =
        data.drop *
        ease(Math.min(1, (frame - separationStart) / data.separation));
      height += drop;
    } else if (frame >= entry && frame <= exit) {
      path = passages[i][2 * (remove ? frame - entry : exit - frame)];
      slide = 2 * active + path.slide;
      height = path.height;
    } else {
      if (frame > exit) state ^= 1 << active;
      // Approach and return use the same eased slide in opposite directions.
      const elapsed = Math.min(frame - begin, end - frame);
      if (elapsed > 0) slide = 2 * active * ease(elapsed / (entry - begin));
    }
    const plate = poses[0];
    plate[0] = data.plateX;
    plate[1] = height;
    plate[2] = slide + data.plateOffset;
    plate[6] = 1;
    for (let j = 0; j < RING_COUNT; j++) {
      const slot = path
        ? offsets.indexOf(Math.max(offsets.at(-1), j - active))
        : -1;
      const parts =
        opening?.pair ?? path?.pairs[slot] ?? rest[(state >> j) & 1];
      for (let k = 0; k < 2; k++) {
        const p = poses[1 + j + RING_COUNT * k];
        p.set(parts[k]);
        p[1] += drop;
        p[2] += slide - 2 * j;
      }
    }
  }

  const poseBuffer = () =>
    Array.from({ length: 1 + 2 * RING_COUNT }, () => new Float64Array(7));
  // Reuse both scratch buffers. Callers consume the result before the next sample.
  const a = poseBuffer(),
    b = poseBuffer();
  return (frame) => {
    const x = 2 * frame;
    const index = Math.floor(x),
      t = x - index;
    writeKeyframe(index / 2, a);
    if (t === 0) return a;
    writeKeyframe((index + 1) / 2, b);
    for (let i = 0; i < a.length; i++) {
      const p = a[i];
      for (let j = 0; j < 7; j++) p[j] += (b[i][j] - p[j]) * t;
      const norm = Math.hypot(p[3], p[4], p[5], p[6]);
      for (let j = 3; j < 7; j++) p[j] /= norm;
    }
    return a;
  };
}
