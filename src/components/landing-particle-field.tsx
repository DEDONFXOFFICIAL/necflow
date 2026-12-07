'use client';

import { useEffect, useRef } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { dampedFollow } from '../lib/motion';

const WIDTH = 540;
const HEIGHT = 340;
const SOURCE = { x: 140, y: 170, radius: 72 };
const DESTINATIONS = [
  { symbol: 'BONK', x: 376, y: 44, radius: 17 },
  { symbol: 'JUP', x: 427, y: 104, radius: 16 },
  { symbol: 'JTO', x: 459, y: 170, radius: 17 },
  { symbol: 'WIF', x: 425, y: 236, radius: 16 },
  { symbol: 'POPCAT', x: 376, y: 296, radius: 17 },
] as const;
const DECAY_SECONDS = 17;
const GRAVEYARD_SPEED = 2.8;
const MAX_IMPULSES = 6;
const SETTLE_SECONDS = 2;

const vertex = `#version 300 es
precision highp float;
precision highp int;

uniform vec3 uSource;
uniform vec3 uDestinations[5];
uniform vec2 uView;
uniform vec3 uText;
uniform vec3 uAccent;
uniform float uScale;
uniform float uDensity;
uniform float uDecay;
uniform int uImpulseCount;
uniform vec4 uImpulses[6];
uniform float uStrength[6];
out vec4 vInk;

const float TAU = 6.2831853;

float random(uint id) {
  id ^= id >> 16u;
  id *= 0x7feb352du;
  id ^= id >> 15u;
  id *= 0x846ca68bu;
  id ^= id >> 16u;
  return float(id >> 8u) * (1.0 / 16777216.0);
}

vec2 direction(float angle) {
  return vec2(cos(angle), sin(angle));
}

vec2 bezier(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
  float s = 1.0 - t;
  return s * s * s * p0 + 3.0 * s * s * t * p1
    + 3.0 * s * t * t * p2 + t * t * t * p3;
}

void main() {
  uint id = uint(gl_VertexID) * 11u;
  float seed = random(id + 1u);
  float size = random(id + 2u);
  float dust = (random(id + 3u) + random(id + 4u)) - 1.0;
  float sourceAngle = TAU * random(id + 5u);
  float sourceRadius = uSource.z + dust * (size < 0.2 ? 26.0 : 10.0);
  float release = mix(0.035, 0.74, random(id + 6u));
  float age = uDecay - release;
  vec2 point = uSource.xy + direction(sourceAngle) * sourceRadius;
  float stream = 0.0;
  float progress = 0.0;

  if (seed > 0.11 && age > 0.0) {
    int index = int(random(id + 7u) * 5.0);
    vec3 target = uDestinations[index];
    float travel = clamp(age / mix(0.14, 0.255, random(id + 9u)), 0.0, 1.0);
    float gate = (float(index) - 2.0) * 0.24 + dust * 0.14;
    float gateRadius = uSource.z + dust * 7.0;
    if (travel < 0.28) {
      float gather = smoothstep(0.0, 0.28, travel);
      float arc = mod(gate - sourceAngle + TAU * 1.5, TAU) - TAU * 0.5;
      point = uSource.xy + direction(sourceAngle + arc * gather) * mix(sourceRadius, gateRadius, gather);
    } else {
      vec2 p0 = uSource.xy + direction(gate) * gateRadius;
      vec2 p1 = p0 + vec2(72.0, dust * 15.0);
      vec2 p2 = target.xy - vec2(100.0, (target.y - p0.y) * 0.12);
      vec2 p3 = target.xy + direction(TAU * random(id + 8u)) * (target.z + dust * 6.0);
      progress = smoothstep(0.28, 1.0, travel);
      point = bezier(p0, p1, p2, p3, progress);
      stream = smoothstep(0.0, 0.2, progress) * (1.0 - smoothstep(0.83, 1.0, progress));
    }
  }

  // Each pulse integrates a local tangential push that decays back to zero.
  for (int i = 0; i < 6; i++) {
    if (i >= uImpulseCount) break;
    vec4 impulse = uImpulses[i];
    vec2 delta = point - impulse.xy;
    float distanceSquared = dot(delta, delta);
    float influence = max(0.0, 1.0 - distanceSquared / 3025.0);
    vec2 swirl = vec2(-delta.y, delta.x) * 0.75;
    point += (swirl + impulse.zw * 0.32) * influence * influence * uStrength[i];
  }

  vec2 clip = point * 2.0 / uView - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = max(1.0, uScale * mix(0.85, 2.15, size * size));
  float warmth = mix(0.07, 0.69, stream) + (1.0 - progress) * 0.19;
  float alpha = mix(0.075, 0.34, size * size) * uDensity;
  vInk = vec4(mix(uText, uAccent, warmth), alpha);
}`;

