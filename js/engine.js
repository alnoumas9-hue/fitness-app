/* 3D engine: loads the anatomical body, solves poses, draws equipment. Global: Engine */
{
const T = THREE, V3 = T.Vector3, Q4 = T.Quaternion;
const v = (x, y, z) => new V3(x, y, z), rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
const rx = d => new Q4().setFromAxisAngle(X, rad(d)), ry = d => new Q4().setFromAxisAngle(Y, rad(d)), rz = d => new Q4().setFromAxisAngle(Z, rad(d));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const arr = a => Array.isArray(a) ? v(...a) : a.clone();

/* ---------- body mesh ---------- */
const J = {}, bodyInfo = {}; for (const k in window.BODY.joints) J[k] = v(...window.BODY.joints[k]);
const COL = { idle: 0x8d9095, bone: 0xc9c7c0, tendon: 0xb4b2ac, skin: 0xa3a5a8, primary: 0xe0121f, secondary: 0xf58a1f, pick: 0xffffff };

function decode(part) {
  const s = atob(part.b64), n = s.length, u = new Uint8Array(n);
  for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i);
  const nv = part.nv; let o = 0;
  const pos = new Int16Array(u.buffer, o, nv * 3); o += nv * 6;
  const si = u.subarray(o, o += nv * 4), sw = u.subarray(o, o += nv * 4), g = u.subarray(o, o += nv); o = (o + 3) & ~3;
  const idx = part.wide ? new Uint32Array(u.buffer, o, part.nf * 3) : new Uint16Array(u.buffer, o, part.nf * 3);
  return { nv, nf: part.nf, pos, si, sw, g, idx };
}

function buildBody() {
  const D = window.BODY, names = D.bones, NB = names.length;

  const R = decode(D.right), M = decode(D.mid), nv = R.nv * 2 + M.nv, nf = R.nf * 2 + M.nf;
  const pos = new Float32Array(nv * 3), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), gid = new Uint8Array(nv), idx = new Uint32Array(nf * 3);
  let vo = 0, fo = 0;
  const add = (P, left) => {
    for (let i = 0; i < P.nv; i++) {
      pos[(vo + i) * 3] = P.pos[i * 3] / 1e4 * (left ? -1 : 1); pos[(vo + i) * 3 + 1] = P.pos[i * 3 + 1] / 1e4; pos[(vo + i) * 3 + 2] = P.pos[i * 3 + 2] / 1e4;
      for (let k = 0; k < 4; k++) { const b = P.si[i * 4 + k]; si[(vo + i) * 4 + k] = left && b > 4 ? b + NB : b; sw[(vo + i) * 4 + k] = P.sw[i * 4 + k]; }
      gid[vo + i] = P.g[i];
    }
    for (let i = 0; i < P.nf; i++) { const a = P.idx[i * 3], b = P.idx[i * 3 + 1], c = P.idx[i * 3 + 2]; idx[(fo + i) * 3] = vo + a; idx[(fo + i) * 3 + 1] = vo + (left ? c : b); idx[(fo + i) * 3 + 2] = vo + (left ? b : c); }
    vo += P.nv; fo += P.nf;
  };
  add(R, false); add(R, true); add(M, false);
  window.BODY = null;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('skinIndex', new T.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true));
  geo.setAttribute('color', new T.BufferAttribute(new Uint8Array(nv * 3), 3, true));
  geo.setAttribute('act', new T.BufferAttribute(new Uint8Array(nv), 1, true));
  geo.setIndex(new T.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .56, metalness: .02, side: T.DoubleSide });
  const uni = { uPulse: { value: 0 } };
  mat.onBeforeCompile = s => {
    s.uniforms.uPulse = uni.uPulse;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float act; varying float vAct;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAct=act;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAct; uniform float uPulse;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor*vAct*(.10+uPulse*.55);');
  };
  const bones = [], inv = [];
  for (let s = 0; s < 2; s++) for (const n of names) { const b = new T.Bone(); b.name = n + (s ? 'L' : ''); bones.push(b); const j = J[n]; inv.push(new T.Matrix4().makeTranslation(s ? j.x : -j.x, -j.y, -j.z)); }
  const mesh = new T.SkinnedMesh(geo, mat), root = new T.Group(); bones.forEach(b => root.add(b)); root.add(mesh);
  mesh.bind(new T.Skeleton(bones, inv), new T.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const bi = {}; bones.forEach((b, i) => bi[b.name] = i);
  Object.assign(bodyInfo, { groups: D.groups, gid, mesh, root, bones, bi, names, NB, uni, nv, nf });
  paint({}, {});
  return root;
}
function paint(prim, sec, sel) {
  const { groups, gid, mesh } = bodyInfo, c = mesh.geometry.attributes.color, a = mesh.geometry.attributes.act, tc = new T.Color();
  const table = groups.map(g => {
    const on = prim[g] ? 'primary' : sec[g] ? 'secondary' : ({ bone: 'bone', rib: 'bone', tendon: 'tendon', skin: 'skin' })[g] || 'idle';
    tc.setHex(COL[on]); if (sel === g) tc.lerp(new T.Color(1, 1, 1), .32);
    return [tc.r * 255, tc.g * 255, tc.b * 255, sel === g ? 110 : on === 'primary' ? 255 : on === 'secondary' ? 170 : 0];
  });
  for (let i = 0; i < gid.length; i++) { const t = table[gid[i]]; c.array[i * 3] = t[0]; c.array[i * 3 + 1] = t[1]; c.array[i * 3 + 2] = t[2]; a.array[i] = t[3]; }
  c.needsUpdate = a.needsUpdate = true;
}

