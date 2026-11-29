import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  FeGaussianBlur,
  Filter,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

const SHIELD_BEAD_COLORS = ['#D9C7A4', '#C4A36A', '#8E7044', '#B89458'];

type ShieldPt = { x: number; y: number };

const SHIELD_CX = 100;
const SHIELD_CY = 100;
const SHIELD_R = 82;
/** Thin tall oval, centered just inside the rim so the hole bulges in the middle. */
const GROOVE_A = 12;
const GROOVE_B = 26;
const GROOVE_INSET = 20;
/** A short ease where the oval meets the circle, so the corner is not a needle. */
const GROOVE_CURVE = 3.2;
const GROOVE_HANDLE = 1.6;

function grooveCenterY() {
  return SHIELD_CY - SHIELD_R + GROOVE_INSET;
}

function inTopGroove(x: number, y: number, pad = 0) {
  const dx = (x - SHIELD_CX) / (GROOVE_A + pad);
  const dy = (y - grooveCenterY()) / (GROOVE_B + pad);
  return dx * dx + dy * dy <= 1;
}

/** Top-right quadrant only: groove center, oval, a short corner curve, then the rim. */
function shieldQuadrant(radius: number, curve: number, handle: number): ShieldPt[] {
  const ep = (t: number) => ({
    x: SHIELD_CX + GROOVE_A * Math.cos(t),
    y: grooveCenterY() + GROOVE_B * Math.sin(t),
  });
  let prevF: number | null = null;
  let prevT = Math.PI / 2;
  let hitT = 0;
  for (let i = 0; i <= 6000; i++) {
    const t = Math.PI / 2 - (i / 6000) * Math.PI;
    const p = ep(t);
    const f = (p.x - SHIELD_CX) ** 2 + (p.y - SHIELD_CY) ** 2 - radius * radius;
    if (prevF !== null && prevF * f <= 0) {
      const u = Math.abs(prevF) / (Math.abs(prevF) + Math.abs(f) || 1);
      hitT = prevT + (t - prevT) * u;
      break;
    }
    prevF = f;
    prevT = t;
  }

  let tB = hitT;
  let walked = 0;
  const dt = 0.0004;
  while (tB < Math.PI / 2 - 0.02 && walked < curve) {
    const p0 = ep(tB);
    const p1 = ep(tB + dt);
    const step = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    if (walked + step > curve) break;
    walked += step;
    tB += dt;
  }

  const bend = ep(tB);
  let dirB = { x: GROOVE_A * Math.sin(tB), y: -GROOVE_B * Math.cos(tB) };
  const dirBLen = Math.hypot(dirB.x, dirB.y) || 1;
  dirB = { x: dirB.x / dirBLen, y: dirB.y / dirBLen };

  const hit = ep(hitT);
  const hitAng = Math.atan2(hit.y - SHIELD_CY, hit.x - SHIELD_CX);
  const angA = hitAng + walked / radius;
  const rim = {
    x: SHIELD_CX + radius * Math.cos(angA),
    y: SHIELD_CY + radius * Math.sin(angA),
  };
  const dirA = { x: -Math.sin(angA), y: Math.cos(angA) };
  const c0 = bend;
  const c1 = { x: bend.x + dirB.x * handle, y: bend.y + dirB.y * handle };
  const c2 = { x: rim.x - dirA.x * handle, y: rim.y - dirA.y * handle };
  const c3 = rim;

  const pts: ShieldPt[] = [];
  const push = (p: ShieldPt) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.12) pts.push(p);
  };
  for (let t = Math.PI / 2; t > tB; t -= 0.015) push(ep(t));
  push(bend);
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const u = 1 - t;
    push({
      x: u ** 3 * c0.x + 3 * u ** 2 * t * c1.x + 3 * u * t ** 2 * c2.x + t ** 3 * c3.x,
      y: u ** 3 * c0.y + 3 * u ** 2 * t * c1.y + 3 * u * t ** 2 * c2.y + t ** 3 * c3.y,
    });
  }
  const steps = Math.max(8, Math.round((Math.abs(angA) / (Math.PI / 2)) * 48));
  for (let i = 1; i <= steps; i++) {
    const ang = angA + (0 - angA) * (i / steps);
    push({
      x: SHIELD_CX + radius * Math.cos(ang),
      y: SHIELD_CY + radius * Math.sin(ang),
    });
  }
  return pts;
}

