"use client";

import { useEffect, useRef, useState } from "react";

type OrbState = "idle" | "listening" | "thinking" | "speaking";

// Voice-reactive WebGL rendering adapted from UICapsule's MIT-licensed Voice Dictator.
const vertexSource = `
  attribute vec2 aPosition;
  void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

const fragmentSource = `
  precision mediump float;
  uniform float uTime;
  uniform float uAmplitude;
  uniform vec2 uResolution;
  uniform vec3 uInk;

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution * 2.0 - 1.0;
    uv.x *= uResolution.x / uResolution.y;
    float angle = atan(uv.y, uv.x);
    float time = uTime * 0.55;
    float swell = sin(angle * 3.0 + time) * 0.009 + sin(angle * 5.0 - time * 0.7) * 0.005;
    float radius = 0.72 + uAmplitude * 0.055 + swell * (1.0 + uAmplitude);
    vec2 surface = uv / radius;
    float distanceToCenter = length(surface);
    float depth = sqrt(max(0.0, 1.0 - dot(surface, surface)));
    vec3 normal = vec3(surface, depth);
    vec3 light = normalize(vec3(-0.53 + sin(time) * 0.12, 0.58, 0.72));
    float highlight = pow(max(0.0, dot(normal, light)), 4.0);
    float rim = smoothstep(0.68, 1.02, distanceToCenter);
    float drift = sin(surface.x * 3.4 + surface.y * 2.5 + depth * 3.2 + time * 1.1) * 0.045;
    float darkInk = 1.0 - step(0.15, max(uInk.r, max(uInk.g, uInk.b)));
    float surfaceOpacity = mix(
      0.37 + highlight * 0.47 + rim * 0.26 + drift,
      0.91 - highlight * 0.67 - rim * 0.15 + drift,
      darkInk
    );
    float shape = 1.0 - smoothstep(0.985, 1.012, distanceToCenter);
    float halo = exp(-14.0 * max(0.0, distanceToCenter - 0.98)) * (0.14 + uAmplitude * 0.08);
    float opacity = clamp(mix(halo, surfaceOpacity, shape), 0.0, 1.0);
    vec3 shade = uInk * (0.75 + highlight * 0.38 + rim * 0.15);
    gl_FragColor = vec4(shade * opacity, opacity);
  }
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function createRenderer(gl: WebGLRenderingContext) {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (vertex && fragment && program) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  const buffer = gl.createBuffer();
  if (!program || !buffer || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const time = gl.getUniformLocation(program, "uTime");
  const amplitude = gl.getUniformLocation(program, "uAmplitude");
  const resolution = gl.getUniformLocation(program, "uResolution");
  const ink = gl.getUniformLocation(program, "uInk");

  return {
    draw(seconds: number, level: number, color: number[]) {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.viewport(0, 0, width, height);
      gl.uniform1f(time, seconds);
      gl.uniform1f(amplitude, level);
      gl.uniform2f(resolution, width, height);
      gl.uniform3f(ink, color[0] / 255, color[1] / 255, color[2] / 255);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

export function VoiceDictatorOrb({ state, audioLevel }: { state: OrbState; audioLevel: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const input = useRef({ state, audioLevel });
  const redraw = useRef<(() => void) | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    input.current = { state, audioLevel };
    redraw.current?.();
  }, [state, audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: ReturnType<typeof createRenderer> = null;
    let frame = 0;
    let amplitude = 0.08;
    let color = [160, 154, 247];

    const draw = (now: number) => {
      const seconds = motion.matches ? 0 : now / 1000;
      const { state, audioLevel: level } = input.current;
      const target = state === "listening" ? 0.16 + Math.min(1, level) * 0.84
        : state === "speaking" ? 0.55 + Math.sin(seconds * 4) * 0.15
        : state === "thinking" ? 0.28 + Math.sin(seconds * 2) * 0.07
        : 0.08;
      amplitude = motion.matches ? target : amplitude + (target - amplitude) * 0.1;
      renderer?.draw(seconds, amplitude, color);
      if (renderer && !motion.matches) frame = requestAnimationFrame(draw);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const channels = getComputedStyle(canvas).color.match(/[\d.]+/g)?.map(Number);
      if (channels && channels.length >= 3) color = channels;
      cancelAnimationFrame(frame);
      draw(performance.now());
    };

    const start = () => {
      const context = canvas.getContext("webgl", { antialias: false });
      renderer = context && createRenderer(context);
      setReady(Boolean(renderer));
      resize();
    };

    const contextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      renderer = null;
      setReady(false);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const theme = new MutationObserver(resize);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    redraw.current = () => { if (motion.matches) resize(); };
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", start);
    motion.addEventListener("change", resize);
    start();

    return () => {
      redraw.current = undefined;
      cancelAnimationFrame(frame);
      renderer?.dispose();
      observer.disconnect();
      theme.disconnect();
      motion.removeEventListener("change", resize);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", start);
    };
  }, []);

  return (
    <div aria-hidden="true" data-voice-orb={state} data-orb-renderer={ready ? "webgl" : "fallback"}
      className="relative grid aspect-square w-[min(58vw,29dvh)] shrink-0 place-items-center text-black dark:text-primary md:w-[min(18rem,38dvh)]">
      {!ready && (
        <div className="h-[74%] w-[74%] rounded-full bg-[radial-gradient(circle_at_35%_30%,currentColor,transparent_104%)] opacity-80" />
      )}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
