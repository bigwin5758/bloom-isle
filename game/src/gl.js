// The WebGL renderer: one world shader with a tiny procedural texture in it (so there are no image
// files at all), a sky pass with a painted sun and cloud sea, water, growth sprites, block
// particles and the highlight box. Nothing here loads a file from the network.
import { BLOCKS, WATER } from './config.js';
import { invert, lookAt, multiply, perspective } from './math.js';
import { buildChunk, STRIDE } from './mesh.js';
import { CHUNKS_X, CHUNKS_Z } from './world.js';

const SKY_VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.999, 1.0);
}`;

const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform vec3 uSunDir;
uniform float uTime;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += noise(p) * a;
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 far = uInvViewProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uEye);

  vec3 zenith = vec3(0.40, 0.67, 0.94);
  vec3 horizon = vec3(0.87, 0.95, 1.0);
  vec3 cloudSea = vec3(0.93, 0.96, 1.0);
  vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.62, dir.y));

  float sun = max(dot(dir, uSunDir), 0.0);
  col += vec3(1.0, 0.93, 0.74) * pow(sun, 96.0) * 1.2;
  col += vec3(1.0, 0.89, 0.70) * pow(sun, 7.0) * 0.20;

  if (dir.y > 0.015) {
    float t = 1.0 / max(dir.y, 0.05);
    vec2 p = dir.xz * t * 0.55 + vec2(uTime * 0.006, uTime * 0.003);
    float cloud = fbm(p * 1.7);
    float band = smoothstep(0.02, 0.18, dir.y);
    float cover = smoothstep(0.52, 0.80, cloud) * band * 0.85;
    col = mix(col, vec3(1.0, 0.99, 0.97), cover);
    col = mix(col, vec3(0.98, 0.99, 1.0), smoothstep(0.10, 1.0, dir.y) * 0.06);
  } else {
    float t = 1.0 / max(-dir.y, 0.05);
    vec2 p = dir.xz * t * 0.35 + vec2(uTime * 0.004, 0.0);
    float fluff = fbm(p * 2.2) * 0.5 + fbm(p * 5.1) * 0.5;
    float y = smoothstep(0.0, -0.35, dir.y);
    col = mix(cloudSea, vec3(0.79, 0.87, 0.95), y);
    col = mix(col, vec3(1.0), smoothstep(0.45, 0.85, fluff) * (1.0 - y * 0.5));
  }
  outColor = vec4(col, 1.0);
}`;