function mirrorQuadrant(quadrant: ShieldPt[]): ShieldPt[] {
  const reflectX = (p: ShieldPt) => ({ x: 2 * SHIELD_CX - p.x, y: p.y });
  const reflectY = (p: ShieldPt) => ({ x: p.x, y: 2 * SHIELD_CY - p.y });
  const dedup = (pts: ShieldPt[]) =>
    pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.04);
  const rightToBottom = dedup([...quadrant].reverse().map(reflectY));
  const bottomToLeft = dedup(rightToBottom.map(reflectX).reverse());
  const leftToTop = dedup([...quadrant].reverse().map(reflectX));
  return dedup([
    ...quadrant,
    ...rightToBottom.slice(1),
    ...bottomToLeft.slice(1),
    ...leftToTop.slice(1, -1),
  ]);
}

function shieldPath(radius: number, curve: number, handle: number) {
  return (
    mirrorQuadrant(shieldQuadrant(radius, curve, handle))
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join('') + 'Z'
  );
}

const SHIELD_OUTLINE = shieldPath(SHIELD_R, GROOVE_CURVE, GROOVE_HANDLE);
const SHIELD_BROWN = '#6E5430';

/** Two side arcs of a circle, stopped short of the top and bottom ovals. */
function shieldRing(radius: number, stroke: number) {
  const cy = grooveCenterY();
  let prev: { f: number; t: number } | null = null;
  let hitAng = -Math.PI / 2 + 0.25;
  for (let i = 0; i <= 8000; i++) {
    const t = -Math.PI / 2 + (i / 8000) * Math.PI;
    const x = SHIELD_CX + GROOVE_A * Math.cos(t);
    const y = cy + GROOVE_B * Math.sin(t);
    const f = (x - SHIELD_CX) ** 2 + (y - SHIELD_CY) ** 2 - radius * radius;
    if (prev && prev.f * f < 0) {
      const u = Math.abs(prev.f) / (Math.abs(prev.f) + Math.abs(f) || 1);
      const tt = prev.t + (t - prev.t) * u;
      const xh = SHIELD_CX + GROOVE_A * Math.cos(tt);
      const yh = cy + GROOVE_B * Math.sin(tt);
      hitAng = Math.atan2(yh - SHIELD_CY, xh - SHIELD_CX);
      break;
    }
    prev = { f, t };
  }
  const offset = hitAng + Math.PI / 2 + (stroke / 2 + 3.5) / radius;
  const top = -Math.PI / 2 + offset;
  const bottom = Math.PI / 2 - offset;
  const at = (ang: number) => ({
    x: SHIELD_CX + radius * Math.cos(ang),
    y: SHIELD_CY + radius * Math.sin(ang),
  });
  const rightA = at(top);
  const rightB = at(bottom);
  const leftA = at(Math.PI - bottom);
  const leftB = at(Math.PI - top);
  const n = (p: ShieldPt) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  return `M${n(rightA)}A${radius} ${radius} 0 0 1 ${n(rightB)}M${n(leftA)}A${radius} ${radius} 0 0 1 ${n(leftB)}`;
}

const SHIELD_RING = shieldRing(72, 1.4);
const SHIELD_RING_INNER = shieldRing(67.5, 0.65);

