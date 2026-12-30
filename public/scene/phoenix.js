// The robot behind the homepage, drawn live from our own CAD.
// On the first screen visitors turn it, point at parts and set the flywheel speed.
// Further down, scrolling cuts it open and carries one ball through it.
// model: scene/phoenix.bin, packed from "Current Chassis V2-compressed.glb". Units are millimetres, z is up, the front is +y.

const FACE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 place;
layout(location = 1) in uvec4 tag; // moving group, name, copy (two bytes)
uniform mat4 camera;
uniform vec4 spin[8]; // the axle's y and z, then the cosine and sine of its turn
uniform float heat[8];
out vec3 at;
out float fixedX;
out float warm;
flat out uvec4 id;
void main() {
  vec4 s = spin[tag.x];
  vec2 r = place.yz - s.xy;
  at = vec3(place.x, s.xy + vec2(r.x * s.z - r.y * s.w, r.x * s.w + r.y * s.z));
  fixedX = place.x;
  warm = heat[tag.x];
  id = tag;
  gl_Position = camera * vec4(at, 1.0);
}`;

const FACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 at;
in float fixedX;
in float warm;
flat in uvec4 id;
uniform vec3 eye, sun;
uniform float cut, picked, show;
out vec4 color;
void main() {
  if (fixedX < cut) discard;
  vec3 up = normalize(cross(dFdx(at), dFdy(at)));
  vec3 look = normalize(eye - at);
  if (dot(up, look) < 0.0) up = -up;
  float light = max(dot(up, sun), 0.0);
  float edge = pow(1.0 - max(dot(up, look), 0.0), 3.0);
  float on = float(id.z + id.w * 256u) == picked ? 1.0 : 0.0;
  vec3 c = vec3(0.036, 0.044, 0.063) + vec3(0.185, 0.215, 0.270) * light * light + vec3(0.06, 0.072, 0.098) * edge;
  c += vec3(1.0, 0.353, 0.122) * (0.10 * warm + 0.20 * on) * (0.35 + light);
  c *= smoothstep(-160.0, 200.0, at.z) * 0.5 + 0.5;
  color = vec4(mix(vec3(0.0314, 0.0392, 0.0588), c, show), 1.0);
}`;

const EDGE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 at;
in float fixedX;
in float warm;
flat in uvec4 id;
uniform vec3 eye;
uniform float cut, picked, show, away, ink;
out vec4 color;
void main() {
  if (fixedX < cut) discard;
  float on = float(id.z + id.w * 256u) == picked ? 1.0 : 0.0;
  float near = clamp(1.0 - (distance(eye, at) - away) / 620.0, 0.25, 1.35);
  vec3 c = mix(vec3(0.50, 0.58, 0.70), vec3(1.0, 0.40, 0.16), max(warm, on));
  color = vec4(c, ink * near * mix(1.0, 1.7, max(warm, on)) * show);
}`;

const PICK_FRAGMENT = `#version 300 es
precision highp float;
in float fixedX;
flat in uvec4 id;
uniform float cut;
out vec4 color;
void main() {
  if (fixedX < cut) discard;
  color = vec4(float(id.z), float(id.w), float(id.y) + 1.0, 255.0) / 255.0;
}`;

// The floor: the seams of the 610 mm foam tiles that the field is made of.
const FLOOR_VERTEX = `#version 300 es
precision highp float;
uniform mat4 camera;
out vec2 at;
void main() {
  at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 4200.0;
  gl_Position = camera * vec4(at, 0.0, 1.0);
}`;
const FLOOR_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform float show;
uniform vec4 mark; // where the ball lands, and how strongly to show it
out vec4 color;
float rule(vec2 v) {
  vec2 d = fwidth(v);
  vec2 a = abs(fract(v - 0.5) - 0.5) / d;
  vec2 l = clamp(1.0 - a, 0.0, 1.0) * (1.0 - smoothstep(0.15, 0.5, d));
  return max(l.x, l.y);
}
void main() {
  float far = 1.0 - smoothstep(500.0, 3400.0, length(at));
  float shadow = 1.0 - smoothstep(120.0, 330.0, length(max(abs(at) - vec2(120.0), 0.0)));
  vec3 c = vec3(0.0314, 0.0392, 0.0588) * (1.0 - 0.55 * shadow);
  c += vec3(0.30, 0.36, 0.46) * rule(at / 609.6 + 0.5) * 0.42 * far;
  float r = length(at - mark.xy);
  float ring = clamp(1.5 - abs(r - mark.z) / fwidth(r), 0.0, 1.0);
  c = mix(c, vec3(1.0, 0.353, 0.122), ring * mark.w);
  color = vec4(mix(vec3(0.0314, 0.0392, 0.0588), c, show), 1.0);
}`;