/* ---------- pose solver (right side solved, left mirrored) ---------- */
const basis = (a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(), z = new V3().crossVectors(x, y); return new Q4().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };
const mapBasis = (a0, b0, a1, b1) => basis(a1, b1).multiply(basis(a0, b0).invert());
let R0; // rest constants
function rest() {
  const s = J.hum, e = J.fore, w = J.hand, h = J.fem, k = J.shin, a = J.foot;
  const ud = e.clone().sub(s).normalize(), fd = w.clone().sub(e).normalize(), hinge = new V3().crossVectors(ud, Z).normalize();
  const kd = J.m1.clone().sub(w).normalize(), td = J.i1.clone().sub(J.l1); td.addScaledVector(kd, -td.dot(kd)).normalize();
  const palm = new V3().crossVectors(kd, td).negate();
  const off = kd.clone().multiplyScalar(.083).addScaledVector(palm, .034).addScaledVector(td, .004);
  R0 = { L1: s.distanceTo(e), L2: e.distanceTo(w), ud, fd, hinge, kd, td, palm, off, M1: h.distanceTo(k), M2: k.distanceTo(a), td0: k.clone().sub(h).normalize(), sd0: a.clone().sub(k).normalize() };
}
const handQ = (thumb, palm) => mapBasis(R0.td, R0.palm, arr(thumb), arr(palm));
function ik(root, target, l1, l2, pole) {
  const d = target.clone().sub(root); let L = d.length(); const err = Math.max(0, L - (l1 + l2) * .9995); d.normalize(); L = Math.min(L, (l1 + l2) * .9995); L = Math.max(L, Math.abs(l1 - l2) + .02);
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = root.clone().addScaledVector(d, a).addScaledVector(p, h);
  return { mid, end: root.clone().addScaledVector(d, L), err };
}
/* pose: {pel:[y,z], pitch, lum, tho, neck, head, arm:{...}, leg:{...}, L?:{arm,leg}}; L = a different left side, written in right-side coordinates */
function solve(p) {
  const res = solveSide(p); if (!p.L) return res;
  const l = solveSide({ ...p, ...p.L }); res.oL = l.o; res.info.L = l.info; res.info.err = Math.max(res.info.err, l.info.err); return res;
}
function solveSide(p) {
  const o = {}, set = (n, pos, q) => { o[n] = { pos: pos.clone(), q: q.clone() }; };
  const off = (a, b, q) => J[b].clone().sub(J[a]).applyQuaternion(q);
  const qp = rx(p.pitch || 0), pp = v(0, p.pel[0], p.pel[1]); set('pelvis', pp, qp);
  const lp = pp.clone().add(off('pelvis', 'lumbar', qp)), ql = qp.clone().multiply(rx(p.lum || 0)); set('lumbar', lp, ql);
  const tp = lp.clone().add(off('lumbar', 'thorax', ql)), qt = ql.clone().multiply(rx(p.tho || 0)); set('thorax', tp, qt);
  const np = tp.clone().add(off('thorax', 'neck', qt)), qn = qt.clone().multiply(rx(p.neck || 0)); set('neck', np, qn);
  const hp = np.clone().add(off('neck', 'head', qn)), qh = qn.clone().multiply(rx(p.head || 0)); set('head', hp, qh);
  const info = { thorax: { pos: tp, q: qt }, head: { pos: hp, q: qh }, pel: pp, qp };
  /* arm */
  const A = p.arm, sp = tp.clone().add(off('thorax', 'scap', qt)); let up = 0, sol, qs, S;
  let HQ = A.thumb ? handQ(A.thumb, A.palm) : null;
  let wrist = A.grip ? arr(A.grip).sub(R0.off.clone().applyQuaternion(HQ)) : null;
  for (let it = 0; it < 7; it++) {
    qs = qt.clone().multiply(rz(-(up + (A.el || 0)))).multiply(ry(A.pro || 0)); S = sp.clone().add(off('scap', 'hum', qs));
    if (A.up) { const ud = arr(A.up).normalize(), E = S.clone().addScaledVector(ud, R0.L1), fd = arr(A.fore).normalize(); sol = { mid: E, end: E.clone().addScaledVector(fd, R0.L2), err: 0 }; }
    else sol = ik(S, wrist, R0.L1, R0.L2, arr(A.pole));
    const el = deg(sol.mid.clone().sub(S).normalize().angleTo(v(0, -1, 0).applyQuaternion(qt))); up = clamp((el - 35) * .19, 0, 27);
    if (A.grip && it < 6) { /* the hand is free to roll around the bar: line it up with the forearm */
      const t = arr(A.thumb).normalize(), f = sol.end.clone().sub(sol.mid).normalize(); f.addScaledVector(t, -f.dot(t)); if (f.length() > .3) { const free = handQ(t, new V3().crossVectors(t, f.normalize())); HQ = handQ(A.thumb, A.palm).slerp(free, A.roll ?? .85); wrist = arr(A.grip).sub(R0.off.clone().applyQuaternion(HQ)); } }
  }
  const E = sol.mid, ud = E.clone().sub(S).normalize(), fd = sol.end.clone().sub(E).normalize();
  let n = new V3().crossVectors(ud, fd); if (n.length() < .06 && A.hinge) n = arr(A.hinge); n.normalize();
  const qu = mapBasis(R0.ud, R0.hinge, ud, n), qf = mapBasis(R0.fd, R0.hinge, fd, n), W = sol.end;
  const qH = HQ || qf.clone(); const rel = qf.clone().invert().multiply(qH);
  let tw = 2 * Math.atan2(v(rel.x, rel.y, rel.z).dot(R0.fd), rel.w); while (tw > Math.PI * .55) tw -= 2 * Math.PI; while (tw < -Math.PI * 1.45) tw += 2 * Math.PI;
  const twq = f => qf.clone().multiply(new Q4().setFromAxisAngle(R0.fd, tw * f)), q2 = twq(1);
  set('scap', sp, qs); set('hum', S, qu); set('shH', S, qs.clone().slerp(qu, .5)); set('elH', E, qu.clone().slerp(qf, .5)); set('fore', E, qf);
  set('tw1', E.clone().addScaledVector(fd, R0.L2 / 2), twq(.5)); set('tw2', W, q2); set('hand', W, qH);
  const grip = W.clone().add(R0.off.clone().applyQuaternion(qH)), curl = A.curl ?? 1;
  const bend = (a, d) => new Q4().setFromAxisAngle(a, rad(d));
  for (const f of 'imrl') { let q = qH.clone(), pos = W.clone().add(off('hand', f + '1', qH)); [66, 62, 34].forEach((d, i) => { q = q.clone().multiply(bend(R0.td, d * curl)); set(f + (i + 1), pos, q); if (i < 2) pos = pos.clone().add(off(f + (i + 1), f + (i + 2), q)); }); }
  { let q = qH.clone().multiply(bend(R0.kd, 38 * curl)), pos = W.clone().add(off('hand', 't0', qH)); set('t0', pos, q); pos = pos.clone().add(off('t0', 't1', q)); q = q.clone().multiply(bend(R0.palm, 18 * curl)); set('t1', pos, q); pos = pos.clone().add(off('t1', 't2', q)); q = q.clone().multiply(bend(R0.palm, 32 * curl)); set('t2', pos, q); }
  /* leg */
  const L = p.leg, H = pp.clone().add(off('pelvis', 'fem', qp)); let ls;
  if (L.th) { const a = arr(L.th).normalize(), b = arr(L.sh).normalize(), k = H.clone().addScaledVector(a, R0.M1); ls = { mid: k, end: k.clone().addScaledVector(b, R0.M2), err: 0 }; }
  else ls = ik(H, arr(L.ankle), R0.M1, R0.M2, arr(L.pole || [-.25, 0, 1]));
  const K = ls.mid, thd = K.clone().sub(H).normalize(), shd = ls.end.clone().sub(K).normalize(); let kn = new V3().crossVectors(thd, shd); if (kn.length() < .12) kn = L.hinge ? arr(L.hinge) : v(1, 0, 0).applyQuaternion(ry(-(L.yaw || 0))).addScaledVector(thd, 0); kn.normalize();
  const qT = mapBasis(R0.td0, X, thd, kn), qS = mapBasis(R0.sd0, X, shd, kn), F = ls.end;
  const qF = L.relFoot != null ? qS.clone().multiply(rx(L.relFoot)) : ry(-(L.yaw || 0)).multiply(rx(L.foot || 0));
  set('fem', H, qT); set('hipH', H, qp.clone().slerp(qT, .5)); set('knH', K, qT.clone().slerp(qS, .5)); set('shin', K, qS); set('foot', F, qF);
  const TP = F.clone().add(off('foot', 'toes', qF)); set('toes', TP, qF.clone().multiply(rx(L.toe || 0)));
  const ang = (a, b) => deg(a.angleTo(b));
  Object.assign(info, { S, E, W, H, K, F, TP, grip, qH, err: Math.max(sol.err, ls.err), elbow: ang(ud, fd), knee: ang(thd, shd), pron: -deg(tw),
    wrist: 2 * deg(Math.acos(clamp(Math.abs(q2.dot(qH)), 0, 1))), hip: ang(thd, v(0, -1, 0).applyQuaternion(qp)), shoulder: ang(ud, v(0, -1, 0).applyQuaternion(qt)), ankle: 2 * deg(Math.acos(clamp(Math.abs(qS.dot(qF)), 0, 1))) });
  return { o, info };
}
function apply(res) {
  const { bones, names, NB } = bodyInfo;
  names.forEach((n, i) => { const r = res.o[n]; bones[i].position.copy(r.pos); bones[i].quaternion.copy(r.q); const l = (res.oL || res.o)[n]; bones[i + NB].position.set(-l.pos.x, l.pos.y, l.pos.z); bones[i + NB].quaternion.set(l.q.x, -l.q.y, -l.q.z, l.q.w); });
}
const restPose = () => { const o = {}; for (const n in J) o[n] = { pos: J[n], q: new Q4() }; return { o, info: {} }; };