const SHIELD_BEADS = (() => {
  const quadrant: ShieldPt[] = [];
  const step = (Math.PI * 2) / 48;
  for (let ang = 0; ang > -Math.PI / 2; ang -= step) {
    const x = SHIELD_CX + 77 * Math.cos(ang);
    const y = SHIELD_CY + 77 * Math.sin(ang);
    if (inTopGroove(x, y, 2.2)) continue;
    quadrant.push({ x, y });
  }
  const mirrored: ShieldPt[] = [];
  for (const p of quadrant) {
    for (const v of [
      p,
      { x: 2 * SHIELD_CX - p.x, y: p.y },
      { x: p.x, y: 2 * SHIELD_CY - p.y },
      { x: 2 * SHIELD_CX - p.x, y: 2 * SHIELD_CY - p.y },
    ]) {
      if (!mirrored.some((o) => Math.hypot(o.x - v.x, o.y - v.y) < 0.4)) mirrored.push(v);
    }
  }
  return mirrored;
})();

function shieldRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SHIELD_SPECKS = (() => {
  const rand = shieldRand(19);
  const specks: { x: number; y: number; r: number; fill: string; opacity: number }[] = [];
  for (let i = 0; i < 320; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 64;
    const light = rand() > 0.62;
    specks.push({
      x: SHIELD_CX + dist * Math.cos(ang),
      y: SHIELD_CY + dist * Math.sin(ang),
      r: 0.4 + rand() * 0.7,
      fill: light ? (rand() > 0.5 ? '#E4D2B4' : '#C4A07A') : rand() > 0.5 ? '#3A1C1C' : '#5A3028',
      opacity: light ? 0.12 + rand() * 0.16 : 0.14 + rand() * 0.18,
    });
  }
  return specks;
})();

const SHIELD_STAINS = (() => {
  const rand = shieldRand(43);
  return Array.from({ length: 7 }, () => {
    const ang = rand() * Math.PI * 2;
    const dist = rand() * 32;
    return {
      x: SHIELD_CX + dist * Math.cos(ang),
      y: SHIELD_CY + dist * Math.sin(ang),
      rx: 8 + rand() * 10,
      ry: 5 + rand() * 7,
      rot: rand() * 180,
      fill: rand() > 0.5 ? '#4A221F' : '#A86A58',
      opacity: 0.1 + rand() * 0.1,
    };
  });
})();

const SHIELD_SCRATCHES = (() => {
  const rand = shieldRand(71);
  return Array.from({ length: 9 }, () => {
    const ang = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 58;
    const x = SHIELD_CX + dist * Math.cos(ang);
    const y = SHIELD_CY + dist * Math.sin(ang);
    const dir = rand() * Math.PI;
    const len = 4 + rand() * 7;
    return {
      x1: x,
      y1: y,
      x2: x + len * Math.cos(dir),
      y2: y + len * Math.sin(dir),
      stroke: rand() > 0.4 ? '#E6D4B8' : '#2E1614',
      opacity: 0.16 + rand() * 0.14,
    };
  });
})();