const BALL_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 place;
uniform mat4 camera;
uniform vec4 ball; // its middle and its radius
uniform vec2 roll;
out vec3 at;
out vec3 skin;
void main() {
  skin = place;
  vec3 p = vec3(place.x, place.y * roll.x - place.z * roll.y, place.y * roll.y + place.z * roll.x);
  at = ball.xyz + p * ball.w;
  gl_Position = camera * vec4(at, 1.0);
}`;
const BALL_FRAGMENT = `#version 300 es
precision highp float;
in vec3 at;
in vec3 skin;
uniform vec3 eye, sun;
uniform vec4 ball;
uniform vec3 holes[26];
uniform float alpha;
out vec4 color;
void main() {
  vec3 s = normalize(skin);
  float close = 0.0;
  for (int i = 0; i < 26; i++) close = max(close, dot(s, holes[i]));
  if (close > 0.978) discard;
  vec3 up = normalize(at - ball.xyz);
  vec3 look = normalize(eye - at);
  bool inside = dot(up, look) < 0.0;
  float light = inside ? 0.0 : max(dot(up, sun), 0.0);
  vec3 c = vec3(1.0, 0.353, 0.122) * (inside ? 0.16 : 0.42 + 0.72 * light);
  c += vec3(1.0, 0.75, 0.55) * (inside ? 0.0 : pow(max(dot(reflect(-sun, up), look), 0.0), 24.0) * 0.35);
  c = mix(c, vec3(1.0, 0.62, 0.40), smoothstep(0.966, 0.976, close) * (inside ? 0.0 : 0.8));
  color = vec4(c, alpha);
}`;

// The ball's way, the same width at any distance.
const WAY_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 from; // place, and how far along the way
layout(location = 1) in vec4 to;
uniform mat4 camera;
uniform vec2 screen;
uniform float width;
out float across;
out float when;
void main() {
  vec4 a = camera * vec4(from.xyz, 1.0), b = camera * vec4(to.xyz, 1.0);
  vec2 along = normalize((b.xy / b.w - a.xy / a.w) * screen + 1e-5);
  bool end = gl_VertexID > 1;
  across = (float(gl_VertexID & 1) * 2.0 - 1.0) * (0.5 * width + 1.0);
  when = end ? to.w : from.w;
  gl_Position = end ? b : a;
  gl_Position.xy += vec2(-along.y, along.x) * across * 2.0 / screen * gl_Position.w;
}`;
const WAY_FRAGMENT = `#version 300 es
precision highp float;
in float across;
in float when;
uniform float width, alpha;
uniform vec2 span; // from where to where it is drawn
out vec4 color;
void main() {
  if (when > span.y || when < span.x) discard;
  float tail = smoothstep(span.x, span.x + 0.25 * (span.y - span.x) + 0.001, when);
  color = vec4(1.0, 0.353, 0.122, alpha * mix(0.25, 1.0, tail) * clamp(0.5 * width + 0.5 - abs(across), 0.0, 1.0));
}`;

const RADIAN = Math.PI / 180;
const FRONT = 90; // the camera's heading when the robot faces you. The dial counts from here, 180 each way.
const BALL = 35; // mm, its radius in the CAD
const WHEEL = 72; // mm across, the flywheel
const RISE = 65 * RADIAN; // the angle of the shooter block's opening, measured in the CAD
// The middle of the ball on its way through the robot, read off a slice down the middle of the CAD: y and z.
const WAY = [[330, 36], [250, 36], [185, 36], [150, 42], [118, 60], [84, 65], [44, 68], [0, 76], [-30, 95], [-62, 118], [-92, 142], [-110, 172], [-112, 205], [-108, 240], [-106, 264], [-92, 300], [-76, 334]];
// Axles, in y and z, by moving group. Groups 1 to 4 pull the ball in, 5 throws it, 6 and 7 drive.
const AXLES = [[0, 0], [178, 112], [104, 127], [33, 145], [-34, 185], [-178, 264], [86, 48], [-130, 48]];

// Where the camera stands as the page goes by. Millimetres and degrees. "wide" and "tall" are how much has to fit in the free part of the screen.
const SHOTS = [
  {}, // the first screen, where the visitor holds the camera
  { heading: 116, pitch: 13, away: 1500, wide: 330, tall: 330, at: [0, 150, 105], cut: -300 }, // the intake
  { heading: 176, pitch: 5, away: 1700, wide: 430, tall: 400, at: [0, -10, 150], cut: -31 }, // cut open, from the side
  { heading: 190, pitch: 3, away: 1700, wide: 440, tall: 470, at: [0, -80, 270], cut: -31 }, // the shooter
  { heading: 222, pitch: 22, away: 2000, wide: 640, tall: 560, at: [0, 0, 170], cut: -300 }, // from behind, whole again
];

const share = (value) => Math.min(1, Math.max(0, value));
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

const stage = document.querySelector('[data-scene]');
const canvas = stage.querySelector('canvas');
const panel = document.querySelector('[data-panel]');
run().catch((reason) => { console.warn('3D scene:', reason.message); still(); });

