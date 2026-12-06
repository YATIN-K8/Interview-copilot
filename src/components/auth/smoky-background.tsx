"use client";

import { useEffect, useRef } from "react";

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = (a_position + 1.0) * 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform float u_time;
  uniform vec3 u_pointer;
  uniform vec2 u_resolution;
  varying vec2 v_uv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float cloud(vec2 p) {
    float sum = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      vec2 cell = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      sum += amplitude * mix(mix(hash(cell), hash(cell + vec2(1.,0.)), f.x),
                             mix(hash(cell + vec2(0.,1.)), hash(cell + vec2(1.)), f.x), f.y);
      p = mat2(1.60, 1.20, -1.20, 1.60) * p + 4.1;
      amplitude *= 0.5;
    }
    return sum;
  }
  void main() {
    vec2 uv = v_uv;
    vec2 p = uv * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0) * 2.2;
    vec2 delta = (uv - u_pointer.xy) * vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
    float influence = exp(-dot(delta, delta) * 38.0) * u_pointer.z;
    p += influence * (vec2(-delta.y, delta.x) * 0.48 + 0.026 * vec2(sin(u_time * 0.65), cos(u_time * 0.65)));
    float t = 0.025 * sin(u_time * 0.025);
    vec2 drift = vec2(cloud(p + vec2(t, 1.7)), cloud(p - vec2(2.3, t)));
    float smoke = cloud(p + 2.9 * drift + vec2(-t, t * 0.4));
    float light = 1.0 - smoothstep(-0.06, 0.66, uv.x + (smoke - 0.49) * 1.6);
    vec3 color = mix(vec3(0.021,0.022,0.031), vec3(0.10,0.16,0.34),
                     smoothstep(0.26,0.68,smoke));
    float warmth = smoothstep(0.32, 0.68, drift.y) * smoothstep(0.15, 0.78, uv.x);
    color = mix(color, vec3(0.17,0.116,0.095), warmth * 0.78);
    color = mix(color, vec3(0.047,0.081,0.176), light * 0.60);
    // Gentle dithering to avoid 8-bit gradient banding on pure black
    float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    color += (noise - 0.5) / 255.0;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function drawFallback2D(canvas: HTMLCanvasElement, timeSec: number, pointerX: number, pointerY: number, strength: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#040811";
  ctx.fillRect(0, 0, w, h);

  const offset = Math.sin(timeSec * 0.025) * h * 0.001;
  const clouds = [
    { x: 0.27, y: 0.56, color: "rgba(24, 42, 84, 0.8)" },
    { x: 0.58, y: 0.28, color: "rgba(19, 34, 66, 0.7)" },
    { x: 0.84, y: 0.60, color: "rgba(46, 31, 26, 0.7)" },
  ];
  for (const cloud of clouds) {
    const distance = Math.hypot((pointerX - cloud.x) * w / h, 1 - pointerY - cloud.y);
    const x = w * cloud.x + Math.exp(-8 * distance * distance) * strength * w * 0.025;
    const y = h * cloud.y + offset;
    const fog = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.48);
    fog.addColorStop(0, cloud.color);
    fog.addColorStop(1, "transparent");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, w, h);
  }
}

/**
 * Full-viewport pitch-black canvas with slowly drifting navy and brown smoke.
 */
export default function SmokyBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    };
    resize();

    const gl =
      canvas.getContext("webgl", { antialias: true, alpha: false, depth: false }) ||
      (canvas.getContext("experimental-webgl", { antialias: true, alpha: false, depth: false }) as WebGLRenderingContext | null);

    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let timeUniform: WebGLUniformLocation | null = null;
    let resUniform: WebGLUniformLocation | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
              gl.STATIC_DRAW,
            );
            const posAttr = gl.getAttribLocation(program, "a_position");
            gl.enableVertexAttribArray(posAttr);
            gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);
            timeUniform = gl.getUniformLocation(program, "u_time");
            resUniform = gl.getUniformLocation(program, "u_resolution");
          } else {
            gl.deleteProgram(program);
            program = null;
          }
        }
      }
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    }

    const pointerUniform = gl && program ? gl.getUniformLocation(program, "u_pointer") : null;
    let lastMotion = -Infinity;
    let pointerX = 0.5, pointerY = 0.5, strength = 0;
    let targetX = pointerX, targetY = pointerY, targetStrength = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || reducedMotion) return;
      targetX = event.clientX / window.innerWidth;
      targetY = 1 - event.clientY / window.innerHeight;
      if (strength < 0.01) { pointerX = targetX; pointerY = targetY; }
      lastMotion = performance.now();
      targetStrength = 1;
    };
    const leave = () => { targetStrength = 0; };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    let lastFrame = performance.now();
    let frameId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const elapsed = reducedMotion ? 0 : (now - start) / 1000;
      const dt = Math.max(0, now - lastFrame);
      if (now - lastMotion > 220) targetStrength = 0;
      const ease = 1 - Math.exp(-dt / 240);
      lastFrame = now;
      pointerX += (targetX - pointerX) * ease;
      pointerY += (targetY - pointerY) * ease;
      strength += (targetStrength - strength) * (1 - Math.exp(-dt / (targetStrength ? 140 : 1350)));
      if (gl && program) {

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.uniform3f(pointerUniform, pointerX, pointerY, strength);
        gl.uniform1f(timeUniform, elapsed);
        gl.uniform2f(resUniform, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else {
        drawFallback2D(canvas, elapsed, pointerX, pointerY, strength);
      }
      if (!reducedMotion) {
        frameId = window.requestAnimationFrame(render);
      }
    };

    const handleResize = () => {
      resize();
      if (reducedMotion) render(start);
    };

    window.addEventListener("resize", handleResize);
    frameId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      window.removeEventListener("resize", handleResize);
      if (frameId) window.cancelAnimationFrame(frameId);
      if (gl && buffer) gl.deleteBuffer(buffer);
      if (gl && program) gl.deleteProgram(program);
    };
  }, []);

  return (
    <div className="fixed inset-0 h-full w-full pointer-events-none" style={{ zIndex: 0 }} aria-hidden="true">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