export function RomanJoinShield() {
  return (
    <Svg width={420} height={420} viewBox="-40 -40 280 280">
      <Defs>
        <RadialGradient id="shieldRed" cx="46%" cy="42%" r="68%" fx="40%" fy="34%">
          <Stop offset="0" stopColor="#9A504C" />
          <Stop offset="0.42" stopColor="#7A3836" />
          <Stop offset="0.78" stopColor="#5C2828" />
          <Stop offset="1" stopColor="#3E1C1E" />
        </RadialGradient>
        <RadialGradient id="shieldStain" cx="34%" cy="66%" r="48%">
          <Stop offset="0" stopColor="#3A1816" stopOpacity={0.7} />
          <Stop offset="1" stopColor="#3A1816" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="shieldWear" cx="64%" cy="28%" r="42%">
          <Stop offset="0" stopColor="#C48878" stopOpacity={0.45} />
          <Stop offset="1" stopColor="#C48878" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="shieldGold" x1="18%" y1="8%" x2="82%" y2="96%">
          <Stop offset="0" stopColor="#DCC8A0" />
          <Stop offset="0.38" stopColor="#A68448" />
          <Stop offset="0.7" stopColor="#6E5430" />
          <Stop offset="1" stopColor="#C4A46C" />
        </LinearGradient>
        <RadialGradient id="shieldBoss" cx="50%" cy="50%" r="55%" fx="50%" fy="50%">
          <Stop offset="0" stopColor="#E6D4B0" />
          <Stop offset="0.45" stopColor="#C4A36A" />
          <Stop offset="1" stopColor="#8A6840" />
        </RadialGradient>
        <RadialGradient id="shieldBossPlate" cx="50%" cy="50%" r="72%" fx="50%" fy="50%">
          <Stop offset="0" stopColor="#C8A86A" />
          <Stop offset="0.7" stopColor="#8E6C3C" />
          <Stop offset="1" stopColor="#6A502E" />
        </RadialGradient>
        <ClipPath id="shieldClip">
          <Path d={SHIELD_OUTLINE} />
        </ClipPath>
        <Filter id="shieldDust" x="-20%" y="-20%" width="140%" height="140%">
          <FeGaussianBlur stdDeviation={1.7} />
        </Filter>
        <Filter id="shieldShadow" x="-80%" y="-80%" width="260%" height="260%">
          <FeGaussianBlur stdDeviation={9} />
        </Filter>
      </Defs>
      <G filter="url(#shieldShadow)" opacity={0.55}>
        <Path d={SHIELD_OUTLINE} fill="#3A2A1E" stroke="#3A2A1E" strokeWidth={10} />
      </G>
      <Path
        d={SHIELD_OUTLINE}
        fill="url(#shieldRed)"
        stroke="url(#shieldGold)"
        strokeWidth={7}
        strokeLinejoin="round"
      />
      <Path d={SHIELD_OUTLINE} fill="url(#shieldStain)" />
      <Path d={SHIELD_OUTLINE} fill="url(#shieldWear)" />
      <G clipPath="url(#shieldClip)">
        <G filter="url(#shieldDust)">
          {SHIELD_STAINS.map((stain) => (
            <Ellipse
              key={`${stain.x.toFixed(1)}-${stain.y.toFixed(1)}`}
              cx={stain.x}
              cy={stain.y}
              rx={stain.rx}
              ry={stain.ry}
              fill={stain.fill}
              opacity={stain.opacity}
              transform={`rotate(${stain.rot} ${stain.x} ${stain.y})`}
            />
          ))}
        </G>
        {SHIELD_SPECKS.map((speck, index) => (
          <Circle
            key={`speck-${index}`}
            cx={speck.x}
            cy={speck.y}
            r={speck.r}
            fill={speck.fill}
            opacity={speck.opacity}
          />
        ))}
        {SHIELD_SCRATCHES.map((scratch) => (
          <Line
            key={`${scratch.x1.toFixed(1)}-${scratch.y1.toFixed(1)}`}
            x1={scratch.x1}
            y1={scratch.y1}
            x2={scratch.x2}
            y2={scratch.y2}
            stroke={scratch.stroke}
            strokeWidth={0.45}
            strokeLinecap="round"
            opacity={scratch.opacity}
          />
        ))}
      </G>
      <Path d={SHIELD_RING} fill="none" stroke={SHIELD_BROWN} strokeWidth={1.4} strokeLinecap="butt" />
      <Path d={SHIELD_RING_INNER} fill="none" stroke={SHIELD_BROWN} strokeWidth={0.65} strokeLinecap="butt" />
      {SHIELD_BEADS.map((p, index) => (
        <Circle
          key={`${p.x.toFixed(1)}-${p.y.toFixed(1)}`}
          cx={p.x}
          cy={p.y}
          r={1.6}
          fill={SHIELD_BEAD_COLORS[index % SHIELD_BEAD_COLORS.length]}
        />
      ))}
      <Circle cx={100} cy={100} r={20} fill="url(#shieldBossPlate)" stroke="#8A6840" strokeWidth={1.2} />
      <Circle cx={100} cy={100} r={8} fill="url(#shieldBoss)" />
    </Svg>
  );
}
