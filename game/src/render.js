// The renderer: one WebGL context, a sky gradient, the island's chunk meshes with distance fog,
// the growing sprouts, and the outline of the block the player is pointing at.
import { CHUNK, SEEDS, WORLD } from './config.js';
import { buildChunk, buildClouds, buildSproutFace } from './mesh.js';
import { createRandom } from './random.js';

const FOG = { color: [0.86, 0.94, 1.0], near: 46, far: 108 };
const HORIZON = [0.87, 0.95, 1.0];
const ZENITH = [0.44, 0.68, 0.93];
const SUN = [1.0, 0.93, 0.74];

const WORLD_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uEye;
varying vec3 vColor;
varying float vDist;
varying float vHeight;
void main() {
  vColor = aColor;
  vDist = distance(aPos, uEye);
  vHeight = aPos.y;
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const WORLD_FS = `
precision mediump float;
varying vec3 vColor;
varying float vDist;
varying float vHeight;
uniform vec3 uFog;
uniform float uNear;
uniform float uFar;
void main() {
  float fog = smoothstep(uNear, uFar, vDist);
  vec3 lit = vColor * (0.92 + 0.08 * smoothstep(0.0, 40.0, vHeight));
  gl_FragColor = vec4(mix(lit, uFog, fog), 1.0);
}`;

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 vUv;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSun;
uniform vec2 uSunPos;
void main() {
  float t = pow(clamp(vUv.y, 0.0, 1.0), 0.85);
  vec3 sky = mix(uHorizon, uZenith, t);
  float d = distance(vUv, uSunPos);
  float glow = smoothstep(0.55, 0.0, d);
  sky = mix(sky, uSun, glow * 0.55);
  float halo = smoothstep(0.16, 0.0, d);
  sky += uSun * halo * 0.35;
  gl_FragColor = vec4(sky, 1.0);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
void main() {
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

/** Column-major perspective for a y-up, right-handed view. */
export function perspective(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/** Look from `eye` toward yaw/pitch (yaw 0 looks toward -z). */
export function viewMatrix(out, eye, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const fx = sy * cp;
  const fy = sp;
  const fz = -cy * cp;
  const rx = cy;
  const rz = sy;
  const ux = -sy * sp;
  const uy = cp;
  const uz = cy * sp;
  out[0] = rx;
  out[1] = ux;
  out[2] = -fx;
  out[3] = 0;
  out[4] = 0;
  out[5] = uy;
  out[6] = -fy;
  out[7] = 0;
  out[8] = rz;
  out[9] = uz;
  out[10] = -fz;
  out[11] = 0;
  out[12] = -(rx * eye.x + rz * eye.z);
  out[13] = -(ux * eye.x + uy * eye.y + uz * eye.z);
  out[14] = fx * eye.x + fy * eye.y + fz * eye.z;
  out[15] = 1;
  return out;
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

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('Bloom Isle needs WebGL, which this browser did not give us.');

  const worldProgram = program(gl, WORLD_VS, WORLD_FS);
  const worldLoc = {
    aPos: gl.getAttribLocation(worldProgram, 'aPos'),
    aColor: gl.getAttribLocation(worldProgram, 'aColor'),
    uProj: gl.getUniformLocation(worldProgram, 'uProj'),
    uView: gl.getUniformLocation(worldProgram, 'uView'),
    uEye: gl.getUniformLocation(worldProgram, 'uEye'),
    uFog: gl.getUniformLocation(worldProgram, 'uFog'),
    uNear: gl.getUniformLocation(worldProgram, 'uNear'),
    uFar: gl.getUniformLocation(worldProgram, 'uFar'),
  };
  const skyProgram = program(gl, SKY_VS, SKY_FS);
  const skyLoc = {
    aPos: gl.getAttribLocation(skyProgram, 'aPos'),
    uHorizon: gl.getUniformLocation(skyProgram, 'uHorizon'),
    uZenith: gl.getUniformLocation(skyProgram, 'uZenith'),
    uSun: gl.getUniformLocation(skyProgram, 'uSun'),
    uSunPos: gl.getUniformLocation(skyProgram, 'uSunPos'),
  };
  const lineProgram = program(gl, LINE_VS, LINE_FS);
  const lineLoc = {
    aPos: gl.getAttribLocation(lineProgram, 'aPos'),
    uProj: gl.getUniformLocation(lineProgram, 'uProj'),
    uView: gl.getUniformLocation(lineProgram, 'uView'),
    uColor: gl.getUniformLocation(lineProgram, 'uColor'),
  };

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const lineBuffer = gl.createBuffer();
  const boxEdges = (() => {
    const p = [];
    const c = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (const [a, b] of edges) p.push(...c[a], ...c[b]);
    return new Float32Array(p);
  })();

  const chunks = new Map();
  const proj = new Float32Array(16);
  const view = new Float32Array(16);

  let clouds = null;
  let sproutBuffer = gl.createBuffer();
  let sproutCount = 0;

  function uploadGeometry(buffer, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return data.length / 6;
  }

  function rebuild(world, key) {
    const [cx, cy, cz] = key.split(',').map(Number);
    const verts = buildChunk(world, cx, cy, cz);
    const existing = chunks.get(key);
    if (verts.length === 0) {
      if (existing) {
        gl.deleteBuffer(existing.buffer);
        chunks.delete(key);
      }
      return;
    }
    const buffer = existing ? existing.buffer : gl.createBuffer();
    const count = uploadGeometry(buffer, new Float32Array(verts));
    chunks.set(key, { buffer, count });
  }

  /** Re-mesh every chunk the world touched, and build the island's clouds once. */
  function sync(world, seed) {
    if (!clouds) {
      const data = buildClouds(createRandom((seed ^ 0x2f9) >>> 0));
      clouds = { buffer: gl.createBuffer(), count: uploadGeometry(gl.createBuffer(), data) };
      clouds.count = uploadGeometry(clouds.buffer, data);
    }
    for (const key of world.dirty) rebuild(world, key);
    world.dirty.clear();
  }

  function reset(world, seed) {
    for (const { buffer } of chunks.values()) gl.deleteBuffer(buffer);
    chunks.clear();
    if (clouds) gl.deleteBuffer(clouds.buffer);
    clouds = null;
    for (let cx = 0; cx < Math.ceil(WORLD.w / CHUNK); cx += 1) {
      for (let cy = 0; cy < Math.ceil(WORLD.h / CHUNK); cy += 1) {
        for (let cz = 0; cz < Math.ceil(WORLD.d / CHUNK); cz += 1) rebuild(world, `${cx},${cy},${cz}`);
      }
    }
    sync(world, seed);
  }

  function bindWorld(eye) {
    gl.useProgram(worldProgram);
    gl.enableVertexAttribArray(worldLoc.aPos);
    gl.enableVertexAttribArray(worldLoc.aColor);
    gl.uniform3f(worldLoc.uEye, eye.x, eye.y, eye.z);
    gl.uniform3f(worldLoc.uFog, FOG.color[0], FOG.color[1], FOG.color[2]);
    gl.uniform1f(worldLoc.uNear, FOG.near);
    gl.uniform1f(worldLoc.uFar, FOG.far);
    gl.uniformMatrix4fv(worldLoc.uProj, false, proj);
    gl.uniformMatrix4fv(worldLoc.uView, false, view);
  }

  function drawGeometry(buffer, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(worldLoc.aPos, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(worldLoc.aColor, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  /** Paint one frame: sky, island, clouds, sprouts, and the aimed block's outline. */
  function draw(scene) {
    const { camera, sprouts, target, aspect, time } = scene;
    const eye = { x: camera.x, y: camera.y, z: camera.z };
    perspective(proj, (camera.fov * Math.PI) / 180, aspect, 0.1, 320);
    viewMatrix(view, eye, camera.yaw, camera.pitch);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(FOG.color[0], FOG.color[1], FOG.color[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky: the sun sits a little right of where the camera looks.
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skyProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyLoc.aPos);
    gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 8, 0);
    const turn = Math.sin(camera.yaw) * 0.22;
    gl.uniform2f(skyLoc.uSunPos, 0.68 + turn, 0.78);
    gl.uniform3f(skyLoc.uHorizon, ...HORIZON);
    gl.uniform3f(skyLoc.uZenith, ...ZENITH);
    gl.uniform3f(skyLoc.uSun, ...SUN);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    bindWorld(eye);
    for (const { buffer, count } of chunks.values()) drawGeometry(buffer, count);
    if (clouds) drawGeometry(clouds.buffer, clouds.count);

    // Sprouts: rebuilt every frame, there are only ever a handful.
    if (sprouts.length > 0) {
      const data = [];
      for (const sprout of sprouts) {
        const seed = SEEDS[sprout.seed];
        const pulse = sprout.stage >= 2 ? 1 : 0.82 + Math.sin(time * 6 + sprout.x + sprout.z) * 0.18;
        const rgb = seed.tint;
        buildSproutFace(
          data,
          sprout.x,
          sprout.y,
          sprout.z,
          sprout.size,
          hexR(rgb) * pulse,
          hexG(rgb) * pulse,
          hexB(rgb) * pulse,
          sprout.lift,
        );
      }
      sproutCount = uploadGeometry(sproutBuffer, new Float32Array(data));
      drawGeometry(sproutBuffer, sproutCount);
    }

    if (target) {
      // A slightly oversized outline of the aimed cell, green where a seed would take.
      const m = 0.012;
      const box = new Float32Array(boxEdges);
      for (let i = 0; i < box.length; i += 3) {
        box[i] = target.x + (box[i] - 0.5) * (1 + m) + 0.5;
        box[i + 1] = target.y + (box[i + 1] - 0.5) * (1 + m) + 0.5;
        box[i + 2] = target.z + (box[i + 2] - 0.5) * (1 + m) + 0.5;
      }
      gl.useProgram(lineProgram);
      gl.enableVertexAttribArray(lineLoc.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, box, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(lineLoc.aPos, 3, gl.FLOAT, false, 12, 0);
      gl.uniformMatrix4fv(lineLoc.uProj, false, proj);
      gl.uniformMatrix4fv(lineLoc.uView, false, view);
      gl.uniform4f(lineLoc.uColor, 0.98, 1.0, 0.72, 0.95);
      gl.drawArrays(gl.LINES, 0, boxEdges.length / 3);
    }
  }

  return { gl, draw, sync, reset };
}

function hexR(hex) {
  return Number.parseInt(hex.slice(1, 3), 16) / 255;
}
function hexG(hex) {
  return Number.parseInt(hex.slice(3, 5), 16) / 255;
}
function hexB(hex) {
  return Number.parseInt(hex.slice(5, 7), 16) / 255;
}