// Without WebGL 2, without the file, or if the graphics card gives up: pictures of the same views, and no controls.
function still() {
  for (const place of document.querySelectorAll('[data-still]')) {
    if (place.querySelector('img')) continue;
    const picture = new Image();
    picture.loading = place === stage ? 'eager' : 'lazy';
    picture.alt = place === stage ? 'CAD drawing of The Phoenix, our robot, seen from the front corner' : '';
    const small = innerWidth <= 800 && place !== document.querySelector('[data-close]');
    picture.src = small ? place.dataset.still.replace('.webp', '-m.webp') : place.dataset.still;
    place.prepend(picture);
  }
  document.documentElement.classList.remove('is-live');
  document.documentElement.classList.add('is-still');
  canvas.hidden = true;
  panel.querySelector('[data-controls]').hidden = true;
}

async function open(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`the model did not load (${answer.status})`);
  const data = await new Response(answer.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const length = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
  const bytes = new Uint8Array(data, 4 + length);
  const [corners, codes, extras] = [0, 1, 2].map((k) => head.shapes.reduce((sum, s) => sum + s[k], 0));
  const wide = (from, i, n) => bytes[from + i] | bytes[from + n + i] << 8;
  const zig = (v) => v >> 1 ^ -(v & 1);
  let [v, c, e] = [0, corners * 6, 0];
  const far = corners * 6 + codes;

  const shapes = head.shapes.map(([many, coded]) => {
    const place = new Float32Array(many * 3);
    const last = [0, 0, 0];
    for (let i = 0; i < many; i++, v++) for (let k = 0; k < 3; k++) {
      last[k] += zig(wide(k * corners * 2, v, corners));
      place[i * 3 + k] = last[k] * head.q;
    }
    // Each triangle leans on an edge of a recent one, so most of them take a single byte.
    const faces = [];
    let edges = [];
    let recent = [];
    let next = 0;
    const corner = (low) => {
      if (low > 0 && low < 15) return recent[low - 1];
      const id = low ? next - wide(far, e++, extras) : next++;
      recent.unshift(id);
      if (recent.length > 14) recent.pop();
      return id;
    };
    for (const end = c + coded; c < end;) {
      const code = bytes[c++];
      let x, y, w;
      if (code >> 4 < 15) {
        [y, x] = edges[code >> 4];
        w = corner(code & 15);
      } else {
        x = corner(code & 15);
        y = corner(bytes[c++]);
        w = corner(bytes[c++]);
        edges.unshift([x, y]);
      }
      faces.push(x, y, w);
      edges.unshift([w, x], [y, w]);
      if (edges.length > 15) edges.length = 15;
    }
    return { place, faces, lines: outline(place, faces) };
  });
  return { shapes, copies: head.copies, names: head.names };
}

// The edges worth drawing: where two faces meet at an angle, or where a face ends.
function outline(place, faces) {
  const count = place.length / 3;
  const seen = new Map();
  const lines = [];
  const normal = new Float32Array(faces.length);
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f] * 3, faces[f + 1] * 3, faces[f + 2] * 3];
    const [ux, uy, uz] = [place[b] - place[a], place[b + 1] - place[a + 1], place[b + 2] - place[a + 2]];
    const [vx, vy, vz] = [place[c] - place[a], place[c + 1] - place[a + 1], place[c + 2] - place[a + 2]];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(x, y, z) || 1;
    normal.set([x / size, y / size, z / size], f);
  }
  for (let f = 0; f < faces.length; f += 3) for (let k = 0; k < 3; k++) {
    const [a, b] = [faces[f + k], faces[f + (k + 1) % 3]];
    const key = Math.min(a, b) * count + Math.max(a, b);
    const other = seen.get(key);
    if (other === undefined) seen.set(key, f);
    else {
      seen.delete(key);
      const bend = normal[f] * normal[other] + normal[f + 1] * normal[other + 1] + normal[f + 2] * normal[other + 2];
      if (bend < 0.72) lines.push(a, b);
    }
  }
  for (const key of seen.keys()) lines.push(Math.floor(key / count), key % count);
  return lines;
}

// Every copy of every shape, put in its place, in one list.
function assemble({ shapes, copies }) {
  const sum = (pick) => copies.reduce((total, [k]) => total + pick(shapes[k]), 0);
  const place = new Float32Array(sum((s) => s.place.length));
  const tag = new Uint8Array(place.length / 3 * 4);
  const faces = new Uint32Array(sum((s) => s.faces.length));
  const lines = new Uint32Array(sum((s) => s.lines.length));
  let [v, f, l] = [0, 0, 0];
  copies.forEach(([k, name, group, ...rest], id) => {
    const [w, x, y, z] = rest.slice(0, 4).map((q) => q / 32767);
    const move = rest.slice(4, 7).map((t) => t / 20);
    const turn = [
      1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
      2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
      2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
    ];
    const s = shapes[k];
    for (let i = 0; i < s.place.length; i += 3) {
      for (let r = 0; r < 3; r++) place[v * 3 + i + r] = turn[r * 3] * s.place[i] + turn[r * 3 + 1] * s.place[i + 1] + turn[r * 3 + 2] * s.place[i + 2] + move[r];
      tag.set([group, name, id & 255, id >> 8], (v + i / 3) * 4);
    }
    for (const i of s.faces) faces[f++] = v + i;
    for (const i of s.lines) lines[l++] = v + i;
    v += s.place.length / 3;
  });
  return { place, tag, faces, lines };
}

