function cameraProjection(view, orbit, data, poses, move, frame) {
  const { azimuth, elevation, zoom, focused } = orbit;
  const { ring, entry, exit } = move;
  const s = Math.sin(azimuth),
    c = Math.cos(azimuth),
    h = Math.sin(elevation),
    k = Math.cos(elevation);
  const right = [c, 0, -s],
    up = [-s * h, k, -c * h],
    front = [s * k, h, c * k];
  const w = view.clientWidth,
    height = view.clientHeight;
  const track = poses[RING_COUNT + ring];
  // Follow the long approach slide, holding the overview still while rings turn.
  // The upper and lower limits include the raised eye and the ball ends.
  const shift = clamp(poses[0][2] - data.plateOffset, 0, 16);

  const slide = frame >= entry && frame <= exit ? 2 * (ring - 1) : shift;
  const drop = Math.max(0, data.restHeight - poses[0][1]);
  function limits([x, y, z]) {
    let lo = Infinity,
      hi = -Infinity;
    function include(cx, cy, cz, r) {
      const v = cx * x + cy * y + cz * z;
      lo = Math.min(lo, v - r);
      hi = Math.max(hi, v + r);
    }
    include(0, 0, -28.224, 0.8);
    include(0, 0, 1, 2.25);
    include(0, 0, -20.411, 2.25);
    for (const offset of [slide, slide - 16]) {
      include(0, -15 - drop, offset, 0.85);
      include(0, -1.1 - drop, offset + 1.4, 3.25);
      include(0, 1.54 - drop, offset, 0.85);
    }
    include(-2, 4.15, -3, 0.88);
    return [(lo + hi) / 2, hi - lo];
  }
  const [mx, spanX] = limits(right),
    [my, spanY] = limits(up);
  const project = (axis) => axis.reduce((a, b, i) => a + b * track[i], 0);
  const available = height - Math.min(height * 0.21, w < 570 ? 104 : 124);
  const scale =
    zoom *
    (focused
      ? Math.min(w, available) / 8
      : Math.min((0.88 * w) / spanX, available / spanY));
  return {
    basis: [...right, ...up, ...front],
    scale: [(2 * scale) / w, (2 * scale) / height],
    center: [
      focused ? project(right) : mx,
      (focused ? project(up) : my) + Math.min(13, height * 0.035) / scale,
    ],
  };
}

function createRenderer(gl, geometry, palette) {
  const rgb = (hex) =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const enamel = palette.map(rgb);
  const colors = [
    rgb("#c4d7e9"),
    rgb("#879eb7"),
    ...enamel.map((v) => v.map((c) => c * 0.72 + 0.25)),
    ...enamel,
  ];

  const program = gl.createProgram();
  function shader(type, source) {
    const unit = gl.createShader(type);
    gl.shaderSource(unit, source);
    gl.compileShader(unit);
    if (!gl.getShaderParameter(unit, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(unit));
    gl.attachShader(program, unit);
  }
  shader(
    gl.VERTEX_SHADER,
    `
    attribute vec3 position, normal;
    uniform vec3 translation;
    uniform vec4 q;
    uniform mat3 camera;
    uniform vec2 scale, center;
    varying vec3 N;
    vec3 rotate(vec3 v) {return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
    void main(){
      vec3 p=(rotate(position)+translation)*camera;
      N=rotate(normal)*camera;
      gl_Position=vec4((p.xy-center)*scale,-p.z/64.,1.);
    }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
    precision mediump float;
    varying vec3 N;
    uniform vec3 base;
    void main(){
      vec3 n=normalize(N);
      float a=max(0.,dot(n,normalize(vec3(-.46,.65,.64))));
      float b=max(0.,dot(n,normalize(vec3(.66,.32,.68))));
      float edge=1.-abs(n.z);
      vec3 env=vec3(.39+.26*n.y+.48*a+.24*b+.26*edge*edge);
      vec3 reflection=vec3(.96,.98,1.)*(.45*pow(a,29.)+.38*pow(b,42.));
      reflection+=vec3(.16,.19,.22)*pow(edge,3.);
      gl_FragColor=vec4(base*env+reflection+vec3(.005,.018,.035),1.);
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const locations = {};
  for (const name of ["translation", "q", "camera", "scale", "center", "base"])
    locations[name] = gl.getUniformLocation(program, name);
  const pos = gl.getAttribLocation(program, "position"),
    nor = gl.getAttribLocation(program, "normal");
  gl.enableVertexAttribArray(pos);
  gl.enableVertexAttribArray(nor);
  gl.enable(gl.DEPTH_TEST);
  function buffer(target, values) {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, values, gl.STATIC_DRAW);
    return b;
  }
  const sets = geometry.map(({ vertices, indices }) => ({
    vertices: buffer(gl.ARRAY_BUFFER, vertices),
    indices: buffer(gl.ELEMENT_ARRAY_BUFFER, indices),
    count: indices.length,
  }));
  const identity = [0, 0, 0, 0, 0, 0, 1];
  return (poses, { basis, center, scale }, focusRing) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(locations.camera, false, basis);
    gl.uniform2fv(locations.scale, scale);
    gl.uniform2fv(locations.center, center);
    let i = 0;
    for (const mesh of sets) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertices);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
      gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(nor, 3, gl.FLOAT, false, 24, 12);
      const count = i < 2 ? 1 : RING_COUNT;
      for (let j = 0; j < count; j++, i++) {
        const t = i ? poses[i - 1] : identity;
        gl.uniform3f(locations.translation, t[0], t[1], t[2]);
        gl.uniform4f(locations.q, t[3], t[4], t[5], t[6]);
        const dim = focusRing && i >= 2 && j + 1 !== focusRing;
        gl.uniform3fv(locations.base, dim ? [0.36, 0.45, 0.54] : colors[i]);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      }
    }
  };
}