const WORLD_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aType;
layout(location = 4) in float aGlow;
uniform mat4 uViewProj;
out vec3 vColor;
out vec2 vUv;
out float vType;
out float vGlow;
out vec3 vWorld;
void main() {
  vColor = aColor;
  vUv = aUv;
  vType = aType;
  vGlow = aGlow;
  vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const WORLD_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUv;
in float vType;
in float vGlow;
in vec3 vWorld;
uniform vec3 uEye;
uniform vec3 uFog;
uniform float uTime;
uniform float uAlpha;
uniform float uWave;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(127.11, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

void main() {
  vec3 base = vColor;
  int type = int(vType + 0.5);
  float detail = 1.0;

  if (type == 6) {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float ang = atan(p.y, p.x);
    float petals = 0.55 + 0.45 * cos(ang * 5.0 + 1.57);
    float mask = smoothstep(0.86, 0.62, r + petals * 0.10);
    vec3 petal = vec3(1.0, 0.55, 0.75);
    vec3 heart = vec3(1.0, 0.90, 0.50);
    vec3 flower = mix(petal, heart, smoothstep(0.34, 0.10, r));
    float leaf = smoothstep(0.20, 0.05, abs(r - 0.72));
    base = mix(vec3(0.30, 0.62, 0.34), flower, mask);
    detail = 0.94 + mask * 0.06;
  } else if (type == 7) {
    float facet = abs(fract(vUv.x * 2.0 + vUv.y * 2.4) - 0.5) * 2.0;
    detail = 0.82 + facet * 0.34;
    base *= 0.9 + 0.25 * smoothstep(0.0, 0.7, vUv.y);
  } else if (type == 10) {
    float vein = smoothstep(0.92, 1.0, sin(vUv.x * 19.0 + vUv.y * 7.0) * 0.5 + 0.5);
    detail = 0.86 + vein * 0.30;
  } else if (type == 4) {
    float grain = fract(vUv.x * 5.0 + hash(floor(vUv * 8.0)) * 0.35);
    detail = 0.90 + smoothstep(0.0, 0.18, grain) * 0.12;
  } else if (type == 1) {
    detail = 0.96 + hash(floor(vUv * 7.0)) * 0.07;
  } else {
    detail = 0.95 + hash(floor(vUv * 6.0)) * 0.08;
  }

  float edge = smoothstep(0.0, 0.05, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  detail *= 0.86 + edge * 0.14;

  vec3 tint = base * detail;
  if (uWave > 0.5) {
    float ripple = sin(vWorld.x * 2.1 + uTime * 1.7) * sin(vWorld.z * 2.4 - uTime * 1.2);
    tint *= 0.94 + ripple * 0.06;
    tint += vec3(0.06, 0.10, 0.12) * smoothstep(0.6, 1.0, ripple);
  }
  tint += base * vGlow * (0.45 + 0.35 * sin(uTime * 2.2 + vWorld.x * 1.1 + vWorld.z * 1.7));

  float dist = distance(vWorld, uEye);
  float fog = 1.0 - exp(-pow(dist * 0.0135, 2.0));
  vec3 color = mix(tint, uFog, clamp(fog, 0.0, 0.92));
  outColor = vec4(color, uAlpha);
}`;

const PART_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
uniform float uScale;
out vec3 vColor;
out float vFade;
void main() {
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aSize * uScale / max(clip.w, 0.2), 2.0, 42.0);
  vColor = aColor;
  vFade = clamp(1.0 - clip.w / 90.0, 0.0, 1.0);
}`;

const PART_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in float vFade;
out vec4 outColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.12, d) * vFade;
  outColor = vec4(vColor, a);
}`;

const LINE_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const LINE_FRAG = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

const SUN = normalize3([0.42, 0.82, 0.34]);
const FOG = [0.80, 0.90, 0.98];

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vertSource, fragSource) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vertSource));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fragSource));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(prog)}`);
  return prog;
}

function uniforms(gl, prog, names) {
  const map = {};
  for (const name of names) map[name] = gl.getUniformLocation(prog, name);
  return map;
}

