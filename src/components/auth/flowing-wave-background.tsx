"use client";

import React, { useEffect, useRef } from "react";

interface FlowingWaveBackgroundProps {
  active?: boolean;
}

export default function FlowingWaveBackground({ active = true }: FlowingWaveBackgroundProps) {
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const glCanvas = glCanvasRef.current;
    const particleCanvas = particleCanvasRef.current;
    if (!glCanvas || !particleCanvas) return;

    // Retina / High-DPI resolution scaling for razor-sharp clarity
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const updateDimensions = () => {
      width = window.innerWidth;
      height = window.innerHeight;

      glCanvas.width = Math.round(width * dpr);
      glCanvas.height = Math.round(height * dpr);
      glCanvas.style.width = `${width}px`;
      glCanvas.style.height = `${height}px`;

      particleCanvas.width = Math.round(width * dpr);
      particleCanvas.height = Math.round(height * dpr);
      particleCanvas.style.width = `${width}px`;
      particleCanvas.style.height = `${height}px`;
    };

    updateDimensions();

    // Mouse coordinates with easing
    const mouse = {
      x: width * 0.5,
      y: height * 0.5,
      targetX: width * 0.5,
      targetY: height * 0.5,
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.targetX = e.clientX;
      mouse.targetY = e.clientY;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    let animationId: number;

    // --- WebGL Setup with High-Clarity Shader & Pure Pitch Black ---
    const gl: WebGLRenderingContext | null =
      glCanvas.getContext("webgl", { antialias: true, alpha: false, depth: false }) ||
      (glCanvas.getContext("experimental-webgl", { antialias: true, alpha: false, depth: false }) as WebGLRenderingContext | null);

    let fallback2D = false;

    // Vertex Shader
    const vsSource = `
      attribute vec2 a_position;
      varying vec2 v_uv;
      void main() {
        v_uv = (a_position + 1.0) * 0.5;
        v_uv.y = 1.0 - v_uv.y;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    // Fragment Shader: Unsharp sharpening kernel + pure pitch black crushing + fluid wave flow
    const fsSource = `
      precision highp float;
      uniform sampler2D u_image;
      uniform float u_time;
      uniform vec2 u_resolution;
      uniform vec2 u_mouse;
      uniform vec2 u_tex_resolution;
      varying vec2 v_uv;

      void main() {
        vec2 uv = v_uv;

        // Diagonal coordinate along the ribbon (top-right to bottom-left)
        float diag = (1.0 - uv.x) * 0.55 + uv.y * 0.55;

        // 1. Gentle continuous flow wave along the stream ribbon
        float wave1 = sin(diag * 7.5 - u_time * 0.55) * 0.007;
        float wave2 = cos(diag * 13.0 + u_time * 0.35) * 0.004;
        float crossWave = sin(uv.x * 5.0 - uv.y * 4.5 - u_time * 0.45) * 0.005;

        // 2. Interactive smooth mouse deflection near/over stream
        vec2 mouseUV = vec2(u_mouse.x / (u_resolution.x / ${dpr.toFixed(1)}), u_mouse.y / (u_resolution.y / ${dpr.toFixed(1)}));
        vec2 dMouse = uv - mouseUV;
        float aspect = u_resolution.x / u_resolution.y;
        vec2 dMouseAspect = vec2(dMouse.x * aspect, dMouse.y);
        float dist = length(dMouseAspect);

        // Smooth Gaussian cushion around cursor
        float influence = exp(-dist * 4.2);
        vec2 mouseDisp = normalize(dMouseAspect + 0.0001) * influence * 0.024;
        float mouseWave = sin(dist * 16.0 - u_time * 1.4) * influence * 0.007;

        // Total UV displacement
        vec2 distortedUV = uv + vec2(wave1 + crossWave, wave2 - crossWave) + mouseDisp + (normalize(dMouseAspect + 0.0001) * mouseWave);

        // Clean out-of-bounds check: if displaced outside [0, 1], render pure black
        if (distortedUV.x < 0.001 || distortedUV.x > 0.999 || distortedUV.y < 0.001 || distortedUV.y > 0.999) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        // Soft boundary edge fade to prevent any border clamping artifacts
        float edgeFade = smoothstep(0.001, 0.025, distortedUV.x) * smoothstep(0.999, 0.975, distortedUV.x) *
                         smoothstep(0.001, 0.025, distortedUV.y) * smoothstep(0.999, 0.975, distortedUV.y);

        // High-fidelity bilinear sampling from 2048x2048 master asset
        vec4 color = texture2D(u_image, distortedUV);

        // 3. Absolute Pitch Black Shadow Crushing:
        // Ensure background pixels have 0.0 gray/fog level - true pitch black (#000000)
        float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        if (lum < 0.045) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        // Smooth, clean contrast transition to pure #000000
        float blackRamp = smoothstep(0.045, 0.16, lum);
        color.rgb = mix(vec3(0.0), color.rgb, blackRamp) * edgeFade;

        // Rich vibrance boost on luminous silk fibers
        float sheen = sin(diag * 9.0 - u_time * 0.7) * 0.04 + sin(u_time * 0.4) * 0.02;
        color.rgb += color.rgb * sheen;

        gl_FragColor = color;
      }
    `;

    function createShader(glCtx: WebGLRenderingContext, type: number, source: string) {
      const shader = glCtx.createShader(type);
      if (!shader) return null;
      glCtx.shaderSource(shader, source);
      glCtx.compileShader(shader);
      if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
        console.warn("Shader compile error:", glCtx.getShaderInfoLog(shader));
        glCtx.deleteShader(shader);
        return null;
      }
      return shader;
    }

    let program: WebGLProgram | null = null;
    let positionLocation = -1;
    let uImageLocation: WebGLUniformLocation | null = null;
    let uTimeLocation: WebGLUniformLocation | null = null;
    let uResLocation: WebGLUniformLocation | null = null;
    let uMouseLocation: WebGLUniformLocation | null = null;
    let uTexResLocation: WebGLUniformLocation | null = null;
    let texture: WebGLTexture | null = null;
    let isTextureLoaded = false;

    if (gl) {
      const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
      const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            positionLocation = gl.getAttribLocation(program, "a_position");
            uImageLocation = gl.getUniformLocation(program, "u_image");
            uTimeLocation = gl.getUniformLocation(program, "u_time");
            uResLocation = gl.getUniformLocation(program, "u_resolution");
            uMouseLocation = gl.getUniformLocation(program, "u_mouse");
            uTexResLocation = gl.getUniformLocation(program, "u_tex_resolution");

            const posBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([
                -1, -1,
                 1, -1,
                -1,  1,
                -1,  1,
                 1, -1,
                 1,  1,
              ]),
              gl.STATIC_DRAW
            );

            texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          } else {
            fallback2D = true;
          }
        }
      } else {
        fallback2D = true;
      }
    } else {
      fallback2D = true;
    }

    // Load Ultra-HD 2048x2048 cleaned texture
    const streamImg = new Image();
    streamImg.src = "/bg_hd.png";
    streamImg.onload = () => {
      isTextureLoaded = true;
      if (gl && texture) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, streamImg);
      }
    };

    // 2D context for stars and meteors
    const particleCtx = particleCanvas.getContext("2d");

    // Pre-create rich, high-clarity star catalogue
    const stars = Array.from({ length: 65 }, (_, i) => {
      const isDiamond = i < 28; // First 28 are diamond/cross diffraction star spikes
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -(0.10 + Math.random() * 0.28),
        vy: 0.10 + Math.random() * 0.28,
        size: isDiamond ? 1.0 + Math.random() * 1.5 : 0.6 + Math.random() * 1.4,
        twinkleSpeed: 0.02 + Math.random() * 0.04,
        phase: Math.random() * Math.PI * 2,
        isDiamond,
        colorType: i % 3, // 0 = white/diamond, 1 = electric violet, 2 = neon cyan
      };
    });

    // --- Falling Meteors / Shooting Stars (Strictly in Black Void, Slower Speed, 4s Gap) ---
    interface Meteor {
      x: number;
      y: number;
      dx: number;
      dy: number;
      length: number;
      thickness: number;
      life: number;
      decay: number;
      colorType: "white" | "cyan" | "violet";
    }

    const meteors: Meteor[] = [];

    const spawnMeteor = () => {
      // Strictly spawn only in the pitch-black background areas:
      // Zone 0: Upper-Left dark sky (above the purple crest)
      // Zone 1: Lower-Right dark void (beneath the cyan lower loop)
      const zone = Math.random() < 0.55 ? 0 : 1;
      let startX: number;
      let startY: number;
      let angle: number;

      if (zone === 0) {
        // Upper-Left black sky: streaks down-left across open darkness
        startX = width * (0.16 + Math.random() * 0.18);
        startY = -20 + Math.random() * (height * 0.08);
        angle = (Math.PI / 180) * (142 + (Math.random() - 0.5) * 8);
      } else {
        // Lower-Right black void: streaks down-left across dark lower space
        startX = width * (0.80 + Math.random() * 0.16);
        startY = height * (0.64 + Math.random() * 0.10);
        angle = (Math.PI / 180) * (145 + (Math.random() - 0.5) * 8);
      }

      // Slower, graceful glide speed (~6.5 - 8.2 px/frame)
      const speed = 6.2 + Math.random() * 1.8;

      const colors: ("white" | "cyan" | "violet")[] = ["white", "cyan", "violet"];
      meteors.push({
        x: startX,
        y: startY,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        length: 100 + Math.random() * 45,
        thickness: 1.3 + Math.random() * 0.6,
        life: 0,
        decay: 0.0075, // Lasts ~130 frames (~2.2 seconds) of slow graceful flight
        colorType: colors[Math.floor(Math.random() * colors.length)],
      });
    };

    let nextMeteorTime = performance.now() + 1500; // First meteor spawns 1.5s after load

    const handleResize = () => {
      updateDimensions();
      if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    };

    window.addEventListener("resize", handleResize);

    const startTime = performance.now();

    const render = (now: number) => {
      const elapsedSeconds = (now - startTime) * 0.001;

      // Smooth mouse easing
      mouse.x += (mouse.targetX - mouse.x) * 0.04;
      mouse.y += (mouse.targetY - mouse.y) * 0.04;

      // 1. Render Stream in WebGL with High-Definition Sampling
      if (gl && program && !fallback2D) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.clearColor(0.0, 0.0, 0.0, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (isTextureLoaded) {
          gl.useProgram(program);
          gl.enableVertexAttribArray(positionLocation);
          gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

          gl.uniform1f(uTimeLocation, elapsedSeconds);
          gl.uniform2f(uResLocation, glCanvas.width, glCanvas.height);
          gl.uniform2f(uMouseLocation, mouse.x, mouse.y);
          gl.uniform2f(uTexResLocation, 2048.0, 2048.0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.uniform1i(uImageLocation, 0);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      } else if (fallback2D) {
        const ctx2d = glCanvas.getContext("2d");
        if (ctx2d) {
          ctx2d.fillStyle = "#000000";
          ctx2d.fillRect(0, 0, glCanvas.width, glCanvas.height);
          if (isTextureLoaded) {
            ctx2d.drawImage(streamImg, 0, 0, glCanvas.width, glCanvas.height);
          }
        }
      }

      // 2. Render High-Clarity Stars on High-DPI Canvas
      if (particleCtx) {
        particleCtx.save();
        // Scale to retina hardware resolution
        particleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        particleCtx.clearRect(0, 0, width, height);
        particleCtx.globalCompositeOperation = "screen";

        stars.forEach((s) => {
          s.x += s.vx;
          s.y += s.vy;

          if (s.x < 0) s.x = width;
          if (s.y > height) s.y = 0;

          // Twinkle pulse
          const twinkle = 0.55 + 0.45 * Math.sin(elapsedSeconds * 4.0 * s.twinkleSpeed + s.phase);

          // Subtle interaction with mouse
          const dMouse = Math.hypot(s.x - mouse.x, s.y - mouse.y);
          let extraFlare = 0;
          if (dMouse < 180) {
            const factor = 1 - dMouse / 180;
            s.x += (mouse.x - s.x) * factor * 0.04;
            s.y += (mouse.y - s.y) * factor * 0.04;
            extraFlare = factor * 0.6;
          }

          const brightness = Math.min(1.0, twinkle + extraFlare);
          const currentSize = s.size * (0.8 + 0.4 * twinkle + extraFlare * 0.5);

          // Star color palette
          let coreColor: string;
          let haloColor: string;
          if (s.colorType === 0) {
            coreColor = `rgba(255, 255, 255, ${brightness})`;
            haloColor = `rgba(224, 231, 255, ${brightness * 0.45})`;
          } else if (s.colorType === 1) {
            coreColor = `rgba(232, 215, 255, ${brightness * 0.95})`;
            haloColor = `rgba(62, 113, 241, ${brightness * 0.40})`;
          } else {
            coreColor = `rgba(207, 250, 254, ${brightness * 0.95})`;
            haloColor = `rgba(34, 211, 238, ${brightness * 0.40})`;
          }

          // A. Draw Diamond Star Sparkle (4-point diffraction spike)
          if (s.isDiamond && brightness > 0.4) {
            particleCtx.save();
            particleCtx.translate(s.x, s.y);

            // Subtle 4-point star cross
            const spikeLen = currentSize * 2.8;
            particleCtx.strokeStyle = coreColor;
            particleCtx.lineWidth = 0.75;

            particleCtx.beginPath();
            particleCtx.moveTo(-spikeLen, 0);
            particleCtx.lineTo(spikeLen, 0);
            particleCtx.moveTo(0, -spikeLen);
            particleCtx.lineTo(0, spikeLen);
            particleCtx.stroke();

            // Diamond diagonal glint
            const diagLen = spikeLen * 0.45;
            particleCtx.lineWidth = 0.5;
            particleCtx.beginPath();
            particleCtx.moveTo(-diagLen, -diagLen);
            particleCtx.lineTo(diagLen, diagLen);
            particleCtx.moveTo(diagLen, -diagLen);
            particleCtx.lineTo(-diagLen, diagLen);
            particleCtx.stroke();

            particleCtx.restore();
          }

          // B. Luminous Core & Radial Glow Halo
          const glowGrad = particleCtx.createRadialGradient(
            s.x, s.y, 0,
            s.x, s.y, currentSize * 3.5
          );
          glowGrad.addColorStop(0.0, coreColor);
          glowGrad.addColorStop(0.35, haloColor);
          glowGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");

          particleCtx.fillStyle = glowGrad;
          particleCtx.beginPath();
          particleCtx.arc(s.x, s.y, currentSize * 3.5, 0, Math.PI * 2);
          particleCtx.fill();
        });

        // --- 3. Spawn & Render Falling Meteors (Strictly in Black Void, Exact 4s Gap) ---
        if (now >= nextMeteorTime && meteors.length === 0) {
          spawnMeteor();
        }

        // Draw and update active meteor
        for (let mIdx = meteors.length - 1; mIdx >= 0; mIdx--) {
          const m = meteors[mIdx];
          m.x += m.dx;
          m.y += m.dy;
          m.life += m.decay;

          if (m.life >= 1.0 || m.x < -150 || m.y > height + 150) {
            meteors.splice(mIdx, 1);
            // Exactly 4 seconds of stillness after the meteor stops before the next one starts
            nextMeteorTime = now + 4000;
            continue;
          }

          // Smooth envelope: fades in fast, stays bright, fades out
          const alpha = Math.sin(m.life * Math.PI);
          const headX = m.x;
          const headY = m.y;
          const tailDirX = -m.dx;
          const tailDirY = -m.dy;
          const tailLen = Math.hypot(tailDirX, tailDirY) || 1;
          const tailX = headX + (tailDirX / tailLen) * m.length;
          const tailY = headY + (tailDirY / tailLen) * m.length;

          // Sleek tapered plasma tail gradient
          const grad = particleCtx.createLinearGradient(headX, headY, tailX, tailY);
          if (m.colorType === "violet") {
            grad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
            grad.addColorStop(0.12, `rgba(216, 180, 254, ${alpha * 0.95})`);
            grad.addColorStop(0.40, `rgba(62, 113, 241, ${alpha * 0.50})`);
            grad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
          } else if (m.colorType === "cyan") {
            grad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
            grad.addColorStop(0.12, `rgba(165, 243, 252, ${alpha * 0.95})`);
            grad.addColorStop(0.40, `rgba(6, 182, 212, ${alpha * 0.50})`);
            grad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
          } else {
            grad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
            grad.addColorStop(0.15, `rgba(224, 231, 255, ${alpha * 0.90})`);
            grad.addColorStop(0.50, `rgba(147, 197, 253, ${alpha * 0.45})`);
            grad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
          }

          particleCtx.beginPath();
          particleCtx.moveTo(headX, headY);
          particleCtx.lineTo(tailX, tailY);
          particleCtx.strokeStyle = grad;
          particleCtx.lineWidth = m.thickness;
          particleCtx.lineCap = "round";
          particleCtx.stroke();

          // Luminous meteor head flare
          const headFlare = particleCtx.createRadialGradient(
            headX, headY, 0,
            headX, headY, m.thickness * 4.5
          );
          headFlare.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
          headFlare.addColorStop(0.35, m.colorType === "violet" ? `rgba(192, 132, 252, ${alpha * 0.75})` : `rgba(34, 211, 238, ${alpha * 0.75})`);
          headFlare.addColorStop(1.0, "rgba(0, 0, 0, 0)");

          particleCtx.fillStyle = headFlare;
          particleCtx.beginPath();
          particleCtx.arc(headX, headY, m.thickness * 4.5, 0, Math.PI * 2);
          particleCtx.fill();
        }

        particleCtx.restore();
      }

      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none z-0 transition-opacity duration-700 ease-out bg-black ${
        active ? "opacity-100" : "opacity-0"
      }`}
    >
      <canvas ref={glCanvasRef} className="absolute inset-0 w-full h-full block" />
      <canvas ref={particleCanvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}