const fragment = `#version 300 es
precision highp float;
in vec4 vInk;
out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float opacity = 1.0 - smoothstep(0.11, 1.0, dot(p, p));
  fragColor = vec4(vInk.rgb, vInk.a * opacity);
}`;

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program unavailable');
  const shaders: WebGLShader[] = [];
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('WebGL shader unavailable');
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'Particle shader failed');
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'Particle program failed');
    }
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

function readHex(style: CSSStyleDeclaration, name: string, fallback: number) {
  const hex = /^#([a-f\d]{6})$/i.exec(style.getPropertyValue(name).trim());
  const color = hex ? Number.parseInt(hex[1], 16) : fallback;
  return [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255] as const;
}

type Cursor = { x: number; y: number };
type Impulse = Cursor & { dx: number; dy: number; age: number };

function mountParticles(canvas: HTMLCanvasElement, onStatus: LandingParticleFieldProps['onStatus']) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!context) throw new Error('WebGL2 unavailable');
  const gl = context;

  const program = createProgram(gl);
  const uniform = (name: string) => gl.getUniformLocation(program, 'u' + name);
  const locations = {
    text: uniform('Text'), accent: uniform('Accent'), scale: uniform('Scale'),
    density: uniform('Density'), decay: uniform('Decay'), impulses: uniform('Impulses[0]'),
    strength: uniform('Strength[0]'), impulseCount: uniform('ImpulseCount'),
  };
  const mobile = getMediaQuery('(pointer: coarse), (max-width: 767px)');
  const graveyard = document.querySelector<HTMLElement>('[data-particle-decay]');
  const impulses: Impulse[] = [];
  const positions = new Float32Array(MAX_IMPULSES * 4);
  const strengths = new Float32Array(MAX_IMPULSES);
  let hovering = getMediaQuery('(any-hover: hover)')?.matches === true
    && Boolean(graveyard?.matches(':hover'));
  let focused = Boolean(graveyard?.matches(':focus-visible'));
  let speed = 1;
  let decay = 0;
  let frame = 0;
  let last: number | undefined;
  let active = false;
  let stopped = false;
  let ready = false;
  let sizeDirty = true;
  let colorDirty = true;
  let count = 65_000;
  let cursor: Cursor | undefined;
  let pending: Cursor | undefined;
  let sinceImpulse = 1;

  gl.useProgram(program);
  gl.uniform2f(uniform('View'), WIDTH, HEIGHT);
  gl.uniform3f(uniform('Source'), SOURCE.x, SOURCE.y, SOURCE.radius);
  gl.uniform3fv(uniform('Destinations[0]'), new Float32Array(
    DESTINATIONS.flatMap(({ x, y, radius }) => [x, y, radius]),
  ));
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = undefined;
  }

  function schedule() {
    if (active && !stopped && !document.hidden && frame === 0) {
      frame = requestAnimationFrame(draw);
    }
  }

  function draw(now: number) {
    frame = 0;
    if (!active || stopped || document.hidden || gl.isContextLost()) return;
    const dt = last === undefined ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    speed = dampedFollow(speed, hovering || focused ? GRAVEYARD_SPEED : 1, dt, 10);
    decay = Math.min(1, decay + dt * speed / DECAY_SECONDS);
    sinceImpulse += dt;

    if (sizeDirty) {
      sizeDirty = false;
      const isMobile = mobile?.matches ?? window.innerWidth < 768;
      const ratio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      count = isMobile ? 16_000 : 65_000;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(locations.scale, canvas.width / WIDTH);
      gl.uniform1f(locations.density, isMobile ? 0.94 : 0.64);
    }
    if (colorDirty) {
      colorDirty = false;
      const style = getComputedStyle(canvas);
      gl.uniform3f(locations.text, ...readHex(style, '--ink-text', 0xf2f1e9));
      gl.uniform3f(locations.accent, ...readHex(style, '--yellow-text', 0xffdb46));
    }

    for (let i = impulses.length - 1; i >= 0; i--) {
      impulses[i].age += dt;
      if (impulses[i].age >= SETTLE_SECONDS) impulses.splice(i, 1);
    }
    if (pending && sinceImpulse >= 0.05) {
      const dx = cursor ? Math.max(-48, Math.min(48, pending.x - cursor.x)) : 0;
      const dy = cursor ? Math.max(-48, Math.min(48, pending.y - cursor.y)) : 0;
      impulses.unshift({ ...pending, dx, dy, age: 0 });
      if (impulses.length > MAX_IMPULSES) impulses.pop();
      cursor = pending;
      pending = undefined;
      sinceImpulse = 0;
    }
    impulses.forEach(({ x, y, dx, dy, age }, i) => {
      const offset = i * 4;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = dx;
      positions[offset + 3] = dy;
      strengths[i] = 8.1 * age * Math.exp(-3.7 * age) * (1 - age / SETTLE_SECONDS);
    });
    gl.uniform1f(locations.decay, decay);
    gl.uniform1i(locations.impulseCount, impulses.length);
    if (impulses.length) {
      gl.uniform4fv(locations.impulses, positions);
      gl.uniform1fv(locations.strength, strengths);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);

    if (!ready) {
      if (gl.getError() !== gl.NO_ERROR) {
        onStatus('failed');
        return;
      }
      ready = true;
      onStatus('ready');
    }
    if (decay < 1 || impulses.length || pending) schedule();
    else last = undefined;
  }

  function cursorMove(event: PointerEvent) {
    if (event.pointerType === 'touch' || !active) return;
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    pending = {
      x: event.offsetX * WIDTH / clientWidth,
      y: event.offsetY * HEIGHT / clientHeight,
    };
    schedule();
  }
  function cursorLeave() {
    cursor = undefined;
  }
  function changeDecay(event: PointerEvent | FocusEvent) {
    if ('pointerType' in event) {
      if (event.pointerType === 'touch') return;
      hovering = event.type === 'pointerenter';
    } else {
      focused = event.type === 'focus';
    }
    schedule();
  }
  function resize() {
    sizeDirty = true;
    schedule();
  }
  function themeChanged() {
    colorDirty = true;
    schedule();
  }
  function visibility() {
    if (document.hidden) pause();
    else schedule();
  }
  function contextLost(event: Event) {
    event.preventDefault();
    active = false;
    pause();
    onStatus('failed');
  }

  const theme = new MutationObserver(themeChanged);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : undefined;
  observer?.observe(canvas);
  canvas.addEventListener('pointermove', cursorMove, { passive: true });
  canvas.addEventListener('pointerleave', cursorLeave);
  canvas.addEventListener('webglcontextlost', contextLost);
  graveyard?.addEventListener('pointerenter', changeDecay);
  graveyard?.addEventListener('pointerleave', changeDecay);
  graveyard?.addEventListener('focus', changeDecay);
  graveyard?.addEventListener('blur', changeDecay);
  window.addEventListener('resize', resize);
  mobile?.addEventListener?.('change', resize);
  document.addEventListener('visibilitychange', visibility);

  return {
    setActive(next: boolean) {
      active = next;
      if (active) schedule();
      else pause();
    },
    stop() {
      stopped = true;
      pause();
      theme.disconnect();
      observer?.disconnect();
      canvas.removeEventListener('pointermove', cursorMove);
      canvas.removeEventListener('pointerleave', cursorLeave);
      canvas.removeEventListener('webglcontextlost', contextLost);
      graveyard?.removeEventListener('pointerenter', changeDecay);
      graveyard?.removeEventListener('pointerleave', changeDecay);
      graveyard?.removeEventListener('focus', changeDecay);
      graveyard?.removeEventListener('blur', changeDecay);
      window.removeEventListener('resize', resize);
      mobile?.removeEventListener?.('change', resize);
      document.removeEventListener('visibilitychange', visibility);
      gl.deleteProgram(program);
    },
  };
}