/* ---------- equipment ---------- */
const M = {};
function mats() {
  const m = (c, r, me) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: me });
  M.steel = m(0xc3c8ce, .3, .85); M.frame = m(0x3a3e45, .55, .4); M.pad = m(0x22252a, .85, 0); M.plate = m(0x26292e, .6, .2); M.rim = m(0x5a616b, .5, .4); M.cable = m(0xd8d8d8, .5, .2); M.rope = m(0xb9a27c, .95, 0); M.accent = m(0x6f7782, .5, .3);
}
const mesh = (g, m, parent, pos) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (pos) o.position.set(...pos); parent && parent.add(o); return o; };
function rbox(w, h, d, m, parent, pos, r = .02) {
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r; const k = r * .999;
  s.moveTo(-a, -b - 0); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: k, bevelThickness: k, bevelSegments: 4 }); g.translate(0, 0, -(d / 2 - r)); return mesh(g, m, parent, pos);
}
function tube(a, b, r, m, parent) { const o = mesh(new T.CylinderGeometry(r, r, 1, 14), m, parent); o.stretch = (p, q) => { p = arr(p); q = arr(q); const d = q.clone().sub(p); o.position.copy(p).addScaledVector(d, .5); o.scale.set(1, Math.max(.001, d.length()), 1); o.quaternion.setFromUnitVectors(Y, d.normalize()); }; if (a) o.stretch(a, b); return o; }
const cylX = (r, l, m, parent, x = 0, seg = 36) => { const g = new T.CylinderGeometry(r, r, l, seg); g.rotateZ(Math.PI / 2); return mesh(g, m, parent, [x, 0, 0]); };
const ghosts = [];
const ghostMat = (m, s) => { const c = m.clone(); c.userData.s = s; ghosts.push(c); return c; };
function barbell(parent, { r = .2, half = .95, n = 1, w = .032 } = {}) {
  const g = new T.Group(); parent.add(g); cylX(.0135, half * 2, M.steel, g, 0, 16);
  for (const s of [-1, 1]) { const pl = ghostMat(M.plate, s), ri = ghostMat(M.rim, s); cylX(.024, half - .62, M.steel, g, s * (half + .62) / 2, 20); cylX(.036, .02, M.steel, g, s * .62, 20); for (let i = 0; i < n; i++) { const x = s * (.66 + i * (w + .006)); cylX(r, w, pl, g, x); cylX(r * .8, w + .006, ri, g, x); cylX(r * .72, w + .009, pl, g, x); cylX(.045, w + .012, M.steel, g, x); } cylX(.032, .025, M.accent, g, s * (.7 + (n - 1) * (w + .006)), 20); }
  return g;
}
function dumbbell(parent, r = .058) { const g = new T.Group(); parent.add(g); cylX(.0135, .15, M.steel, g, 0, 16); for (const s of [-1, 1]) { cylX(r, .055, M.plate, g, s * .096, 24); cylX(r * .78, .062, M.rim, g, s * .096, 24); cylX(r * .66, .065, M.plate, g, s * .096, 24); } return g; }
const alignX = (o, dir) => o.quaternion.setFromUnitVectors(X, arr(dir).normalize());
const G0 = -.013; // floor height
/* bench: top surface passes through y at z range, optional incline back */
function bench(p, top, z0, z1, w = .28) { rbox(w, .07, z1 - z0, M.pad, p, [0, top - .035, (z0 + z1) / 2]); rbox(.07, .05, z1 - z0 - .1, M.frame, p, [0, top - .095, (z0 + z1) / 2]); for (const z of [z0 + .12, z1 - .12]) { tube([0, top - .1, z], [0, G0 + .03, z], .028, M.frame, p); rbox(.44, .05, .06, M.frame, p, [0, G0 + .025, z]); } }
function padAt(p, w, h, d, pos, pitch, m = M.pad) { const o = rbox(w, h, d, m, p, pos); o.quaternion.copy(rx(pitch)); return o; }
function stack(p, x, z, h = 2.05) { const g = new T.Group(); p.add(g); for (const s of [-1, 1]) tube([x + s * .13, G0, z], [x + s * .13, h, z], .022, M.frame, g); rbox(.34, .05, .1, M.frame, g, [x, h, z]); rbox(.4, .04, .4, M.frame, g, [x, G0 + .02, z]); for (let i = 0; i < 14; i++) rbox(.2, .042, .1, i % 2 ? M.plate : M.rim, g, [x, G0 + .08 + i * .047, z], .006); return g; }
const pulley = (p, pos) => { const g = new T.CylinderGeometry(.045, .045, .022, 24); g.rotateZ(Math.PI / 2); return mesh(g, M.accent, p, pos); };

