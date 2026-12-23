// The space rodeo behind the submit page. Built into assets/scene.js:
//   npx esbuild scene.src.mjs --bundle --minify --format=esm --outfile=../assets/scene.js
import {
  AmbientLight, BackSide, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight,
  DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshToonMaterial,
  NearestFilter, Object3D, PerspectiveCamera, PlaneGeometry, RedFormat, RepeatWrapping, Scene, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace, TextureLoader,
  TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';

const INK = '#2a0a3c', PINK = '#ff3d81', SUN = '#ffd82e', ORANGE = '#ff8a1f', TEAL = '#17cbbd', SKY = '#8f5bff', WHITE = '#fff6fb';
export const HULLS = ['#ff2e63', '#ffcf1f', '#12b8a6', '#ff7ac0', '#49b6ff', '#8a4dff', '#ff7a1a', '#7ed321'];
const { lerp, clamp, damp } = MathUtils;
const ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
const back = t => (t = clamp(t, 0, 1), 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

export function createScene(canvas, { still = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.6, 10);

  const steps = new DataTexture(new Uint8Array([120, 200, 255]), 3, 1, RedFormat);
  steps.minFilter = steps.magFilter = NearestFilter; steps.needsUpdate = true;
  const toon = (color, more) => new MeshToonMaterial({ color, gradientMap: steps, ...more });
  const flat = color => new MeshBasicMaterial({ color });
  scene.add(new AmbientLight('#ffffff', 1.5));
  const lamp = new DirectionalLight('#ffffff', 2.4); lamp.position.set(-4, 7, 8); scene.add(lamp);

  // Thick drawn outline: the same shape again, a little fatter and inside out.
  const outlines = {};
  const outline = w => outlines[w] ??= new ShaderMaterial({
    side: BackSide, uniforms: { ink: { value: new Color(INK) }, w: { value: w } },
    vertexShader: 'uniform float w; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(normal) * w, 1.); }',
    fragmentShader: 'uniform vec3 ink; void main(){ gl_FragColor = vec4(ink, 1.); \n#include <colorspace_fragment>\n }',
  });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, w = 0.05) => {
    const m = new Mesh(geo, typeof mat === 'string' ? toon(mat) : mat);
    m.position.set(x, y, z);
    if (w) m.add(new Mesh(geo, outline(w)));
    parent.add(m);
    return m;
  };

  // ---------- sky and ground: one drawing, always moving ----------
  const skyU = { t: { value: 0 }, res: { value: new Vector2(1, 1) }, c: { value: new Vector2(0.5, 0.5) }, kick: { value: 0 }, horizon: { value: 0.3 },
    a: { value: new Color('#ff5fa2') }, b: { value: new Color('#ff9a3c') }, d: { value: new Color(SKY) }, g1: { value: new Color('#ff7a2b') }, g2: { value: new Color('#d92b7f') }, ink: { value: new Color('#5b1a86') } };
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `
      varying vec2 v; uniform float t, kick, horizon; uniform vec2 res, c; uniform vec3 a, b, d, g1, g2, ink;
      float dots(vec2 p, float r){ p = mat2(.707,-.707,.707,.707) * p; vec2 q = fract(p) - .5; return smoothstep(r + .06, r - .06, length(q)); }
      void main(){
        vec2 asp = vec2(res.x / res.y, 1.); vec2 p = (v - c) * asp; float r = length(p);
        float px = min(res.x, res.y) / 62.;
        vec2 grid = v * res / px;
        // rays that bend like a record left in the sun
        float ang = atan(p.y, p.x) + sin(r * 5. - t * .7) * .16 + t * .05;
        float ray = smoothstep(-.06, .06, sin(ang * 14.));
        vec3 col = mix(a, b, ray);
        col = mix(col, d, smoothstep(.45, 1.25, r + .06 * sin(ang * 7. + t)) * .85);
        col = mix(col, ink, dots(grid, clamp((r - .55) * .55, 0., .42)) * .55);
        col = mix(col, vec3(1., .95, .75), kick * smoothstep(.9, .0, r));
        // dunes that roll toward you
        float hill = horizon + .018 * sin(v.x * 9. + 1.) + .012 * sin(v.x * 23.);
        if (v.y < hill) {
          float depth = .09 / (hill - v.y + .012);
          float x = (v.x - c.x) * asp.x * depth;
          float band = sin(depth * 5.5 + t * 1.6 + sin(x * 1.3) * 1.2);
          vec3 g = mix(g1, g2, smoothstep(-.08, .08, band));
          g = mix(g, ink, dots(grid, clamp(.36 - (hill - v.y) * 1.1, 0., .36)) * .5);
          g = mix(ink, g, smoothstep(.0, .008, hill - v.y));
          col = g;
        }
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  // ---------- pieces used more than once ----------
  const hat = color => {
    const g = new Group();
    add(g, new LatheGeometry([[0, .02], [.55, .0], [.95, .1], [1.12, .3], [1.06, .32], [.9, .18], [.5, .1], [0, .1]].map(p => new Vector2(...p)), 28), toon(color, { side: DoubleSide }), 0, 0, 0, .04);
    const crown = add(g, new CapsuleGeometry(.46, .34, 6, 20), color, 0, .42, 0, .05); crown.scale.set(1.1, 1, .85);
    add(g, new TorusGeometry(.5, .07, 8, 28), WHITE, 0, .2, 0, 0).rotation.x = Math.PI / 2;
    return g;
  };
  const shades = () => {
    const g = new Group(), black = toon('#1b0628');
    for (const s of [-1, 1]) { const l = add(g, new SphereGeometry(.3, 20, 14), black, s * .34, 0, 0, 0); l.scale.set(1, .74, .3); const gl = add(g, new SphereGeometry(.07, 10, 8), flat(WHITE), s * .34 - .1, .08, .08, 0); gl.scale.set(1.6, 1, .3); }
    add(g, new CylinderGeometry(.045, .045, .3, 8), black, 0, .04, 0, 0).rotation.z = Math.PI / 2;
    return g;
  };

  // ---------- the sun, who dresses for the occasion ----------
  const sun = new Group(); sun.position.set(0, 1.4, -9); scene.add(sun);
  add(sun, new SphereGeometry(2.7, 40, 28), SUN, 0, 0, 0, .1);
  const sunHat = hat('#ff3d81'); sunHat.scale.setScalar(2.5); sunHat.position.set(.35, 2.05, .3); sunHat.rotation.set(.12, 0, -.16); sun.add(sunHat);
  const sunShades = shades(); sunShades.scale.setScalar(2.3); sunShades.position.set(0, .55, 2.6); sun.add(sunShades);
  const grin = add(sun, new TorusGeometry(.95, .1, 10, 30, Math.PI), INK, 0, -.35, 2.45, 0); grin.rotation.z = Math.PI;

  // ---------- dancing cacti ----------
  const cacti = [];
  const cactus = (x, z, s, col, hatCol) => {
    const g = new Group(); g.position.set(x, -2.35, z); g.scale.setScalar(s); scene.add(g);
    const body = new Group(); g.add(body);
    add(body, new CapsuleGeometry(.5, 1.9, 8, 22), col, 0, 1.3, 0);
    const arms = [-1, 1].map(d => {
      const a = new Group(); a.position.set(d * .45, 1.2, 0); body.add(a);
      add(a, new CapsuleGeometry(.2, .45, 6, 14), col, d * .32, 0, 0, .05).rotation.z = Math.PI / 2;
      add(a, new CapsuleGeometry(.2, .65, 6, 14), col, d * .66, .38, 0, .05);
      return a;
    });
    const sh = shades(); sh.position.set(0, 1.95, .47); sh.scale.setScalar(.8); body.add(sh);
    const h = hat(hatCol); h.position.y = 2.55; h.scale.setScalar(.72); body.add(h);
    for (let i = 0; i < 9; i++) { const sp = add(body, new ConeGeometry(.035, .16, 5), flat(WHITE), Math.sin(i * 2.4) * .42, .5 + (i % 5) * .27, .36 + Math.cos(i) * .05, 0); sp.rotation.x = 1.4; }
    cacti.push({ g, body, arms, h, o: x });
  };
  cactus(-3.5, -2.6, 1.05, '#16b86a', '#8a4dff'); cactus(3.5, -3.2, 1.2, '#0fa39a', '#ff8a1f'); cactus(-6.6, -6, 1.3, '#46c93a', '#ff3d81'); cactus(7, -6.4, 1.4, '#16b86a', '#ffd82e');

  // ---------- a cow having the best day of its life ----------
  const ufo = new Group(); scene.add(ufo);
  add(ufo, new SphereGeometry(.5, 24, 14, 0, 7, 0, 1.6), toon('#8ff0ff', { transparent: true, opacity: .8 }), 0, .12, 0, .04);
  add(ufo, new LatheGeometry([[0, -.3], [.5, -.26], [1.25, 0], [1.25, .08], [.5, .22], [0, .22]].map(p => new Vector2(...p)), 32), PINK, 0, 0, 0, .05);
  const bulbs = Array.from({ length: 8 }, (_, i) => add(ufo, new SphereGeometry(.1, 10, 8), flat(SUN), Math.cos(i * .785) * 1.06, .0, Math.sin(i * .785) * 1.06, .025));
  const beam = add(ufo, new CylinderGeometry(.3, 1.05, 2.5, 24, 1, true), new MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: .42, side: DoubleSide, depthWrite: false }), 0, -1.5, 0, 0);
  const cow = new Group(); cow.position.y = -1.7; ufo.add(cow);
  const cowBody = add(cow, new CapsuleGeometry(.3, .5, 8, 18), WHITE, 0, 0, 0, .04); cowBody.rotation.z = Math.PI / 2;
  for (const [x, y, z, r] of [[.15, .15, .22, .15], [-.25, .05, .25, .12], [-.05, .27, -.05, .16]]) add(cow, new SphereGeometry(r, 12, 10), INK, x, y, z, 0);
  const cowHead = add(cow, new SphereGeometry(.23, 18, 14), WHITE, .62, .24, 0, .035);
  add(cowHead, new SphereGeometry(.14, 14, 10), '#ff9cc4', .17, -.06, 0, .025);
  for (const s of [-1, 1]) { add(cowHead, new ConeGeometry(.05, .2, 8), SUN, 0, .25, s * .12, .02); add(cowHead, new SphereGeometry(.04, 8, 8), INK, .12, .1, s * .13, 0); for (const x of [-.28, .28]) add(cow, new CapsuleGeometry(.07, .25, 4, 10), WHITE, x, -.38, s * .16, .03).rotation.z = x * 1.6; }

  // ---------- planets ----------
  const planets = [[-5.2, 4.4, -7, .8, TEAL, ORANGE], [5.4, 4.9, -8, 1.05, SKY, SUN]].map(([x, y, z, r, c1, c2]) => {
    const g = new Group(); g.position.set(x, y, z); scene.add(g);
    add(g, new SphereGeometry(r, 28, 20), c1, 0, 0, 0, .06);
    const ring = add(g, new TorusGeometry(r * 1.55, r * .13, 8, 48), c2, 0, 0, 0, .05); ring.rotation.x = 1.25; ring.scale.z = .5;
    return g;
  });

  // ---------- ShotgunBelle herself, a cutout standing behind the shell ----------
  const belle = new Group(); belle.visible = false; scene.add(belle);
  const BELLE_Z = -1.3, belleLook = { h: 1, hop: 0, hopV: 0, x: 0, floor: 0, ratio: 947 / 1309 };
  const belleTex = new TextureLoader().load(new URL('./belle.webp', import.meta.url).href, () => {
    const cut = new Mesh(new PlaneGeometry(belleLook.ratio, 1).translate(0, .5, 0), new MeshBasicMaterial({ map: belleTex, transparent: true }));
    belle.add(cut); belle.visible = true; step(0); draw();
  });
  belleTex.colorSpace = SRGBColorSpace; belleTex.anisotropy = 8;

  // ---------- THE shell ----------
  const R = .82, L = 3.3;
  const label = document.createElement('canvas'); label.width = 2048; label.height = 1024;
  const pen = label.getContext('2d');
  const tex = new CanvasTexture(label); tex.colorSpace = SRGBColorSpace; tex.wrapS = RepeatWrapping; tex.anisotropy = 8;
  const rig = new Group(), shell = new Group(); scene.add(rig); rig.add(shell);   // rig: place and tilt. shell: spin about its length (local y)
  add(shell, new CylinderGeometry(R, R, L, 56, 1, true), toon('#ffffff', { map: tex }), 0, .35, 0, .06).rotation.y = -Math.PI / 2; // print faces the viewer
  const crimp = toon(HULLS[0]);
  add(shell, new LatheGeometry([[0, .0], [.25, .02], [.62, .16], [R, .1], [R, -.1]].map(p => new Vector2(...p)).reverse(), 56), crimp, 0, .35 + L / 2, 0, .06);
  for (let i = 0; i < 6; i++) { const f = add(shell, new CapsuleGeometry(.03, .5, 3, 6), INK, Math.cos(i * 1.047) * .34, .35 + L / 2 + .1, Math.sin(i * 1.047) * .34, 0); f.rotation.set(0, -i * 1.047, 1.4); }
  const brass = toon('#ffb921');
  add(shell, new LatheGeometry([[0, 0], [.98, 0], [1, .06], [1, .16], [.9, .22], [.88, .3], [.88, 1.0], [.84, 1.05]].map(([r, y]) => new Vector2(r * .98, y)), 56), brass, 0, -L / 2 - .35, 0, .06);
  add(shell, new TorusGeometry(R * 1.05, .045, 8, 56), '#ffe07a', 0, -L / 2 + .3, 0, 0).rotation.x = Math.PI / 2;
  add(shell, new CylinderGeometry(.24, .24, .1, 24), '#ff7a1a', 0, -L / 2 - .37, 0, .04);

  function paint({ title, creator, placeholder, hull, emoji, font }) {
    const W = label.width, H = label.height, base = HULLS[hull % HULLS.length];
    crimp.color.set(base);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = base; pen.fillRect(0, 0, W, H);
    pen.fillStyle = INK; pen.globalAlpha = .13;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 64; x++) { pen.beginPath(); pen.arc(x * 32 + (y % 2) * 16, 14 + y * 28, 11 - y * 2, 0, 7); pen.fill(); pen.beginPath(); pen.arc(x * 32 + (y % 2) * 16, H - 14 - y * 28, 11 - y * 2, 0, 7); pen.fill(); }
    pen.globalAlpha = 1;
    pen.fillStyle = WHITE; pen.fillRect(0, 150, W, 14); pen.fillRect(0, H - 164, W, 14);
    // The print runs along the shell and repeats around it, so it can be read from any side.
    const text = title || placeholder, SIDES = 2;
    for (let i = 0; i < SIDES; i++) {
      pen.setTransform(0, -1, 1, 0, W * (i + .5) / SIDES, H / 2);
      pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
      let lines = [text], size = 300;
      const fit = (ls, max) => { let s = max; for (;;) { pen.font = `900 ${s}px ${font}`; if (s < 46 || ls.every(l => pen.measureText(l).width <= H - 360)) return s; s -= 6; } };
      size = fit(lines, 250);
      if (size < 170) {
        const chars = [...text], half = chars.length / 2, spaces = chars.map((c, k) => (c === ' ' ? k : -1)).filter(k => k > 0);
        // Japanese and Chinese have no spaces, so ask the browser where words end.
        if (!spaces.length && Intl.Segmenter) { let n = 0; for (const w of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) { if (n) spaces.push(n); n += [...w.segment].length; } }
        const best = spaces.length ? spaces.reduce((p, k) => (Math.abs(k - half) <= Math.abs(p - half) ? k : p)) : 0;
        const cut = best && Math.abs(best - half) <= Math.max(2, half * .6) ? best : Math.ceil(half);
        const two = [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()];
        const s2 = fit(two, 190); if (s2 > size) { size = s2; lines = two; }
      }
      pen.font = `900 ${size}px ${font}`;
      lines.forEach((l, k) => {
        const y = (k - (lines.length - 1) / 2) * size * 1.08 - (creator ? 40 : 0) + (emoji ? 26 : 6);
        pen.lineWidth = size * .24; pen.strokeStyle = INK; pen.strokeText(l, 0, y + size * .06); pen.strokeText(l, 0, y);
        pen.fillStyle = WHITE; pen.fillText(l, 0, y);
      });
      const under = lines.length * size * .54 + (emoji ? 66 : 46);
      if (creator) { let s = 74; do { pen.font = `700 ${s}px ${font}`; s -= 4; } while (s > 34 && pen.measureText(creator).width > H - 380); pen.lineWidth = 16; pen.strokeText(creator, 0, under); pen.fillStyle = SUN; pen.fillText(creator, 0, under); }
      if (emoji) { pen.font = '170px sans-serif'; pen.fillStyle = '#000'; pen.fillText(emoji, 0, -330); }
    }
    tex.needsUpdate = true;
    draw();
  }

  // ---------- the shotgun, hidden until somebody sends a game ----------
  const gun = new Group(); gun.visible = false; scene.add(gun);
  const barrels = new Group(); gun.add(barrels);
  for (const s of [-1, 1]) {
    add(barrels, new CylinderGeometry(.62, .66, 6.4, 30, 1, true), toon('#6a4bd8', { side: DoubleSide }), s * .66, 3.2, 0, .06);
    add(barrels, new TorusGeometry(.62, .1, 10, 34), SUN, s * .66, 6.4, 0, .04).rotation.x = Math.PI / 2;
    add(barrels, new CylinderGeometry(.56, .56, .1, 24), flat('#16041f'), s * .66, 6.2, 0, 0);
  }
  add(barrels, new CapsuleGeometry(.5, 1.8, 6, 18), '#c2562a', 0, 1.7, .5, .06).scale.x = 1.7;
  const stock = new Shape(); stock.moveTo(-.9, 0); stock.lineTo(.9, 0); stock.lineTo(1, -1.3); stock.bezierCurveTo(1.1, -2.4, 1.6, -3.2, 1.8, -4.6); stock.lineTo(-1.8, -4.6); stock.bezierCurveTo(-1.6, -3.2, -1.1, -2.4, -1, -1.3);
  add(gun, new ExtrudeGeometry(stock, { depth: .7, bevelSize: .2, bevelThickness: .2, bevelSegments: 4 }).translate(0, 0, -.35), '#c2562a', 0, 0, 0, .07);
  add(gun, new SphereGeometry(1, 28, 18), '#ffb921', 0, -.1, 0, .06).scale.set(1.35, .55, .8);

  // ---------- bang ----------
  const starShape = (n, r1, r2) => { const s = new Shape(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = i / n * Math.PI; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return s; };
  const flash = new Group(); flash.visible = false; scene.add(flash);
  [[INK, 3.4], [PINK, 3.1], [SUN, 2.4], [WHITE, 1.5]].forEach(([c, s], i) => { const m = new Mesh(new ExtrudeGeometry(starShape(11, 1, .56), { depth: .01, bevelEnabled: false }), new MeshBasicMaterial({ color: c, depthTest: false })); m.scale.setScalar(s); m.position.z = i * .02; m.renderOrder = 20 + i; flash.add(m); });
  const N = 240, bits = [];
  const kinds = [new ExtrudeGeometry(starShape(5, .2, .09), { depth: .06, bevelEnabled: false }), new CapsuleGeometry(.08, .2, 4, 10), new TorusGeometry(.13, .05, 6, 14, 4.4)].map(geo => {
    const m = new InstancedMesh(geo, toon('#ffffff'), N / 3); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
  });
  for (let i = 0; i < N; i++) { const k = kinds[i % 3], idx = Math.floor(i / 3); k.setColorAt(idx, new Color([PINK, SUN, TEAL, ORANGE, WHITE, SKY, '#49b6ff'][i % 7])); bits.push({ k, idx, p: new Vector3(), v: new Vector3(), r: new Vector3(), s: 1 }); }
  const puffs = Array.from({ length: 9 }, () => { const m = add(scene, new IcosahedronGeometry(.4, 2), WHITE, 0, 0, 0, .05); m.visible = false; return m; });

  // ---------- how it all moves ----------
  let mode = 'idle', since = 0, clock = 0, spin = 0, spinV = 0, bounce = 0, bounceV = 0, shake = 0, wide = true, done = null, fired = false, drag = null, hoverX = 0, hoverY = 0;
  const muzzle = new Vector3(), dummy = new Object3D(), home = new Vector3(), tilt = { z: 0 };

  function burst(from) {
    for (const b of bits) {
      b.p.copy(from); const a = Math.random() * 6.283, s = 2 + Math.random() * 7;
      b.v.set(Math.cos(a) * s * .62, 5 + Math.random() * 9, Math.sin(a) * s * .5 + 1.5); b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.s = .8 + Math.random() * 1.3;
    }
    kinds.forEach(k => { k.visible = true; });
  }

  function step(dt) {
    clock += dt; since += dt;
    skyU.t.value = clock;
    const beat = clock * 4.2;
    sun.rotation.z = Math.sin(beat / 4) * .06; sun.position.x = wide ? -3.3 : -1.7; sun.scale.setScalar(wide ? .74 : .6); sun.position.y = (wide ? .5 : 1.6) + Math.sin(beat / 2) * .1; sunHat.position.y = 2.05 + Math.max(0, Math.sin(beat)) * .16;
    for (const c of cacti) {
      const q = beat + c.o;
      c.body.rotation.z = Math.sin(q) * .13; c.body.scale.set(1 + Math.sin(q * 2) * .03, 1 - Math.sin(q * 2) * .045, 1);
      c.arms[0].rotation.z = Math.sin(q) * .4 - .1; c.arms[1].rotation.z = Math.sin(q + 1.2) * .4 + .1; c.h.position.y = 2.55 + Math.max(0, Math.sin(q * 2)) * .14;
    }
    const span = wide ? 9 : 4.6;
    ufo.position.set(Math.sin(clock * .33) * span * .62, (wide ? 3.7 : 4.6) + Math.sin(clock * 1.7) * .2, -4.5); ufo.rotation.z = -Math.cos(clock * .33) * .16;
    bulbs.forEach((b, i) => b.scale.setScalar(Math.sin(beat * 1.5 + i * 1.6) > 0 ? 1.25 : .75));
    cow.rotation.y = clock * 1.3; cow.rotation.z = Math.sin(clock * 2.1) * .3; cow.position.y = -1.75 + Math.sin(clock * 1.4) * .22; beam.material.opacity = .36 + Math.sin(clock * 9) * .06;
    planets.forEach((p, i) => { p.rotation.z = .35 + Math.sin(clock * .5 + i) * .15; p.rotation.y = clock * .3; });

    belleLook.hopV += (-belleLook.hop * 120 - belleLook.hopV * 8) * dt; belleLook.hop += belleLook.hopV * dt;
    const breath = Math.sin(beat / 2) * .006, h = belleLook.h * (1 + breath + belleLook.hop * .5);
    belle.scale.set(belleLook.h * (1 - belleLook.hop * .3), h, 1);
    belle.position.set(belleLook.x + Math.sin(beat / 4) * .05 * belleLook.h * .3, belleLook.floor, BELLE_Z);
    belle.rotation.set(0, hoverX * .22, Math.sin(beat / 4) * .022 + (mode === 'dud' ? Math.sin(since * 26) * .035 * Math.max(0, 1 - since) : 0));

    // springs give the shell its wobble when somebody types or picks a genre
    bounceV += (-bounce * 170 - bounceV * 9) * dt; bounce += bounceV * dt;
    spinV = damp(spinV, 0, 2.2, dt); spin += spinV * dt;
    if (!drag && mode === 'idle') { const near = Math.round(spin / Math.PI) * Math.PI; if (Math.abs(spinV) < 1.2) spin = damp(spin, near, 3, dt); }
    shake = damp(shake, 0, 4.5, dt); skyU.kick.value = damp(skyU.kick.value, 0, 3.2, dt);

    let sway = Math.sin(clock * .9) * .13 + hoverX * .2, x = home.x, y = home.y + Math.sin(clock * 1.5) * .12, z = home.z, rz = tilt.z + Math.sin(clock * 1.1) * .04, sc = home.s;
    if (mode === 'charge') { spinV = 9 + since * 6; x += Math.sin(clock * 47) * .04; }
    if (mode === 'dud') {
      const k = Math.min(since / 1.1, 1); y -= Math.sin(k * Math.PI) * .9; rz += Math.sin(k * 18) * .3 * (1 - k); spinV = 0;
      puffs.forEach((p, i) => { const q = since * 1.3 - i * .05; p.visible = q > 0 && q < 1; p.position.set(home.x + Math.cos(i * 2.4) * (.8 + q), home.y + Math.sin(i * 1.7) * .6 + q * 1.6, 1); p.scale.setScalar(Math.max(.01, Math.sin(clamp(q, 0, 1) * Math.PI) * 1.1)); });
      if (since > 1.1) { puffs.forEach(p => { p.visible = false; }); set('idle'); }
    }
    if (mode === 'fire') {
      const s = since, g = home.s * .56, gy = home.y - .4 * home.s;
      gun.visible = true; gun.scale.setScalar(g);
      const up = back(s / .55), kick = s > 2.05 ? Math.exp(-(s - 2.05) * 5) : 0, leave = ease((s - 3.6) / .6);
      gun.position.set(home.x - (wide ? 3.7 : 2.5) * g, lerp(gy - 7, gy, up) - kick * .9 - leave * 9, -.5); gun.rotation.z = lerp(1.3, .2, up) + kick * .16;
      const open = ease((s - .35) / .3) * (1 - back((s - 1.35) / .28));
      barrels.rotation.x = open * 1.15;
      // up, over, and down into the right barrel
      const k = ease((s - .65) / .7);
      gun.updateMatrixWorld(); muzzle.set(.66, .4, 0); barrels.localToWorld(muzzle);
      x = lerp(x, muzzle.x, k); y = lerp(y, muzzle.y, k) + Math.sin(k * Math.PI) * 2.2; z = lerp(z, muzzle.z + (1 - k) * 1.5, k); rz = lerp(rz, gun.rotation.z, k); sway *= 1 - k; sc = lerp(home.s, g * .72, k);
      rig.visible = s < 1.42 || s > 3.9;
      if (s > 2.05 && !fired) { fired = true; muzzle.set(0, 7.1, 0); barrels.localToWorld(muzzle); flash.position.copy(muzzle).setZ(2); burst(muzzle); shake = 1; belleLook.hopV = 3.2; skyU.kick.value = 1; done?.(); }
      const f = (s - 2.05) / .34; flash.visible = f > 0 && f < 1; if (flash.visible) { flash.scale.setScalar(home.s * (f < .3 ? back(f / .3) : 1 - (f - .3) / .7) + .01); flash.rotation.z = f * .5; }
      if (s > 3.9) { const q = back((s - 3.9) / .7); sc = home.s * Math.max(.01, q); x = home.x; y = home.y; z = home.z; rz = tilt.z + (1 - q) * 3; }
      if (s > 4.7) { gun.visible = false; set('idle'); }
    }
    if (kinds[0].visible) {
      let alive = false;
      for (const b of bits) { b.v.y -= 7.5 * dt; b.v.multiplyScalar(1 - .35 * dt); b.p.addScaledVector(b.v, dt); if (b.p.y > -7) alive = true; dummy.position.copy(b.p); dummy.rotation.set(b.r.x + clock * 5, b.r.y + clock * 4, b.r.z); dummy.scale.setScalar(b.s); dummy.updateMatrix(); b.k.setMatrixAt(b.idx, dummy.matrix); }
      kinds.forEach(k => { k.instanceMatrix.needsUpdate = true; k.visible = alive; });
    }
    rig.position.set(x, y, z); rig.rotation.set(hoverY * .18, 0, rz); rig.scale.set(sc * (1 - bounce * .5), sc * (1 + bounce), sc * (1 - bounce * .5));
    shell.rotation.y = spin + sway - .24; // turned up a little, because we look at it from above
    camera.position.set(Math.sin(clock * 53) * shake * .28, .6 + Math.sin(clock * 61) * shake * .28, 10 - shake * .5);
  }
  function set(m) { mode = m; since = 0; if (m === 'idle') spin %= Math.PI * 2; if (m !== 'dud') puffs.forEach(p => { p.visible = false; }); }
  function draw() { renderer.render(scene, camera); }

  // focus: the part of the window (0 to 1) that the page leaves free for the show
  function resize(w, h, focus) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 800 ? 1.75 : 2)); renderer.setSize(w, h, false);
    const cx = focus.x + focus.w / 2, cy = focus.y + focus.h / 2;
    camera.aspect = w / h; camera.setViewOffset(w, h, (0.5 - cx) * w, 0, w, h); camera.updateProjectionMatrix();
    const vh = 2 * 10 * Math.tan(MathUtils.degToRad(19)), vw = vh * camera.aspect;
    const fw = focus.w * vw, fh = focus.h * vh;
    wide = fw > 6.5;
    // Belle runs off the bottom of the window, so she is never cut off in mid-air. The shell sits across her front, below the face.
    const far = (10 - BELLE_Z) / 10, bottom = .6 - vh / 2;
    const tall = Math.min(vh * (wide ? .86 : .76), fw * (wide ? .86 : 1.12) / belleLook.ratio);
    belleLook.h = tall * far; belleLook.floor = .6 - (vh / 2 + .12) * far; belleLook.x = (wide ? fw * .06 : 0) * far;
    home.s = Math.min(fw / (wide ? 6.6 : 6.1), tall / 6.2, 1.2);
    home.set((wide ? fw * .05 : 0), bottom + tall * (wide ? .27 : .365), .5); tilt.z = wide ? -1.33 : -1.2;
    skyU.res.value.set(w, h); skyU.c.value.set(cx, 1 - cy + .06); skyU.horizon.value = wide ? .25 : .3;
    draw();
  }

  let raf = 0, last = 0;
  const loop = now => { raf = requestAnimationFrame(loop); step(Math.min((now - last) / 1000, .05)); last = now; draw(); };
  const play = on => { cancelAnimationFrame(raf); raf = 0; if (on && !still) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  step(.6);

  return {
    paint, resize, play, still,
    advance(sec) { for (let i = 0; i < sec * 60; i++) step(1 / 60); draw(); },
    poke(v = 1) { if (still) return; bounceV += 2.2 * v; belleLook.hopV += .25 * v; },
    twirl() { if (still || mode !== 'idle') return; spinV += 13; bounceV += 2.6; belleLook.hopV += .9; },
    charge() { if (!still) set('charge'); },
    dud() { if (!still) set('dud'); },
    fire(onBang) { if (still) { onBang(); return; } fired = false; done = onBang; spinV = 0; set('fire'); },
    look(x, y) { hoverX = x; hoverY = y; },
    grab() { drag = true; }, drag(dx) { spin += dx * .012; spinV = dx * .7; }, drop() { drag = null; },
  };
}