export type LandingParticleFieldProps = {
  active: boolean;
  visible: boolean;
  onStatus: (status: 'ready' | 'failed') => void;
};

export function LandingParticleField({ active, visible, onStatus }: LandingParticleFieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<ReturnType<typeof mountParticles> | undefined>(undefined);

  useEffect(() => {
    if (!canvas.current) return;
    try {
      field.current = mountParticles(canvas.current, onStatus);
      return () => {
        field.current?.stop();
        field.current = undefined;
      };
    } catch {
      onStatus('failed');
    }
  }, [onStatus]);

  useEffect(() => field.current?.setActive(active), [active, onStatus]);

  return (
    <div className="ledger-particles" data-ready={visible} aria-hidden={!visible || undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="ledger-particles-labels" aria-hidden="true">
        <span className="ledger-particles-source" style={{
          left: SOURCE.x / WIDTH * 100 + '%',
          top: (SOURCE.y + SOURCE.radius + 18) / HEIGHT * 100 + '%',
        }}>Token</span>
        {DESTINATIONS.map(({ symbol, x, y, radius }) => (
          <span className="ledger-particles-target" key={symbol} style={{
            left: x / WIDTH * 100 + '%',
            top: y / HEIGHT * 100 + '%',
            width: radius * 2 / WIDTH * 100 + '%',
          }}>
            <span>{symbol}</span>
          </span>
        ))}
      </div>
      <p className="sr-only">
        Particles leave a token ring for BONK, JUP, JTO, WIF, and POPCAT.
      </p>
    </div>
  );
}