/* ---------- stage ---------- */
const E = { J, ghostMat, R0: () => R0, solve, apply, restPose, paint, rx, ry, rz, v, arr, lerp, clamp, rad, deg, M, G0, mesh, rbox, tube, cylX, barbell, dumbbell, alignX, bench, padAt, stack, pulley, bodyInfo, COL };
let ren, scene, cam, ground, eq, cur = null, key;
const view = { th: .6, ph: 1.35, d: 3, tx: 0, ty: .9, tz: 0 }, goal = { ...view };
E.view = view; E.goal = goal;
E.init = canvas => {
  ren = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.12;
  scene = new T.Scene(); cam = new T.PerspectiveCamera(30, 1, .05, 30); mats();
  scene.add(new T.HemisphereLight(0xffffff, 0x4a4c52, 1.5));
  key = new T.DirectionalLight(0xffffff, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.9, bottom: -1.4, near: .5, far: 9 }); key.shadow.bias = -.0006; key.shadow.normalBias = .012; scene.add(key, key.target);
  const rim = new T.DirectionalLight(0xdfe6ff, 1.3); rim.position.set(-2, 2.5, -3); scene.add(rim);
  ground = new T.Mesh(new T.CircleGeometry(3.2, 64), new T.ShadowMaterial({ opacity: .38 })); ground.rotation.x = -Math.PI / 2; ground.position.y = G0; ground.receiveShadow = true; scene.add(ground);
  scene.add(buildBody()); rest(); E.canvas = canvas; E.ren = ren; E.scene = scene; E.cam = cam;
};
const place = (vw, aspect) => { cam.aspect = aspect; cam.updateProjectionMatrix(); const s = Math.sin(vw.ph); cam.position.set(vw.tx + vw.d * s * Math.sin(vw.th), vw.ty + vw.d * Math.cos(vw.ph), vw.tz + vw.d * s * Math.cos(vw.th)); cam.lookAt(vw.tx, vw.ty, vw.tz); const sx = s * Math.sin(vw.th); for (const m of ghosts) { const o = clamp(1 - (sx * m.userData.s - .55) * 4, .13, 1), t = o < .99; if (m.transparent !== t) { m.transparent = t; m.depthWrite = !t; m.needsUpdate = true; } m.opacity = o; } key.position.set(cam.position.x * .6 + 1.4, 3.6, cam.position.z * .6 + .8); key.target.position.set(0, .7, 0); };
const disposeEq = () => { if (!eq) return; scene.remove(eq); eq.traverse(o => o.geometry && o.geometry.dispose()); ghosts.splice(0).forEach(m => m.dispose()); eq = null; };
/* ex motion: {build(group)->update(info), pose(p)->pose, fit:[cy,cz,radius], view:[theta,phi]} */
E.load = (motion, prim, sec) => {
  disposeEq(); eq = new T.Group(); scene.add(eq); ground.visible = true; cur = motion; cur.upd = motion.build(eq); E.prim = prim; E.sec = sec; paint(prim, sec); E.pose(0);
};
E.pose = p => { const r = solve(cur.pose(p)); apply(r); cur.upd && cur.upd(r.info, p); E.last = r.info; return r.info; };
E.pulse = x => { bodyInfo.uni.uPulse.value = x; };
E.fitDist = (rad_, aspect) => rad_ / Math.sin(E.rad(15)) / Math.min(1, aspect * 1.0);
E.setView = (name, now) => {
  const m = cur, a = E.aspect || 1, th = { front: 0, side: -Math.PI / 2, rear: Math.PI, best: m.view[0] }[name]; const cycles = Math.round((view.th - th) / (2 * Math.PI));
  Object.assign(goal, { th: th + cycles * 2 * Math.PI, ph: name === 'best' ? m.view[1] : 1.42, d: E.fitDist(m.fit[2], a), tx: 0, ty: m.fit[0], tz: m.fit[1] }); if (now) Object.assign(view, goal);
};
E.resize = (w, h, pr) => { ren.setPixelRatio(pr); ren.setSize(w, h, false); E.aspect = w / h; };
E.render = () => { for (const k in view) view[k] += (goal[k] - view[k]) * .16; place(view, E.aspect); ren.render(scene, cam); };
/* draw a still into a 2D canvas using the shared renderer */
E.snap = (ctx, w, h, fn) => {
  const old = ren.getSize(new T.Vector2()), pr = ren.getPixelRatio(); ren.setPixelRatio(1); ren.setSize(w, h, false);
  const vw = fn(w / h); place(vw, w / h); ren.render(scene, cam); ctx.clearRect(0, 0, w, h); ctx.drawImage(ren.domElement, 0, 0, w, h); ren.setPixelRatio(pr); ren.setSize(old.x, old.y, false);
};
E.thumb = (ctx, w, h, motion, prim, sec, p) => { const keep = cur, kp = E.prim, ks = E.sec; const u = bodyInfo.uni.uPulse.value; E.load(motion, prim, sec); E.pose(p); E.pulse(.15); E.snap(ctx, w, h, a => ({ th: motion.view[0], ph: motion.view[1], d: E.fitDist(motion.fit[2] * .93, a), tx: 0, ty: motion.fit[0], tz: motion.fit[1] })); E.pulse(u); if (keep) E.load(keep, kp, ks); };
/* anatomy map: standing body, no equipment, front + rear */
E.map = (ctx, w, h, prim, sec, sel) => {
  if (eq) eq.visible = false; ground.visible = false; apply(restPose()); paint(prim, sec, sel); const u = bodyInfo.uni.uPulse.value; E.pulse(0);
  const off = document.createElement('canvas'); off.width = w / 2; off.height = h; const c = off.getContext('2d'); ctx.clearRect(0, 0, w, h);
  [0, Math.PI].forEach((th, i) => { E.snap(c, w / 2, h, a => mapView(th, a)); ctx.drawImage(off, i * w / 2, 0); });
  if (eq) eq.visible = true; ground.visible = true; E.pulse(u); if (cur) { paint(E.prim, E.sec); }
};
const mapView = (th, a) => ({ th, ph: Math.PI / 2, d: Math.max(3.35, 1.28 / a), tx: 0, ty: .815, tz: .07 });
/* CPU picking against the skinned mesh */
E.pick = (nx, ny) => {
  const { mesh, gid, bones, groups } = bodyInfo, geo = mesh.geometry, P = geo.attributes.position.array, SI = geo.attributes.skinIndex.array, SW = geo.attributes.skinWeight.array, I = geo.index.array, n = gid.length;
  mesh.skeleton.bones.forEach(b => b.updateMatrixWorld(true)); mesh.skeleton.update(); const B = mesh.skeleton.boneMatrices, W = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k] / 255; if (!w) continue; const m = SI[i * 4 + k] * 16; a += w * (B[m] * x + B[m + 4] * y + B[m + 8] * z + B[m + 12]); b += w * (B[m + 1] * x + B[m + 5] * y + B[m + 9] * z + B[m + 13]); c += w * (B[m + 2] * x + B[m + 6] * y + B[m + 10] * z + B[m + 14]); } W[i * 3] = a; W[i * 3 + 1] = b; W[i * 3 + 2] = c; }
  const rc = new T.Raycaster(); cam.updateMatrixWorld(); rc.setFromCamera(new T.Vector2(nx, ny), cam); const ray = rc.ray, a = v(0, 0, 0), b = a.clone(), c = a.clone(), t = a.clone(); let best = 1e9, g = null;
  for (let f = 0; f < I.length; f += 3) { a.fromArray(W, I[f] * 3); b.fromArray(W, I[f + 1] * 3); c.fromArray(W, I[f + 2] * 3); if (ray.intersectTriangle(a, b, c, false, t)) { const d = t.distanceToSquared(ray.origin); if (d < best) { best = d; g = gid[I[f]]; } } }
  E.lastWorld = W; return g == null ? null : groups[g];
};
E.mapPick = (u, y, aspect) => { apply(restPose()); const rear = u > .5, vw = mapView(rear ? Math.PI : 0, aspect / 2); place(vw, aspect / 2); const g = E.pick((rear ? u - .5 : u) * 4 - 1, 1 - y * 2); return g; };
window.Engine = E;
}