/** Create the renderer for a canvas, or throw if WebGL2 is unavailable. */
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is not available in this browser.');

  const worldProg = program(gl, WORLD_VERT, WORLD_FRAG);
  const worldU = uniforms(gl, worldProg, ['uViewProj', 'uEye', 'uFog', 'uTime', 'uAlpha', 'uWave']);

  const skyProg = program(gl, SKY_VERT, SKY_FRAG);
  const skyU = uniforms(gl, skyProg, ['uInvViewProj', 'uEye', 'uSunDir', 'uTime']);
  const skyVao = gl.createVertexArray();

  const partProg = program(gl, PART_VERT, PART_FRAG);
  const partU = uniforms(gl, partProg, ['uViewProj', 'uScale']);
  const partVao = gl.createVertexArray();
  const partBuffer = gl.createBuffer();
  gl.bindVertexArray(partVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 7 * 4, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 7 * 4, 6 * 4);

  const lineProg = program(gl, LINE_VERT, LINE_FRAG);
  const lineU = uniforms(gl, lineProg, ['uViewProj', 'uColor']);
  const lineVao = gl.createVertexArray();
  const lineBuffer = gl.createBuffer();
  gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 3 * 4, 0);
  gl.bindVertexArray(null);

  const proj = perspective(new Float32Array(16), (68 * Math.PI) / 180, canvas.width / canvas.height, 0.06, 220);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const invViewProj = new Float32Array(16);
  const eye = [0, 0, 0];
  const look = [0, 0, -1];

  const chunkMeshes = new Map();
  const growthVao = gl.createVertexArray();
  const growthBuffer = gl.createBuffer();
  gl.bindVertexArray(growthVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, growthBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, 240 * 4 * STRIDE * 4, gl.DYNAMIC_DRAW);
  const strideBytes = STRIDE * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideBytes, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideBytes, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, strideBytes, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, strideBytes, 32);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, strideBytes, 36);
  gl.bindVertexArray(null);

  const particles = [];
  // One scratch buffer, reused by every frame's sprouts: growth changes every frame, but the array
  // holding it need not be allocated again each time.
  let growthScratch = new Float32Array(512 * 4 * STRIDE);

  function makeChunkMesh(key, result) {
    const mesh = chunkMeshes.get(key);
    const opaque = upload(result.opaque.data);
    const water = upload(result.water.data);
    if (mesh) {
      gl.deleteBuffer(mesh.opaque.buffer);
      gl.deleteBuffer(mesh.water.buffer);
      gl.deleteVertexArray(mesh.opaque.vao);
      gl.deleteVertexArray(mesh.water.vao);
      mesh.opaque = opaque;
      mesh.water = water;
    } else {
      chunkMeshes.set(key, { opaque, water });
    }
  }

  function upload(data) {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const bytes = STRIDE * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, bytes, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, bytes, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, bytes, 32);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, bytes, 36);
    gl.bindVertexArray(null);
    return { vao, buffer, vertices: data.length / STRIDE };
  }

  /** Rebuild the chunks the world marked dirty; called once a frame before drawing. */
  function syncWorld(world) {
    for (const key of world.dirty) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx >= CHUNKS_X || cz >= CHUNKS_Z) continue;
      makeChunkMesh(key, buildChunk(world, cx, cz));
    }
    world.dirty.clear();
  }

  function resize(width, height) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  function setCamera(position, yaw, pitch) {
    eye[0] = position[0]; eye[1] = position[1]; eye[2] = position[2];
    look[0] = position[0] + Math.sin(yaw) * Math.cos(pitch);
    look[1] = position[1] + Math.sin(pitch);
    look[2] = position[2] + Math.cos(yaw) * Math.cos(pitch);
    perspective(proj, (68 * Math.PI) / 180, canvas.width / canvas.height, 0.06, 220);
    lookAt(view, eye, look, [0, 1, 0]);
    multiply(viewProj, proj, view);
    invert(invViewProj, viewProj);
  }

  /** Aim the camera at a point instead of by yaw/pitch (title screen and screenshots). */
  function setCameraLook(position, target) {
    eye[0] = position[0]; eye[1] = position[1]; eye[2] = position[2];
    look[0] = target[0]; look[1] = target[1]; look[2] = target[2];
    perspective(proj, (68 * Math.PI) / 180, canvas.width / canvas.height, 0.06, 220);
    lookAt(view, eye, look, [0, 1, 0]);
    multiply(viewProj, proj, view);
    invert(invViewProj, viewProj);
  }

  /** Camera position and direction, for the rules to raycast from. */
  function cameraRay() {
    return { origin: [eye[0], eye[1], eye[2]], direction: [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]] };
  }

  function draw(time) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(FOG[0], FOG[1], FOG[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky, behind everything.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.uniformMatrix4fv(skyU.uInvViewProj, false, invViewProj);
    gl.uniform3fv(skyU.uEye, eye);
    gl.uniform3fv(skyU.uSunDir, SUN);
    gl.uniform1f(skyU.uTime, time);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // Opaque blocks.
    gl.useProgram(worldProg);
    gl.uniformMatrix4fv(worldU.uViewProj, false, viewProj);
    gl.uniform3fv(worldU.uEye, eye);
    gl.uniform3fv(worldU.uFog, FOG);
    gl.uniform1f(worldU.uTime, time);
    gl.uniform1f(worldU.uAlpha, 1);
    gl.uniform1f(worldU.uWave, 0);
    for (const mesh of chunkMeshes.values()) {
      if (!mesh.opaque.vertices) continue;
      gl.bindVertexArray(mesh.opaque.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.opaque.vertices);
    }
  }

  function drawGrowth(world, growth, time) {
    if (!growth.length) return;
    // draw() left CULL_FACE on; the sprites are crossed quads emitted both ways, so that is fine.
    const values = [];
    for (const plant of growth) {
      const stage = Math.min(1, plant.t / plant.duration);
      const scale = 0.22 + stage * 0.78;
      const h = 0.3 + stage * 0.7;
      const color = plant.color;
      const cx = plant.x + 0.5;
      const cz = plant.z + 0.5;
      const y0 = plant.y + 0.02;
      const w = 0.34 * scale;
      const planes = [
        [[cx - w, cz - w], [cx + w, cz + w]],
        [[cx + w, cz - w], [cx - w, cz + w]],
      ];
      for (const [a, b] of planes) {
        for (const flip of [false, true]) {
          const corners = flip
            ? [[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y0 + h, a[1]], [b[0], y0 + h, b[1]]]
            : [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]]];
          const uvs = flip ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
          for (let i = 0; i < 4; i += 1) {
            values.push(corners[i][0], corners[i][1], corners[i][2], color[0], color[1], color[2], uvs[i][0], uvs[i][1], 6, 0.25);
          }
        }
      }
    }
    gl.useProgram(worldProg);
    gl.uniform1f(worldU.uAlpha, 1);
    gl.bindVertexArray(growthVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, growthBuffer);
    if (values.length > growthScratch.length) growthScratch = new Float32Array(values.length * 2);
    growthScratch.set(values);
    gl.bufferData(gl.ARRAY_BUFFER, growthScratch.subarray(0, values.length), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, values.length / STRIDE);
  }

  function drawWater(world, time) {
    gl.useProgram(worldProg);
    gl.uniform1f(worldU.uAlpha, 0.66);
    gl.uniform1f(worldU.uWave, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    for (const mesh of chunkMeshes.values()) {
      if (!mesh.water.vertices) continue;
      gl.bindVertexArray(mesh.water.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.water.vertices);
    }
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1f(worldU.uWave, 0);
  }

  function drawHighlight(cell) {
    if (!cell) return;
    const [x, y, z] = cell;
    const e = 0.004;
    const a = [x - e, y - e, z - e];
    const b = [x + 1 + e, y + 1 + e, z + 1 + e];
    const p = [
      [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]],
      [b[0], a[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], a[2]],
      [a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]],
      [b[0], b[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]],
      [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]],
      [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]],
    ];
    const data = new Float32Array(p.length * 3);
    for (let i = 0; i < p.length; i += 1) data.set(p[i], i * 3);
    gl.useProgram(lineProg);
    gl.uniformMatrix4fv(lineU.uViewProj, false, viewProj);
    gl.uniform4f(lineU.uColor, 0.99, 0.99, 0.86, 0.85);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, p.length);
  }

  function drawParticles(dt) {
    if (particles.length === 0) return;
    const scale = canvas.height / 720;
    const values = [];
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = Math.min(1, p.life / 0.35);
      values.push(p.x, p.y, p.z, p.color[0] * fade, p.color[1] * fade, p.color[2] * fade, p.size * fade);
    }
    if (!values.length) return;
    gl.useProgram(partProg);
    gl.uniformMatrix4fv(partU.uViewProj, false, viewProj);
    gl.uniform1f(partU.uScale, scale);
    gl.bindVertexArray(partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, values.length / 7);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  function spawnBurst(x, y, z, color, count, spread = 3.2) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 380) break;
      particles.push({
        x, y, z,
        vx: (Math.random() - 0.5) * spread,
        vy: 1.4 + Math.random() * spread * 1.3,
        vz: (Math.random() - 0.5) * spread,
        life: 0.55 + Math.random() * 0.7,
        size: 3 + Math.random() * 4,
        color,
      });
    }
  }

  function spawnSpark(x, y, z, color) {
    if (particles.length > 380) return;
    particles.push({ x, y, z, vx: (Math.random() - 0.5) * 0.7, vy: 0.7 + Math.random() * 1.1, vz: (Math.random() - 0.5) * 0.7, life: 0.8 + Math.random() * 0.6, size: 2.5 + Math.random() * 2.5, color });
  }

  return {
    gl,
    resize,
    syncWorld,
    setCamera,
    setCameraLook,
    cameraRay,
    draw,
    drawGrowth,
    drawWater,
    drawHighlight,
    drawParticles,
    spawnBurst,
    spawnSpark,
    blockColor: (id) => BLOCKS[id].colors[0],
    waterId: WATER,
  };
}
