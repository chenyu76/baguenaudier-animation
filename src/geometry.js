// Local coordinates are Y-up. Instances share the four procedural meshes.
function makeMeshes({ eye, plateX, plateOffset }) {
  const { sin, cos, PI } = Math;
  const turn = 2 * PI;
  const meshes = [];
  let vertices = [],
    indices = [];
  function vertex(x, y, z, nx, ny, nz) {
    vertices.push(x, y, z, nx, ny, nz);
    return vertices.length / 6 - 1;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }
  function finish() {
    meshes.push({
      vertices: new Float32Array(vertices),
      indices: new Uint16Array(indices),
    });
    vertices = [];
    indices = [];
  }

  // Sweep circular sections, sharing the seam and the two poles of a ball.
  function sweep(rows, sides, closed, point) {
    const sections = Array.from({ length: rows }, (_, i) =>
      Array.from({ length: sides }, (_, j) => point(i, (turn * j) / sides)),
    );
    for (let i = 0; i < rows - (closed ? 0 : 1); i++) {
      const a = sections[i],
        b = sections[(i + 1) % rows];
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        if (a[j] !== a[k]) indices.push(a[j], a[k], b[j]);
        if (b[j] !== b[k]) indices.push(a[k], b[k], b[j]);
      }
    }
  }
  function ball(y, z) {
    const bottom = vertex(0, y - 0.8, z, 0, -1, 0),
      top = vertex(0, y + 0.8, z, 0, 1, 0);
    sweep(13, 24, false, (i, a) => {
      if (i === 0) return bottom;
      if (i === 12) return top;
      const b = ((i - 6) * PI) / 12;
      const nx = cos(b) * cos(a),
        ny = sin(b),
        nz = -cos(b) * sin(a);
      return vertex(0.8 * nx, y + 0.8 * ny, z + 0.8 * nz, nx, ny, nz);
    });
  }
  function hoop(radius, handle = false) {
    sweep(48, 12, true, (i, b) => {
      b = -b;
      const a = (-turn * i) / 48;
      const z = handle ? (i > 0 && i < 24 ? -20.410629 : 1) : 0;
      const r = radius + 0.25 * cos(b);
      return vertex(
        r * cos(a),
        0.25 * sin(b),
        z + r * sin(a),
        cos(a) * cos(b),
        sin(b),
        sin(a) * cos(b),
      );
    });
  }
  hoop(2, true);
  sweep(2, 12, false, (i, a) =>
    vertex(
      0.25 * cos(a),
      0.25 * sin(a),
      i ? -22.410629 : -28.224339,
      cos(a),
      sin(a),
      0,
    ),
  );
  ball(0, -28.224339);
  finish();

  // Tile nine square annuli and close the outside with two semicircular ends.
  function plate(x, z, side, nx = 0, nz = 0) {
    return vertex(
      x - plateX,
      side > 0 ? 0.18738139 : -0.18960047,
      z - 8 - plateOffset,
      nx,
      nx || nz ? 0 : side,
      nz,
    );
  }
  function wall(x, z, u, v, nx, nz) {
    quad(
      plate(x, z, -1, nx, nz),
      plate(x, z, 1, nx, nz),
      plate(u, v, 1, nx, nz),
      plate(u, v, -1, nx, nz),
    );
  }
  // Join two hole edges to one edge of the square, so every seam
  // lines up with the neighbouring tile, side wall or end cap.
  function rim(j) {
    const a = (turn * j) / 16;
    return [cos(a), sin(a)];
  }
  for (let j = 0; j < 16; j += 2) {
    const [x, z] = rim(j),
      [u, v] = rim(j + 1),
      [p, q] = rim(j + 2);
    const ax = Math.round(x),
      az = Math.round(z),
      bx = Math.round(p),
      bz = Math.round(q);
    for (let center = -8; center <= 8; center += 2) {
      for (const side of [-1, 1]) {
        const a = plate(ax, center + az, side),
          b = plate(bx, center + bz, side);
        const c = plate(x / 2, center + z / 2, side),
          d = plate(u / 2, center + v / 2, side),
          e = plate(p / 2, center + q / 2, side);
        if (side > 0) indices.push(a, c, d, a, d, b, b, d, e);
        else indices.push(a, d, c, a, b, d, b, e, d);
      }
      if (ax === bx) wall(ax, center + az, bx, center + bz, ax, 0);
    }
  }
  for (let j = 0; j < 16; j++) {
    const [x, z] = rim(j),
      [u, v] = rim(j + 1),
      [nx, nz] = rim(j + 0.5);
    for (let center = -8; center <= 8; center += 2)
      wall(u / 2, center + v / 2, x / 2, center + z / 2, -nx, -nz);
    const end = j < 8 ? 9 : -9;
    for (const side of [-1, 1]) {
      const face = [
        plate(0, end, side),
        plate(u, end + v, side),
        plate(x, end + z, side),
      ];
      indices.push(...(side > 0 ? face : face.reverse()));
    }
    wall(x, end + z, u, end + v, nx, nz);
  }
  finish();

  // Each stem joins a vertical rod, its small eye in the YZ plane and a ball.
  const base = -11.446589;
  sweep(2, 12, false, (i, a) =>
    vertex(
      0.25 * cos(a),
      i ? eye - 0.6 : base,
      -0.25 * sin(a),
      cos(a),
      0,
      -sin(a),
    ),
  );
  sweep(48, 12, true, (i, b) => {
    const a = (-turn * i) / 48,
      r = 0.6 + 0.25 * cos(b);
    return vertex(
      0.25 * sin(b),
      eye + r * cos(a),
      r * sin(a),
      sin(b),
      cos(a) * cos(b),
      sin(a) * cos(b),
    );
  });
  ball(base, 0);
  finish();
  hoop(3);
  finish();
  return meshes;
}