// A smooth curve through the points of the way, with the distance along it.
function smooth(points) {
  const out = [];
  let far = 0;
  for (let i = 0; i < points.length - 1; i++) for (let j = 0; j < 8; j++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[Math.min(points.length - 1, Math.max(0, i + k))]);
    const t = j / 8;
    const p = [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
    const last = out.at(-1);
    if (last) far += Math.hypot(p[0] - last[0], p[1] - last[1]);
    out.push([...p, far]);
  }
  return out;
}

async function run() {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL 2 is not available');
  gl.clearColor(0.0314, 0.0392, 0.0588, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  const loaded = await open(stage.dataset.scene);
  const model = assemble(loaded);
  const { copies, names } = loaded;
  const way = smooth(WAY);
  const length = way.at(-1)[2];

  const compile = (vertex, fragment) => {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([kind, source]) => {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    return program;
  };
  const ready = (program) => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'the graphics card gave up');
    const uniforms = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i).name.replace('[0]', ''));
    return { program, ...Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(program, name)])) };
  };
  const made = [[FACE_VERTEX, FACE_FRAGMENT], [FACE_VERTEX, EDGE_FRAGMENT], [FACE_VERTEX, PICK_FRAGMENT], [FLOOR_VERTEX, FLOOR_FRAGMENT], [BALL_VERTEX, BALL_FRAGMENT], [WAY_VERTEX, WAY_FRAGMENT]].map((pair) => compile(...pair));
  const [face, edge, pick, floor, round, trail] = made.map(ready);

  const buffer = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => {
    const made = gl.createBuffer();
    gl.bindBuffer(kind, made);
    gl.bufferData(kind, data, use);
    return made;
  };
  const list = (setup) => {
    const made = gl.createVertexArray();
    gl.bindVertexArray(made);
    setup();
    gl.bindVertexArray(null);
    return made;
  };
  const [placeBuffer, tagBuffer] = [buffer(model.place), buffer(model.tag)];
  const [solid, wire] = [model.faces, model.lines].map((data) => list(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, placeBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, tagBuffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 0, 0);
    buffer(data, gl.ELEMENT_ARRAY_BUFFER);
  }));
  const [facing, drawn] = [model.faces.length, model.lines.length];
  const empty = gl.createVertexArray();

  // The ball, a globe of 40 by 24, and the holes in it, spread evenly.
  const globe = [];
  for (let i = 0; i < 24; i++) for (let j = 0; j < 40; j++) {
    const p = (a, b) => [Math.sin(a * Math.PI / 24) * Math.cos(b * Math.PI / 20), Math.sin(a * Math.PI / 24) * Math.sin(b * Math.PI / 20), Math.cos(a * Math.PI / 24)];
    globe.push(...p(i, j), ...p(i + 1, j), ...p(i, j + 1), ...p(i, j + 1), ...p(i + 1, j), ...p(i + 1, j + 1));
  }
  const sphere = list(() => {
    buffer(new Float32Array(globe));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  });
  const holes = new Float32Array(Array.from({ length: 26 }, (_, i) => {
    const z = 1 - (i + 0.5) / 13;
    return [Math.sqrt(1 - z * z) * Math.cos(i * 2.39996), Math.sqrt(1 - z * z) * Math.sin(i * 2.39996), z];
  }).flat());

  const ribbon = (points, use) => {
    const store = buffer(points, gl.ARRAY_BUFFER, use);
    return { store, many: points.length / 4 - 1, vao: list(() => {
      gl.bindBuffer(gl.ARRAY_BUFFER, store);
      for (const k of [0, 1]) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 16, k * 16);
        gl.vertexAttribDivisor(k, 1);
      }
    }) };
  };
  const inside = ribbon(new Float32Array(way.flatMap(([y, z, far]) => [0, y, z, far / length])));
  const FLIGHT = 64;
  const outside = ribbon(new Float32Array((FLIGHT + 1) * 4), gl.DYNAMIC_DRAW);

  // A single dot to draw part numbers into, for finding out what the pointer is on.
  const probe = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, probe);
  for (const [kind, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT16]]) {
    const store = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorage(gl.RENDERBUFFER, format, 1, 1);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, kind, gl.RENDERBUFFER, store);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (gl.isContextLost()) throw new Error('the graphics card gave up');

  const read = Object.fromEntries([...panel.querySelectorAll('[data-read]')].map((el) => [el.dataset.read, el]));
  const inputs = Object.fromEntries([...panel.querySelectorAll('input')].map((el) => [el.name, el]));
  const button = panel.querySelector('[data-turn]');
  const steps = [...document.querySelectorAll('[data-step]')];
  const story = document.querySelector('[data-story]');
  const close = document.querySelector('[data-close]');
  const free = document.querySelector('[data-free]');
  const marks = [...document.querySelectorAll('[data-mark]')];
  let calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // What is asked for, and what is on screen. The second follows the first, like a damped dial.
  const want = { heading: FRONT + Number(inputs.heading.value), pitch: 17, path: 0, ball: 0, speed: Number(inputs.speed.value) };
  const now = { ...want };
  const eye = [0, 0, 0];
  const camera = new Float32Array(16);
  const spin = new Float32Array(32);
  const heat = new Float32Array(8);
  const angle = [0, 0, 0, 0, 0, 0, 0, 0];
  const inView = new Set();
  let right, up, forward, wide, tall, shift, shot, box, room, bar, first, spot;
  let picked = -1;
  let pointer = null;
  let asking = false;
  let drag = null;
  let turning = !calm;
  let started = calm ? -Infinity : 0;
  let cycle = calm ? 1.3 : -0.15; // the ball's trip on the first screen: 0 to 1 through the robot, 1 to 2 in the air
  let show = calm ? 1 : 0;
  let quality = 1;
  let late = 0;
  let last = 0;
  let asked = 0;
  let gone = false;
  let flown = -1;

  // How fast the ball leaves, in mm a second: a wheel rolling it along a fixed wall moves it at half the speed of its rim.
  const pace = () => Math.PI * WHEEL * now.speed / 60 / 2;
  const exit = way.at(-1);
  function flight() {
    const v = pace();
    const [vy, vz] = [v * Math.cos(RISE), v * Math.sin(RISE)];
    const time = (vz + Math.sqrt(vz * vz + 2 * 9810 * (exit[1] - BALL))) / 9810;
    return { time, far: vy * time, at: (t) => [0, exit[0] + vy * t, exit[1] + vz * t - 4905 * t * t] };
  }

  function follow() {
    if (!steps.length) return;
    const middle = bar + room / 2;
    const top = story.getBoundingClientRect();
    if (top.bottom < bar + room * 0.2) {
      want.path = 4;
      return;
    }
    const enter = share((bar + room - top.top) / room);
    // Each step is reached as its own middle passes the middle of the window.
    const centers = steps.map((el) => { const r = el.getBoundingClientRect(); return box.width < 800 ? r.bottom - room / 2 : r.top + r.height / 2; });
    let place = 0;
    for (let i = 0; i < centers.length - 1; i++) if (centers[i] < middle) place = i + share((middle - centers[i]) / (centers[i + 1] - centers[i]));
    const tail = share((middle - centers.at(-1)) / (room * 0.5));
    want.path = calm ? (enter > 0.5 ? 1 + Math.round(place) : 0) : ease(enter) + place;
    const stops = [0.17, 0.52, 0.8];
    const i = Math.floor(place);
    want.ball = calm ? stops[Math.round(place)] : enter < 1 ? 0.17 * share((enter - 0.35) / 0.65) : i >= 2 ? 0.8 + tail * 1.16 : mix(stops[i], stops[i + 1], place - i);
  }

  function visitor() {
    return { heading: now.heading, pitch: now.pitch, away: 1900, scale: first.scale, x: 0, y: 0, z: 185, cut: -300, px: first.x, py: first.y - scrollY };
  }
  function fixed(k) {
    const { heading, pitch, away, wide, tall, at: [x, y, z], cut } = SHOTS[k];
    const place = k === 4 ? closing() : spot;
    return { heading, pitch, away, scale: Math.min(place.width / wide, place.height / tall), x, y, z, cut, px: place.x, py: place.y };
  }
  function closing() {
    const r = close.getBoundingClientRect();
    return { x: r.left + r.width / 2, width: r.width * 0.92, y: r.top + r.height / 2, height: r.height * 0.92 };
  }
  function frameShot(path) {
    if (path >= 4) return fixed(4);
    const i = Math.min(2, Math.floor(path));
    const [a, b] = [i, i + 1].map((k) => k ? fixed(k) : visitor());
    const t = ease(path - i);
    const turnBy = ((b.heading - a.heading) % 360 + 540) % 360 - 180;
    return Object.fromEntries(Object.keys(b).map((key) => [key, key === 'heading' ? a.heading + turnBy * t : mix(a[key], b[key], t)]));
  }

  function aim() {
    shot = frameShot(now.path);
    const [h, p] = [shot.heading * RADIAN, shot.pitch * RADIAN];
    forward = [-Math.cos(p) * Math.cos(h), -Math.cos(p) * Math.sin(h), -Math.sin(p)];
    right = [-Math.sin(h), Math.cos(h), 0];
    up = [-Math.sin(p) * Math.cos(h), -Math.sin(p) * Math.sin(h), Math.cos(p)];
    [shot.x, shot.y, shot.z].forEach((v, i) => { eye[i] = v - shot.away * forward[i]; });
    tall = 2 * shot.away * shot.scale / box.height;
    wide = 2 * shot.away * shot.scale / box.width;
    shift = [2 * shot.px / box.width - 1, 1 - 2 * shot.py / box.height];
    const [near, far] = [Math.max(200, shot.away - 1500), shot.away + 5200];
    const rows = [
      right.map((v, i) => wide * v + shift[0] * forward[i]),
      up.map((v, i) => tall * v + shift[1] * forward[i]),
      forward.map((v) => v * (far + near) / (far - near)),
      forward,
    ];
    rows.forEach((row, r) => {
      for (let i = 0; i < 3; i++) camera[i * 4 + r] = row[i];
      camera[12 + r] = -(row[0] * eye[0] + row[1] * eye[1] + row[2] * eye[2]);
    });
    camera[14] -= 2 * far * near / (far - near);
  }

  function project([x, y, z]) {
    const at = [0, 1, 3].map((r) => x * camera[r] + y * camera[4 + r] + z * camera[8 + r] + camera[12 + r]);
    return [(at[0] / at[2] + 1) / 2 * box.width, (1 - at[1] / at[2]) / 2 * box.height];
  }

  function along(part) {
    const far = share(part) * length;
    let i = 1;
    while (i < way.length - 1 && way[i][2] < far) i++;
    const t = share((far - way[i - 1][2]) / (way[i][2] - way[i - 1][2]));
    return [0, mix(way[i - 1][0], way[i][0], t), mix(way[i - 1][1], way[i][1], t)];
  }

  // Which part is under the pointer.
  function touch() {
    asking = false;
    if (!pointer || now.path > 0.02) return choose(-1);
    const near = camera.slice();
    // Blow that one dot up until it fills the picture.
    for (let c = 0; c < 4; c++) {
      near[c * 4] = (camera[c * 4] - pointer[0] * camera[c * 4 + 3]) * canvas.width;
      near[c * 4 + 1] = (camera[c * 4 + 1] - pointer[1] * camera[c * 4 + 3]) * canvas.height;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, probe);
    gl.viewport(0, 0, 1, 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pick.program);
    gl.uniformMatrix4fv(pick.camera, false, near);
    gl.uniform4fv(pick.spin, spin);
    gl.uniform1f(pick.cut, shot.cut);
    gl.bindVertexArray(solid);
    gl.drawElements(gl.TRIANGLES, facing, gl.UNSIGNED_INT, 0);
    const dot = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0314, 0.0392, 0.0588, 1);
    choose(dot[2] ? dot[0] + dot[1] * 256 : -1);
  }

  function choose(id) {
    if (id === picked) return;
    picked = id;
    wake(); // to light it up
    if (id < 0) {
      read.part.textContent = 'Whole robot';
      read.size.textContent = read.size.dataset.whole;
    } else {
      const [, name, , , , , , , , , ...size] = copies[id];
      read.part.textContent = names[name] === 'Frame' ? 'Small part' : names[name];
      read.size.textContent = `${size.join(' × ')} mm`;
    }
  }

  function size() {
    if (gone || !canvas.clientWidth) return;
    box = { width: canvas.clientWidth, height: canvas.clientHeight };
    bar = document.querySelector('.nav').offsetHeight;
    room = document.documentElement.clientHeight - bar;
    const hero = free.getBoundingClientRect();
    first = { x: hero.left + hero.width / 2, y: hero.top + scrollY + hero.height / 2, scale: Math.min(hero.width / 640, hero.height / 500) };
    const narrow = box.width < 800;
    spot = narrow
      ? { x: box.width / 2, width: box.width * 0.86, y: bar + room * 0.27, height: room * 0.42 }
      : { x: box.width * 0.68, width: box.width * 0.52, y: bar + room * 0.5, height: room * 0.8 };
    const scale = Math.min(devicePixelRatio, 2) * quality;
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    follow();
    paint();
  }

  function say(name, text) {
    if (read[name].textContent === text) return;
    read[name].textContent = text;
    inputs[name]?.setAttribute('aria-valuetext', text);
  }

  function paint() {
    aim();
    const telling = ease(share(now.path * 1.6 - 0.4));
    const ending = now.path >= 4;
    const trip = now.path > 0.4 && !ending ? now.ball : cycle;
    AXLES.forEach(([y, z], i) => spin.set([y, z, Math.cos(angle[i]), Math.sin(angle[i])], i * 4));
    // The wheels that hold the ball right now are the live ones.
    const place = along(trip);
    for (let i = 1; i < 6; i++) {
      const reach = Math.hypot(place[1] - AXLES[i][0], place[2] - AXLES[i][1]);
      heat[i] = trip > 1.02 || trip < 0 ? 0 : ease(share((118 - reach) / 40));
    }
    const sunAt = (shot.heading - 38) * RADIAN;
    const sun = [0.74 * Math.cos(sunAt), 0.74 * Math.sin(sunAt), 0.67];

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);

    const throwing = flight();
    const flying = trip > 1 ? Math.min(throwing.time, (trip - 1) * throwing.time) : 0;
    gl.useProgram(floor.program);
    gl.uniformMatrix4fv(floor.camera, false, camera);
    gl.uniform1f(floor.show, show);
    gl.uniform4f(floor.mark, 0, exit[0] + throwing.far, 90, now.path < 0.5 || trip > 1 ? 0.7 : 0);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.2, 2);
    for (const [program, vao, kind, many] of [[face, solid, gl.TRIANGLES, facing], [edge, wire, gl.LINES, drawn]]) {
      gl.useProgram(program.program);
      gl.uniformMatrix4fv(program.camera, false, camera);
      gl.uniform4fv(program.spin, spin);
      gl.uniform1fv(program.heat, heat);
      gl.uniform3fv(program.eye, eye);
      gl.uniform1f(program.cut, shot.cut);
      gl.uniform1f(program.picked, picked);
      gl.uniform1f(program.show, show);
      if (program === face) gl.uniform3fv(program.sun, sun);
      else {
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.uniform1f(program.away, shot.away);
        // Where the lines crowd together on a small picture, each one is drawn lighter.
        gl.uniform1f(program.ink, mix(0.28, 0.72, share((shot.scale * Math.min(devicePixelRatio, 2) - 0.5) / 1.6)));
      }
      gl.bindVertexArray(vao);
      gl.drawElements(kind, many, gl.UNSIGNED_INT, 0);
    }

    // The ball and the way it has come.
    if (trip > 0 && !ending) {
      const fade = show * (trip > 1.9 ? share((2.1 - trip) / 0.2) : 1);
      gl.useProgram(trail.program);
      gl.uniformMatrix4fv(trail.camera, false, camera);
      gl.uniform2f(trail.screen, canvas.width, canvas.height);
      gl.uniform1f(trail.width, 1.75 * Math.min(devicePixelRatio, 2));
      if (telling > 0) {
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1f(trail.alpha, 0.85 * telling * fade);
        gl.uniform2f(trail.span, 0, share(trip));
        gl.bindVertexArray(inside.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, inside.many);
        gl.enable(gl.DEPTH_TEST);
      }
      // On a narrow screen the shot would cross the headline, so there only the ball is drawn.
      if (trip > 1 && (box.width >= 800 || now.path > 0.5)) {
        if (flown !== now.speed) {
          flown = now.speed;
          const points = new Float32Array((FLIGHT + 1) * 4);
          for (let i = 0; i <= FLIGHT; i++) points.set([...throwing.at(throwing.time * i / FLIGHT), i / FLIGHT], i * 4);
          gl.bindBuffer(gl.ARRAY_BUFFER, outside.store);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, points);
        }
        gl.uniform1f(trail.alpha, 0.9 * fade);
        gl.uniform2f(trail.span, 0, flying / throwing.time);
        gl.bindVertexArray(outside.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, outside.many);
      }
      gl.depthMask(true);
      const at = trip > 1 ? throwing.at(flying) : place;
      const roll = trip * 7;
      gl.useProgram(round.program);
      gl.uniformMatrix4fv(round.camera, false, camera);
      gl.uniform4f(round.ball, ...at, BALL);
      gl.uniform2f(round.roll, Math.cos(roll), Math.sin(roll));
      gl.uniform3fv(round.eye, eye);
      gl.uniform3fv(round.sun, sun);
      gl.uniform3fv(round.holes, holes);
      gl.uniform1f(round.alpha, fade * share(trip * 20));
      gl.bindVertexArray(sphere);
      gl.drawArrays(gl.TRIANGLES, 0, globe.length / 3);
    }
    gl.depthMask(true);

    marks.forEach((el, i) => {
      const [x, y] = project(el.dataset.mark.split(' ').map(Number));
      el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      el.classList.toggle('is-on', Math.abs(now.path - 1 - i) < 0.22);
    });
    if (asking) touch();
    if (now.path < 1) {
      const heading = Math.round(((now.heading - FRONT + 180) % 360 + 360) % 360) - 180;
      say('heading', `${heading}°`.replace('-', '−'));
      if (document.activeElement !== inputs.heading || turning || drag) inputs.heading.value = heading;
      say('speed', `${(Math.round(now.speed / 50) * 50).toLocaleString('en-US')} rpm`);
      say('range', `${(throwing.far / 1000).toFixed(1)} m`);
    }
  }

  function frame(time) {
    asked = 0;
    if (gone) return;
    const step = Math.min(0.1, Math.max(0, time - last) / 1000);
    last = time;
    if (!started) started = time;

    // If the graphics card cannot keep up, draw fewer dots. If that is not enough, stand still.
    late = step > 0.026 ? late + Math.round(step * 30) : Math.max(0, late - 1);
    if (late > (quality > 0.5 ? 26 : 150)) {
      late = 0;
      if (quality > 0.5) {
        quality *= 0.8;
        size();
      } else if (step > 0.06 && turning) hold(true);
    }

    follow();
    show = calm ? 1 : ease(share((time - started) / 1400));
    const idle = turning && want.path < 0.02 && inView.has(stage);
    if (idle && !drag && picked < 0) want.heading += step * 5;
    if (idle) {
      cycle += step / (cycle > 1 ? flight().time * 1.7 : 2.7);
      if (cycle > 2.12) cycle = -0.3;
    }
    const before = now.ball;
    const cut = now.path !== want.path;
    if (now.path >= 4 !== want.path >= 4) now.path = want.path;
    let moving = show < 1 || Boolean(drag);
    for (const key of Object.keys(want)) {
      const left = want[key] - now[key];
      now[key] = calm || Math.abs(left) < 1e-4 ? want[key] : now[key] + left * (1 - Math.exp(-step * 8));
      moving ||= now[key] !== want[key];
    }
    // Slower than the real wheels, so that they can be seen to turn.
    const drive = idle ? step : Math.abs(now.ball - before) * 4;
    for (let i = 1; i < 5; i++) angle[i] -= drive * 5;
    angle[5] += drive * now.speed / 300;

    if (pointer && !drag && idle) asking = true;
    paint();
    if (calm && cut) canvas.animate({ opacity: [0, 1] }, 500);
    document.documentElement.classList.add('is-live');
    if (moving || idle) wake();
  }

  function wake() {
    if (!asked && inView.size && !gone && box) asked = requestAnimationFrame(frame);
  }

  function hold(state) {
    turning = !state;
    button.textContent = turning ? 'Hold' : calm ? 'Animate' : 'Run';
    last = performance.now();
    wake();
  }

  // Where the system asks for less motion, nothing moves until the visitor presses the button. Then the scene may.
  function allow() {
    calm = false;
    started = performance.now() - 5000;
    cycle = -0.05;
  }

  const spotOf = (event) => [event.clientX / box.width * 2 - 1, 1 - event.clientY / box.height * 2];
  canvas.addEventListener('pointermove', (event) => {
    pointer = spotOf(event);
    asking = !drag;
    if (drag) {
      const [x, y] = [event.clientX - drag.x, event.pointerType === 'mouse' ? event.clientY - drag.y : 0];
      if (Math.abs(x) + Math.abs(y) > 4) drag.on = true;
      want.heading = drag.heading - x * 0.35;
      want.pitch = Math.min(70, Math.max(2, drag.pitch + y * 0.2));
    }
    wake();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button || now.path > 0.5) return;
    drag = { x: event.clientX, y: event.clientY, heading: now.heading, pitch: now.pitch, on: false };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-held');
    wake();
  });
  const release = () => { drag = null; canvas.classList.remove('is-held'); wake(); };
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch' && drag && !drag.on) { pointer = spotOf(event); asking = true; }
    release();
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; release(); });
  canvas.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'touch') return;
    pointer = null;
    choose(-1);
    wake();
  });
  canvas.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[event.key];
    if (!step || want.path > 0.5) return;
    event.preventDefault();
    want.heading += step[0];
    want.pitch = Math.min(70, Math.max(2, want.pitch + step[1]));
    wake();
  });

  inputs.heading.addEventListener('input', () => {
    now.heading = ((now.heading - FRONT + 180) % 360 + 360) % 360 - 180 + FRONT;
    want.heading = FRONT + Number(inputs.heading.value);
    if (turning) hold(true);
    wake();
  });
  // It stands still for whoever takes the dial, so the needle stays under their finger.
  inputs.heading.addEventListener('pointerdown', () => { want.heading = now.heading; if (turning) hold(true); });
  inputs.speed.addEventListener('input', () => { want.speed = Number(inputs.speed.value); wake(); });
  button.addEventListener('click', () => {
    if (calm) allow();
    hold(turning);
  });
  addEventListener('scroll', () => { if (want.path < 0.02 || box) wake(); }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => { gone = true; still(); });

  size();
  const layout = new ResizeObserver(size);
  layout.observe(canvas);
  layout.observe(document.body);
  const watch = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) isIntersecting ? inView.add(target) : inView.delete(target);
    last = performance.now();
    wake();
  });
  for (const place of [stage, story, close]) watch.observe(place);
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'The Phoenix in 3D. The arrow keys turn it.');
  panel.querySelector('[data-controls]').hidden = false;
  panel.querySelector('[data-hint]').textContent = matchMedia('(hover: hover)').matches ? 'Point at a part. Drag to turn.' : 'Tap a part. Drag to turn.';
  hold(!turning);
}
