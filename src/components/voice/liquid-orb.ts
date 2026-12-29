/* Voice Orb renderer from https://beui.dev/r/voice-orb.json
MIT License

Copyright (c) 2026 Saurabh Chauhan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
export type OrbFrame = {
  activity: number;
  flow: number;
  swell: number;
  speed: number;
  animated: boolean;
};

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

// A breathing silhouette surrounds an advected liquid field. Voice energy
// opens the folds and ripples the rim; screen-space grain stays stationary.
const FRAGMENT = `
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_activity;
uniform vec2 u_motion;
uniform sampler2D u_smoke;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                 mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                 mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  return noise(p) * 0.57 + noise(p * 2.03 + 7.2) * 0.28 + noise(p * 4.07 + 3.1) * 0.15;
}
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution) / min(u_resolution.x, u_resolution.y);
  // Deform the surface before sampling, avoiding a second CSS rescale.
  p.y -= 0.008 * u_activity;
  p /= vec2(1.0 + 0.021 * u_activity, 1.0 - 0.009 * u_activity);
  float swell = u_motion.x;
  float drive = u_motion.y;
  float t = u_time;
  float angle = atan(p.y, p.x);
  float breath = 0.003 * (1.0 - cos(t)) + 0.018 * swell;
  float ripple = sin(angle * 3.0 + t * 2.1) * 0.55
               + sin(angle * 5.0 - t * 1.7) * 0.30
               + sin(angle * 2.0 + t) * 0.15;
  p /= 0.895 + breath + u_activity * 0.016
       + ripple * (0.004 + u_activity * 0.013);
  float r2 = dot(p, p);
  float aa = 5.0 / min(u_resolution.x, u_resolution.y);
  float alpha = 1.0 - smoothstep(1.0 - aa, 1.0, r2);
  if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 normal = vec3(p, sqrt(max(0.0, 1.0 - r2)));
  // Carry the folds around the sphere without rotating the blue/brown artwork.
  float turn = (0.08 + drive * 0.17) * sin(t * 1.4 + normal.z * 3.0)
             + 0.09 * sin(t * 0.81 - p.y * 3.0);
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec3 flow = vec3(spin * normal.xy * (1.65 - swell * 0.18), normal.z * 1.4);
  flow.z += t * 0.19;
  flow.xy += vec2(sin(normal.y * 2.6), cos(normal.x * 2.3))
             * 0.25;
  vec3 warp = vec3(noise(flow), noise(flow + vec3(4.7, 0.0, 0.0)),
                   noise(flow + vec3(0.0, 9.2, 0.0))) - 0.5;
  float pigment = fbm(flow + warp * 1.4);
  float fold = normal.x * 0.50 + normal.y * 0.32
             + sin(normal.y * 2.6) * 0.30 + (pigment - 0.5) * 0.65;
  // Keep the warm edge on the right as the smoke flows over the sphere.
  vec2 uv = 0.5 + vec2(p.x, -p.y) * 0.5;
  uv.x += 0.095 * (1.0 - p.x * p.x);
  uv += (warp.xy * 0.34 + vec2(pigment - 0.5, fold * 0.18))
      * normal.z * 0.44;
  // Anchor the warm edge while the interior responds to speech.
  float anchor = 1.0 - smoothstep(0.58, 0.88, uv.x);
  vec2 wave = vec2(anchor * sin(4.0 * p.y + warp.x + t * 1.7),
                   cos(3.0 * p.x + warp.y - t * 1.3));
  uv += normal.z * (wave * (0.01 + 0.035 * drive) - p * swell * 0.09);
  vec3 smoke = texture2D(u_smoke, uv).rgb;
  float light = 0.5 + 0.5 * cos(6.0 * fold);
  float rim = pow(1.0 - normal.z, 2.4);
  vec3 color = smoke * (1.32 + light * 0.75 + 0.22 * u_activity);
  color += smoke * rim * 1.2;
  float grain = hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5;
  color += grain * 0.006;
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), alpha);
}
`;

export function createOrbRenderer(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  read: () => OrbFrame,
  onError: (error: Error) => void,
) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "low-power",
  });
  if (!gl) throw new Error("WebGL is unavailable in this browser.");
  // Software WebGL competes with the audio worker for CPU time. Keep the
  // native pixel density here, supersample only on hardware acceleration.
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const software = !!debug && /swiftshader|llvmpipe|software renderer/i.test(
    gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
  );
  let disposed = false;
  let frame = 0;
  let elapsed = 0;
  let previous = 0;
  let visible = true;
  let lost = false;
  let failed = false;
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let shaders: WebGLShader[] = [];
  let uniforms: Record<string, WebGLUniformLocation | null> = {};
  let texture: WebGLTexture | null = null;
  let size = { width: canvas.clientWidth, height: canvas.clientHeight };

  const destroy = () => {
    if (texture) gl.deleteTexture(texture);
    texture = null;
    if (buffer) gl.deleteBuffer(buffer);
    if (program) gl.deleteProgram(program);
    for (const shader of shaders) gl.deleteShader(shader);
    buffer = null;
    program = null;
    shaders = [];
  };
  const initialize = () => {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Could not allocate an orb shader.");
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(
          gl.getShaderInfoLog(shader) || "Could not compile the orb shader.",
        );
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    program = gl.createProgram();
    if (!program) throw new Error("Could not allocate the orb program.");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        gl.getProgramInfoLog(program) || "Could not link the orb program.",
      );
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is a GPU API, not a React hook.
    gl.useProgram(program);
    buffer = gl.createBuffer();
    if (!buffer) throw new Error("Could not allocate the orb buffer.");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const attribute = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(
      [
        "u_resolution",
        "u_time",
        "u_activity",
        "u_motion",
        "u_smoke",
      ].map((name) => [
        name,
        gl.getUniformLocation(program as WebGLProgram, name),
      ]),
    );
    texture = gl.createTexture();
    if (!texture) throw new Error("Could not create the smoke texture.");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(uniforms.u_smoke ?? null, 0);
  };

  const pause = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  };
  const draw = (now: number) => {
    frame = 0;
    if (disposed || lost || !visible || document.hidden) {
      previous = 0;
      return;
    }
    if (software && previous && now - previous < 1000 / 30 - 1) {
      frame = requestAnimationFrame(draw);
      return;
    }
    try {
      const state = read();
      if (state.animated && previous)
        elapsed +=
          Math.min(0.05, (now - previous) / 1000) *
          state.speed;
      previous = state.animated ? now : 0;
      // Supersample standard displays and retain native detail on high-DPI phones.
      const dpr = Math.min(4, Math.max(software ? 1 : 2, window.devicePixelRatio || 1));
      const width = Math.max(1, Math.round(size.width * dpr));
      const height = Math.max(1, Math.round(size.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.u_resolution ?? null, width, height);
      gl.uniform1f(uniforms.u_time ?? null, elapsed);
      gl.uniform1f(uniforms.u_activity ?? null, state.activity);
      gl.uniform2f(uniforms.u_motion ?? null, state.swell, state.flow);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (state.animated) frame = requestAnimationFrame(draw);
    } catch (error) {
      failed = true;
      pause();
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  };
  const requestDraw = () => {
    if (!disposed && !lost && !failed && visible && !document.hidden && !frame)
      frame = requestAnimationFrame(draw);
  };
  const visibility = () => {
    if (document.hidden) pause();
    else requestDraw();
  };
  const contextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    pause();
  };
  const contextRestored = () => {
    try {
      destroy();
      initialize();
      lost = false;
      requestDraw();
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  };
  try {
    initialize();
  } catch (error) {
    destroy();
    throw error;
  }
  const resize = new ResizeObserver(([entry]) => {
    if (entry)
      size = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      };
    requestDraw();
  });
  resize.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) requestDraw();
    else pause();
  });
  intersection.observe(canvas);
  canvas.addEventListener("webglcontextlost", contextLost);
  canvas.addEventListener("webglcontextrestored", contextRestored);
  document.addEventListener("visibilitychange", visibility);
  requestDraw();
  return {
    requestDraw,
    dispose: () => {
      disposed = true;
      pause();
      resize.disconnect();
      intersection.disconnect();
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      document.removeEventListener("visibilitychange", visibility);
      destroy();
    },
  };
}
