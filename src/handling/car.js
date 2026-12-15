/* =====================================================================
   VEHICLE PHYSICS: rigid body + four raycast wheels
   ===================================================================== */
const _M = new THREE.Vector3(), _P = new THREE.Vector3(), _r = new THREE.Vector3(), _vP = new THREE.Vector3(),
  _fw = new THREE.Vector3(), _rw = new THREE.Vector3(), _F = new THREE.Vector3(), _t = new THREE.Vector3(),
  _qInv = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _g = { h: 0, n: new THREE.Vector3() };
const _ag = new THREE.Vector3(), _af = new THREE.Vector3(), _ar = new THREE.Vector3(), _aF = new THREE.Vector3(), _aP = new THREE.Vector3(), _Yup = new THREE.Vector3(0, 1, 0);
const _aT = new THREE.Vector3(), _aL = new THREE.Vector3(), _aD = new THREE.Vector3(), _aV = new THREE.Vector3();

const BODY_POINTS = [];
for (const x of [-0.86, 0.86]) for (const y of [-0.32, 0.62]) for (const z of [-2.0, 2.0]) BODY_POINTS.push(new THREE.Vector3(x, y, z));
BODY_POINTS.push(new THREE.Vector3(0, 0.82, 0), new THREE.Vector3(0, -0.32, 0));

function torqueAt(rpm) {
  const c = CONFIG.engine.torqueCurve;
  if (rpm <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) { const t = (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t; }
  return c[c.length - 1][1];
}

class Car {
  constructor() {
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.q = new THREE.Quaternion(); this.angVel = new THREE.Vector3();
    this.force = new THREE.Vector3(); this.torque = new THREE.Vector3();
    this.fwd = new THREE.Vector3(); this.up = new THREE.Vector3(); this.right = new THREE.Vector3();
    const W = CONFIG.wheels;
    this.wheels = [[W.trackHalf, W.frontZ, true], [-W.trackHalf, W.frontZ, true], [W.trackHalf, W.rearZ, false], [-W.trackHalf, W.rearZ, false]]
      .map(([x, z, front]) => ({
        local: new THREE.Vector3(x, W.mountY, z), front, omega: 0, spin: 0, comp: 0, prevComp: 0, compVel: 0,
        contact: false, susp: CONFIG.suspension.restLength, load: 0, surface: 'tarmac', slipSpeed: 0,
        point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0), vLong: 0, Ieff: CONFIG.wheels.inertia,
      }));
    this.steer = 0; this.gear = 1; this.rpm = CONFIG.engine.idleRpm; this.shiftTimer = 0; this.reverseTimer = 0;
    this.speed = 0; this.vForward = 0; this.throttleOut = 0; this.frontPeak = 8 * D2R;
    this.brakeIn = 0;
    this.steerIn = 0; this.drift = false; this.driftDir = 0; this.driftBlend = 0; this.driftNeutral = 0; this.driftCounter = 0; this.driftKick = 0;
    this.beta = 0; this.grounded = 1; this.groundS = 1; this.airTime = 0; this.surfS = null; this.loadF = 1; this.loadR = 1; this.prevBeta = 0; this.betaRate = 0; this.driftBoost = 0; this.driftSide = 0; this.prevBrakeKey = 0; this.keyHeld = 0; this.keySide = 0; this.kickS = 9;
    // drivetrain (Car.drivetrain): wheelspin of the rear / front wheels (m/s), limiter cut and kick-down timers, time since the gas was last under half
    this.spinR = 0; this.spinF = 0; this.cutS = 0; this.revCut = false; this.kickHold = 0; this.liftS = 9; this.offS = 0; this.offWas = 0; this.driveR = 0; this.gasAvg = 0; this.gasW = 0;
    this.lastVel = new THREE.Vector3(); this.vis = { roll: 0, pitch: 0, heave: 0, rollV: 0, pitchV: 0, heaveV: 0, init: false };   // visual body attitude
    this.dbg = { gripUse: 0, traction: 1, yawT: 0, yawNow: 0, drift: false };
    this.prevPos = new THREE.Vector3(); this.prevQ = new THREE.Quaternion();      // for smooth rendering between physics steps
  }

  reset(x, y, z, heading) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0);
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    this.prevPos.copy(this.pos); this.prevQ.copy(this.q);
    for (const w of this.wheels) { w.omega = 0; w.comp = w.prevComp = w.compVel = 0; }
    this.gear = 1; this.steer = 0; this.shiftTimer = 0; this.brakeIn = 0;
    this.steerIn = 0; this.drift = false; this.driftDir = 0; this.driftBlend = 0; this.driftNeutral = 0; this.driftCounter = 0; this.driftKick = 0;
    this.beta = 0; this.groundS = 1; this.airTime = 0; this.surfS = null; this.loadF = 1; this.loadR = 1; this.prevBeta = 0; this.betaRate = 0; this.driftBoost = 0; this.driftSide = 0; this.prevBrakeKey = 0; this.keyHeld = 0; this.keySide = 0; this.kickS = 9;
    this.spinR = 0; this.spinF = 0; this.cutS = 0; this.revCut = false; this.kickHold = 0; this.liftS = 9; this.offS = 0; this.offWas = 0; this.driveR = 0; this.gasAvg = 0; this.gasW = 0; this.rpm = CONFIG.engine.idleRpm;
    this.lastVel.set(0, 0, 0); Object.assign(this.vis, { roll: 0, pitch: 0, heave: 0, rollV: 0, pitchV: 0, heaveV: 0, init: false });
  }

  addForceAt(F, P) {
    this.force.add(F);
    _r.subVectors(P, this.pos);
    this.torque.add(_t.crossVectors(_r, F));
  }

  pointVelocity(P, out) {
    _r.subVectors(P, this.pos);
    return out.crossVectors(this.angVel, _r).add(this.vel);
  }

  step(dt, inp, world) {
    const C = CONFIG, S = C.suspension, T = C.tyre, W = C.wheels, E = C.engine, B = C.brakes, ST = C.steering;
    const m = C.car.mass, R = W.radius, arcade = C.model === 'arcade';
    this.force.set(0, 0, 0); this.torque.set(0, 0, 0);

    // Local axes in world space. Car forward is local +z, right is local -x.
    const fwd = this.fwd.set(0, 0, 1).applyQuaternion(this.q);
    const up = this.up.set(0, 1, 0).applyQuaternion(this.q);
    const right = this.right.crossVectors(fwd, up);
    const vF = this.vel.dot(fwd), speed = this.vel.length();
    this.vForward = vF; this.speed = speed;

    /* --- Pedals and reverse: holding brake at a standstill selects reverse --- */
    const gas = inp.throttle;
    // Keyboard brake builds pressure over pedalRampTime instead of slamming to 100%
    const rampRate = dt / Math.max(0.001, B.pedalRampTime);
    this.brakeIn = inp.brake > this.brakeIn ? Math.min(inp.brake, this.brakeIn + rampRate) : Math.max(inp.brake, this.brakeIn - rampRate * 2);
    const brk = this.brakeIn;
    if (this.gear > 0) {
      if (inp.brake > 0 && gas === 0 && vF < 0.6) { this.reverseTimer += dt; if (this.reverseTimer > 0.25) { this.gear = -1; this.reverseTimer = 0; } } else this.reverseTimer = 0;
    } else {
      if (gas > 0 && vF > -0.6) { this.reverseTimer += dt; if (this.reverseTimer > 0.12) { this.gear = 1; this.reverseTimer = 0; } } else this.reverseTimer = 0;
    }
    const throttle = this.gear > 0 ? gas : brk * 0.7;
    const brake = this.gear > 0 ? brk : gas;
    const hold = throttle === 0 && speed < 0.8;   // driver keeps a foot on the brake when stopped
    this.throttleOut = throttle;

    /* --- Steering ---
       At low speed a key gives plain wheel angle up to full lock. At speed, a held key aims the front
       tyres at their peak-grip slip angle relative to the direction the front axle is travelling, like a
       driver feeding in just enough lock. That keeps the fronts biting instead of scrubbing, and steering
       the other way in a slide is real countersteer. The rear still slides, the car can still spin.
       No input: the wheels follow the travel direction a little (caster self-aligning). */
    const maxLock = ST.maxLockDeg * D2R;
    const sf = clamp((Math.abs(vF) - ST.slipSteerFrom) / (ST.slipSteerFull - ST.slipSteerFrom), 0, 1) * (vF > 0 ? 1 : 0);
    let travel = 0;
    if (sf > 0) {
      _P.copy(fwd).multiplyScalar(W.frontZ).add(this.pos);
      this.pointVelocity(_P, _vP);
      travel = clamp(Math.atan2(_vP.dot(right), Math.max(_vP.dot(fwd), 1)), -maxLock, maxLock);
    }
    let slipLock = this.frontPeak * ST.slipSteer;
    // Countersteering (key pointing the same way the front axle is sliding): aim softer so it catches
    // the slide instead of whipping the car into a slide the other way
    if (inp.steer * travel > 0) slipLock *= 1 - (1 - ST.countersteerAim) * clamp(Math.abs(travel) / (8 * D2R), 0, 1);
    const lowSpeedTarget = inp.steer * maxLock;
    const highSpeedTarget = travel * ST.selfAlign * (1 - Math.abs(inp.steer)) + (travel + slipLock * Math.sign(inp.steer)) * Math.abs(inp.steer);
    const target = clamp(lowSpeedTarget + (highSpeedTarget - lowSpeedTarget) * sf, -maxLock, maxLock);
    const returning = Math.abs(target) < Math.abs(this.steer) || target * this.steer < 0;
    const rate = (returning ? ST.returnSpeed : ST.steerSpeed) * dt;
    this.steer += clamp(target - this.steer, -rate, rate);

    /* --- Engine, gearbox and differentials: tyre-sim path only. The arcade path has its own (Car.drivetrain), so here
       its wheels get no drive torque (an airborne wheel only spins down). --- */
    const w0 = this.wheels, tq = [0, 0, 0, 0];
    if (!arcade) {
      /* --- Engine and gearbox (sequential, automatic) --- */
      const DT = C.drivetrain, rearOpen = inp.handbrake;   // hydraulic handbrake opens the centre diff
      const ratio = this.gear > 0 ? E.gears[this.gear - 1] * E.finalDrive : -E.reverseRatio * E.finalDrive;
      const avgW = rearOpen ? (w0[0].omega + w0[1].omega) / 2 : (w0[0].omega + w0[1].omega + w0[2].omega + w0[3].omega) / 4;
      const toRpm = Math.abs(ratio) * 60 / (2 * Math.PI);
      const wheelRpm = Math.abs(avgW) * toRpm;
      const roadRpm = speed / R * toRpm;                     // engine rpm at this road speed with no wheelspin (whole speed, so a big slide doesn't drop it into 1st)
      let rpm = Math.max(wheelRpm, E.idleRpm);
      if ((this.gear === 1 || this.gear === -1) && throttle > 0) rpm = Math.max(rpm, E.idleRpm + throttle * 2800); // clutch slip at launch
      this.rpm += (rpm - this.rpm) * Math.min(1, dt * 22);

      if (this.shiftTimer > 0) this.shiftTimer -= dt;
      const clutchIn = brake > 0.3 && throttle === 0;        // driver dips the clutch under hard braking
      const engaged = this.shiftTimer <= 0 && !clutchIn;
      let driveT = 0;
      if (engaged) {
        if (rpm < E.redlineRpm) driveT = torqueAt(rpm) * throttle * ratio * E.efficiency;
        driveT -= Math.sign(avgW) * (1 - throttle) * E.engineBrakeTorque * Math.min(1, wheelRpm / E.redlineRpm) * Math.abs(ratio) * E.efficiency;
      }
      // Shift points follow road speed, so wheelspin in a power slide bounces off the limiter instead of
      // changing up and killing the slide. A little wheelspin still counts (30%).
      const shiftRpm = roadRpm * 0.7 + wheelRpm * 0.3;
      if (!arcade && this.gear > 0 && this.shiftTimer <= 0) {
        if (shiftRpm > E.shiftUpRpm && this.gear < E.gears.length) { this.gear++; this.shiftTimer = E.shiftTime; }
        else if (roadRpm < E.shiftDownRpm && this.gear > 1) {
          const next = roadRpm * E.gears[this.gear - 2] / E.gears[this.gear - 1];
          if (next < E.shiftUpRpm - 600) { this.gear--; this.shiftTimer = E.shiftTime * 0.7; }
        }
      }

      /* --- Differentials: split drive torque, then let each diff lock move torque to the slower side --- */
      const Ieng = engaged ? E.inertia * ratio * ratio / 4 : 0;           // engine inertia felt at each wheel
      for (const w of w0) w.Ieff = W.inertia + ((rearOpen && !w.front) ? 0 : Ieng);
      const Tf = rearOpen ? driveT : driveT * (1 - DT.rearTorqueBias);
      const Tr = rearOpen ? 0 : driveT * DT.rearTorqueBias;
      tq[0] = tq[1] = Tf / 2; tq[2] = tq[3] = Tr / 2;
      if (!rearOpen) {
        const If = w0[0].Ieff + w0[1].Ieff, Ir = w0[2].Ieff + w0[3].Ieff;
        const dW = (w0[0].omega + w0[1].omega - w0[2].omega - w0[3].omega) / 2;
        const lim = DT.centre.preload + DT.centre.lock * Math.abs(driveT);
        const Tc = clamp(0.5 * dW / (dt * (1 / If + 1 / Ir)), -lim, lim);     // torque that would close half the gap this step
        tq[0] -= Tc / 2; tq[1] -= Tc / 2; tq[2] += Tc / 2; tq[3] += Tc / 2;
      }
      for (const [a, b, D, Tin] of [[0, 1, DT.front, Tf], [2, 3, DT.rear, Tr]]) {
        const wa = w0[a], wb = w0[b];
        const lim = D.preload + (Tin >= 0 ? D.powerLock : D.coastLock) * Math.abs(Tin);
        const Tl = clamp(0.5 * (wa.omega - wb.omega) / (dt * (1 / wa.Ieff + 1 / wb.Ieff)), -lim, lim);
        tq[a] -= Tl; tq[b] += Tl;
      }
    }

    /* --- Pass 1: suspension raycasts --- */
    const maxT = S.restLength + R;
    for (const w of this.wheels) {
      _M.copy(w.local).applyQuaternion(this.q).add(this.pos);      // suspension mount in world space
      let t = maxT, px = _M.x, pz = _M.z;
      if (up.y > 0.15) {
        // the ray goes along -up; solve M.y - up.y*t = ground height (3 fixed-point iterations)
        t = 0;
        for (let k = 0; k < 3; k++) { px = _M.x - up.x * t; pz = _M.z - up.z * t; world.groundAt(px, pz, _g); t = (_M.y - _g.h) / up.y; }
      }
      const comp = (up.y > 0.15 && t < maxT) ? Math.min(maxT - t, S.travel + 0.2) : 0;   // capped for the same reason
      w.contact = comp > 0;
      w.compVel = (comp - w.prevComp) / dt;
      w.prevComp = w.comp = comp;
      w.susp = clamp(t - R, S.restLength - S.travel - 0.04, S.restLength);
      if (w.contact) {
        w.point.set(px, _g.h, pz); w.normal.copy(_g.n);
        w.surface = world.surfaceAt(px, pz);
      }
    }

    /* --- Pass 2: forces per wheel --- */
    const N0 = m * C.gravity / 4;
    const arbF = (w0[0].comp - w0[1].comp) * S.antiRollFront, arbR = (w0[2].comp - w0[3].comp) * S.antiRollRear;
    const arb = [arbF, -arbF, arbR, -arbR];
    let peakSum = 0, peakN = 0;

    for (let i = 0; i < 4; i++) {
      const w = w0[i];
      const Tdrive = tq[i];
      let Tb = brake * (w.front ? B.frontTorque : B.rearTorque);
      if (!w.front && inp.handbrake) Tb = Math.max(Tb, B.handbrakeTorque);
      if (hold) Tb = Math.max(Tb, 500);

      if (!w.contact) {
        w.load = 0; w.slipSpeed = 0;
        this.integrateWheel(w, Tdrive, Tb, 0, 0, 0, dt);
        continue;
      }

      // Spring + damper + anti-roll bar + bump stop. Load shifts emerge from body pitch and roll.
      const k = w.front ? S.springFront : S.springRear;
      const c = w.compVel > 0 ? S.damperBump : S.damperRebound;
      let Fs = k * w.comp + c * w.compVel + arb[i];
      if (w.comp > S.travel) Fs += (w.comp - S.travel) * S.bumpStop;
      const N = Math.max(0, Fs);
      w.load = N;
      _F.copy(up).multiplyScalar(N);
      this.addForceAt(_F, w.point);
      if (arcade) continue;                                    // arcade: driving forces are applied to the body below

      // Wheel direction projected onto the ground plane
      const sa = w.front ? this.steer : 0;
      _fw.copy(fwd).multiplyScalar(Math.cos(sa)).addScaledVector(right, Math.sin(sa));
      _fw.addScaledVector(w.normal, -_fw.dot(w.normal)).normalize();
      _rw.crossVectors(_fw, w.normal);

      this.pointVelocity(w.point, _vP);
      const vLong = _vP.dot(_fw), vLat = _vP.dot(_rw);
      w.vLong = vLong;

      // This surface's tyre curve
      const surf = C.surfaces[w.surface];
      const peakRatio = surf.peakSlipRatio, peakAlpha = surf.peakSlipAngleDeg * D2R;
      const Csh = Math.min(1.9, 1 + (surf.falloff - 1) * (w.front ? T.frontFalloff : T.rearFalloff));
      const Bsh = Math.tan(Math.PI / (2 * Csh));
      if (w.front) { peakSum += peakAlpha; peakN++; }

      // Slip ratio (wheel spin vs ground speed) and slip angle (sideways sliding)
      const denom = Math.max(Math.abs(vLong), T.minSpeedLong);
      const slip = (w.omega * R - vLong) / denom;
      const alpha = Math.atan2(vLat, Math.max(Math.abs(vLong), T.minSpeedLat));

      // Combined slip: normalise both by their peak, so braking + cornering share one friction circle
      const loadFactor = clamp(1 - T.loadSensitivity * (N / N0 - 1), 0.6, 1.15);
      const muN = N * T.baseGrip * surf.grip * loadFactor;
      const sx = slip / peakRatio, sy = alpha / peakAlpha;
      const rho = Math.hypot(sx, sy);
      let Fx = 0, Fy = 0;
      if (rho > 1e-6) {
        const Fmag = muN * Math.sin(Csh * Math.atan(Bsh * rho)); // simplified Pacejka curve, peak at rho = 1
        Fx = Fmag * sx / rho;
        Fy = -Fmag * sy / rho;
      }
      _F.copy(_fw).multiplyScalar(Fx).addScaledVector(_rw, Fy);
      if (surf.drag) { _F.addScaledVector(_fw, -vLong * surf.drag).addScaledVector(_rw, -vLat * surf.drag); }
      this.addForceAt(_F, w.point);

      w.slipSpeed = Math.hypot(w.omega * R - vLong, vLat);
      if (B.lockUpLimit && Tb > 0 && !(inp.handbrake && !w.front) && Math.abs(vLong) > 1.5) {
        const over = (-slip - peakRatio * 1.15) / (peakRatio * 0.6);   // 0 at the grip peak, 1 well into lock-up
        if (over > 0) Tb *= clamp(1 - over, 0.15, 1);
      }
      const kSlip = muN * Csh * Bsh / (peakRatio * denom) * R;   // dFx/dω, used for a stable implicit wheel update
      this.integrateWheel(w, Tdrive, Tb, Fx, kSlip, N * T.rollingResistance * surf.rolling, dt);
    }
    if (peakN) this.frontPeak = peakSum / peakN;
    if (arcade) this.arcadeForces(dt, inp, throttle, brake, fwd, up);

    /* --- Stability aid: only acts in big slides that are still growing --- */
    if (!arcade && C.car.stability > 0 && speed > 5) {
      const beta = Math.atan2(this.vel.dot(right), Math.max(Math.abs(vF), 0.5));
      const yawUp = this.angVel.dot(up);
      const over = clamp((Math.abs(beta) - C.car.stabilityAngle * D2R) / (25 * D2R), 0, 1);
      if (over > 0 && beta * yawUp > 0) this.torque.addScaledVector(up, -C.car.stability * over * yawUp * C.car.inertia.yaw * 6);
    }

    /* --- Gravity and aerodynamics --- */
    const A = C.aero;
    this.force.y -= m * C.gravity;
    if (!arcade) this.force.addScaledVector(this.vel, -0.5 * A.airDensity * A.dragCdA * speed);
    this.force.addScaledVector(up, -0.5 * A.airDensity * A.downforceClA * vF * vF);

    /* --- Chassis touching the ground (big landings, rollovers) --- */
    const BC = C.body;
    // Many points touching at once (car on its side on a slope) would make the contact springs too stiff
    // for the time step, so their strength is shared out between the touching points
    let touching = 0;
    for (const lp of BODY_POINTS) { _P.copy(lp).applyQuaternion(this.q).add(this.pos); if (world.groundAt(_P.x, _P.z, _g), _g.h > _P.y) touching++; }
    const share = Math.min(1, 3 / Math.max(1, touching));
    for (const lp of BODY_POINTS) {
      _P.copy(lp).applyQuaternion(this.q).add(this.pos);
      world.groundAt(_P.x, _P.z, _g);
      const depth = Math.min(_g.h - _P.y, 0.5);           // capped: next to a cliff the ground grid jumps steeply
      if (depth <= 0) continue;
      this.pointVelocity(_P, _vP);
      const vn = _vP.dot(_g.n);
      const Fn = Math.min(40000, Math.max(0, (BC.contactStiffness * depth - BC.contactDamping * vn) * share));
      _F.copy(_g.n).multiplyScalar(Fn);
      _vP.addScaledVector(_g.n, -vn);                       // tangential sliding velocity
      const vt = _vP.length();
      if (vt > 0.01) _F.addScaledVector(_vP, -Math.min(BC.contactFriction * Fn, vt * 2500) / vt);
      this.addForceAt(_F, _P);
    }

    /* --- Integrate the rigid body (semi-implicit Euler) --- */
    this.vel.addScaledVector(this.force, dt / m);
    this.pos.addScaledVector(this.vel, dt);
    const I = C.car.inertia;
    _qInv.copy(this.q).invert();
    const wb = _t.copy(this.angVel).applyQuaternion(_qInv);
    const tb = this.torque.applyQuaternion(_qInv);
    const Ix = I.pitch, Iy = arcade ? I.yaw / ((C.cars[C.carIndex] || C.cars[0]).turn || 1) : I.yaw, Iz = I.roll;
    const gx = wb.y * (Iz * wb.z) - wb.z * (Iy * wb.y);      // gyroscopic term ω × Iω
    const gy = wb.z * (Ix * wb.x) - wb.x * (Iz * wb.z);
    const gz = wb.x * (Iy * wb.y) - wb.y * (Ix * wb.x);
    wb.x += dt * (tb.x - gx) / Ix; wb.y += dt * (tb.y - gy) / Iy; wb.z += dt * (tb.z - gz) / Iz;
    this.angVel.copy(wb).applyQuaternion(this.q).multiplyScalar(1 - 0.05 * dt);
    if (this.angVel.lengthSq() > 400) this.angVel.setLength(20);     // sanity caps for violent crashes
    if (this.vel.lengthSq() > 8100) this.vel.setLength(90);
    _dq.set(this.angVel.x * dt * 0.5, this.angVel.y * dt * 0.5, this.angVel.z * dt * 0.5, 0).multiply(this.q);
    this.q.x += _dq.x; this.q.y += _dq.y; this.q.z += _dq.z; this.q.w += _dq.w; this.q.normalize();

    for (const w of this.wheels) w.spin += w.omega * dt;
    if (arcade) this.updateBodyPose(dt);
  }

  /* ARCADE DRIVING (90s arcade rally style): a two-axle car with simple, forgiving tyres.
     - Steering: at speed a held key asks the front tyres for grip towards that side, measured from where the
       front axle is travelling. No key = the wheels follow the slide (automatic countersteer).
     - Each axle has a grip limit from the surface, the car and the load on it (weight transfer comes from the
       suspension). When the rear runs out first the tail swings out: wheelspin (Car.drivetrain: real revs, torque and
       gears; what the driven tyres can't hold spins them, and a spinning tyre loses side grip), a brake tap or lifting off
       (weight forward) and the handbrake all make that happen. Off the gas the wheels stop spinning; on a loose surface the rear
       still slides a little by itself (surface rear < 1).
     - Team Revs (Drive Cup): on a loose surface the automatic picks the drift gear, light gas already gives the full drift
       (wheelspin.gasFull, smoothed by gasLag), fast corners hold a smaller drift (fastHold), a brake tap or handbrake while steering
       counts as full wheelspin once the gas is back on.
     - As the slide grows, a held key asks for less front grip (`slideHold`), so the slide settles at an angle
       set by the wheelspin, the surface and the car instead of spinning. The spin guard stops the rest.
     - So the gas steers a held slide: more gas (more revs, a lower gear) = more wheelspin = wider; lifting = the tyres bite, the nose tucks in.
     - The tyres decide where the car goes: in a slide the grip the rear lost is handed back as a side force that bends
       the path towards where the nose points, and throttle doesn't take that away (`powerCarry`), so on the gas the car
       drives out along its nose. Sliding costs only a little speed (`slideKeep`): a drift is about as quick as gripping.
     - The engine pushes along the car's nose; brakes and drag act along the direction of travel. */
  arcadeForces(dt, inp, throttle, brake, fwd, up) {
    const A = CONFIG.arcade, D = A.drift, CAR = CONFIG.cars[CONFIG.carIndex] || CONFIG.cars[0], m = CONFIG.car.mass, g = CONFIG.gravity, R = CONFIG.wheels.radius;
    const a = CONFIG.wheels.frontZ, b = -CONFIG.wheels.rearZ, L = a + b, Iy = CONFIG.car.inertia.yaw / (CAR.turn || 1);
    const w0 = this.wheels;
    // optional per-car overrides (CONFIG.cars[i]); a car without them uses the CONFIG.arcade value
    const pc = (k, d) => CAR[k] != null ? CAR[k] : d;
    const slideFrom = pc('slideFrom', A.slideFrom), slideFull = pc('slideFull', A.slideFull);
    const slideCatch = pc('slideCatch', A.slideCatch), slideKeep = pc('slideKeep', A.slideKeep);
    const slideBite = pc('slideBite', 1);   // see CONFIG.cars

    // --- Ground contact and surface. Smoothed so a bump or a wheel on the verge doesn't make the grip flicker.
    let nC = 0, maxG = 0, top = 0, drag = 0, trac = 0, rear = 0, peak = 0, slide = 0, bite = 0, spinK = 0;
    _ag.set(0, 0, 0);
    for (const w of w0) if (w.contact) {
      nC++; _ag.add(w.normal);
      const sp = A.surfaces[w.surface] || A.surfaces.gravel;
      maxG += sp.maxG; top += sp.top; drag += sp.drag; trac += sp.trac; rear += sp.rear; peak += sp.peak; slide += sp.slide; bite += sp.bite != null ? sp.bite : 1; spinK += sp.spin != null ? sp.spin : 1;
    }
    if (!this.surfS) { const s0 = A.surfaces.gravel; this.surfS = { maxG: s0.maxG, top: s0.top, drag: s0.drag, trac: s0.trac, rear: s0.rear, peak: s0.peak, slide: s0.slide, bite: 1, spin: 1 }; }
    const SS = this.surfS;
    if (nC) {
      const k = Math.min(1, dt * 10);
      SS.maxG += (maxG / nC - SS.maxG) * k; SS.top += (top / nC - SS.top) * k; SS.drag += (drag / nC - SS.drag) * k; SS.trac += (trac / nC - SS.trac) * k;
      SS.rear += (rear / nC - SS.rear) * k; SS.peak += (peak / nC - SS.peak) * k; SS.slide += (slide / nC - SS.slide) * k; SS.bite += (bite / nC - SS.bite) * k; SS.spin += (spinK / nC - SS.spin) * k;
      _ag.normalize();
    } else _ag.copy(up);
    const contact = nC >= 2 ? 1 : nC === 1 ? 0.5 : 0;
    this.groundS += (contact - this.groundS) * Math.min(1, dt * (contact > this.groundS ? 30 : 12));
    const ground = this.groundS; this.grounded = nC / 4;
    this.airTime = nC ? 0 : this.airTime + dt;
    const n = _ag;

    // --- Load on each axle, from the springs (smoothed): braking loads the front, a crest makes the car light
    const Nf0 = m * g * b / L, Nr0 = m * g * a / L;
    const kL = Math.min(1, dt * 20);
    this.loadF += ((w0[0].load + w0[1].load) / Nf0 - this.loadF) * kL;
    this.loadR += ((w0[2].load + w0[3].load) / Nr0 - this.loadR) * kL;
    // weight transfer between the axles, scaled by weightShift (total load unchanged)
    const tot = (this.loadF * Nf0 + this.loadR * Nr0) / (Nf0 + Nr0);
    const lf = clamp(tot + (this.loadF - tot) * A.weightShift, 0, 1.7), lr = clamp(tot + (this.loadR - tot) * A.weightShift, 0, 1.7);

    // Ground-plane frame: forward, right and left of the car; speed along and across
    const fG = _af.copy(fwd).addScaledVector(n, -fwd.dot(n)).normalize();
    const rG = _ar.crossVectors(fG, n);
    const lG = _aL.copy(rG).negate();
    const vF = this.vel.dot(fG), vL = this.vel.dot(rG), speed = Math.hypot(vF, vL);
    // slide angle: + = the car is moving to its right, i.e. its nose points left of where it is going
    const beta = speed > 0.5 ? Math.atan2(vL, Math.max(Math.abs(vF), 1.5)) * (vF >= 0 ? 1 : -1) : 0;
    this.beta = beta;
    const r = this.angVel.dot(n);                                       // rotation, + = turning left

    // --- Steering input, smoothed so a key press feels like turning a wheel (same on every surface)
    const sTarget = inp.steer;
    let sRate;
    if (sTarget !== 0 && this.steerIn !== 0 && Math.sign(sTarget) !== Math.sign(this.steerIn)) sRate = A.steerReverse;
    else if (Math.abs(sTarget) < Math.abs(this.steerIn)) sRate = A.steerReturn;
    else sRate = A.steerAttackSlow + (A.steerAttackFast - A.steerAttackSlow) * clamp(speed / A.steerFastSpeed, 0, 1);
    this.steerIn += clamp(sTarget - this.steerIn, -sRate * dt, sRate * dt);
    const sc = -this.steerIn;                                           // + = left (same sign as rotation)
    // how long the steering has been held to one side (s); letting go or switching sides starts it again.
    // Keys count once the wheel is nearly wound on; part steering (phone tilt) from half lock
    const side = Math.abs(this.steerIn) > (Math.abs(inp.steer) >= 1 ? 0.9 : 0.5) ? Math.sign(sc) : 0;
    this.keyHeld = side !== 0 && side === this.keySide ? this.keyHeld + dt : 0; this.keySide = side;

    // --- Axle velocities and grip limits
    const v = Math.max(speed, 0.5);
    const vx = Math.max(Math.abs(vF), 3);
    const vy = -vL;                                                     // + = moving to the car's left
    const travF = Math.atan2(vy + r * a, vx), travR = Math.atan2(vy - r * b, vx);
    const muF = SS.maxG * CAR.grip;
    // the rear's looseness fades in with speed: at a crawl both axles grip the same
    const loose = smoothstep(clamp((speed - slideFrom) / (slideFull - slideFrom), 0, 1));
    // drift memory: a handbrake pull or a brake tap while steering (at speed) loosens the rear and lets the slide
    // grow bigger for this corner. It fades after drift.release s of neutral steering, on countersteer, or when the slide ends.
    const brakeTap = inp.brake > 0.3 && !(this.prevBrakeKey > 0.3) && Math.abs(this.steerIn) > 0.5 && Math.abs(beta) < D.tapMaxDeg * D2R;   // not in a slide that is already big
    this.prevBrakeKey = inp.brake;
    if (nC >= 2 && speed > D.minSpeed && Math.abs(this.steerIn) > 0.35 && (inp.handbrake || brakeTap)) { this.driftBoost = 1; this.driftNeutral = 0; this.driftSide = Math.sign(sc); }
    this.kickS = inp.handbrake || brakeTap ? 0 : this.kickS + dt;      // time since the last handbrake pull or brake tap
    if (this.driftBoost > 0) {
      this.driftNeutral = Math.abs(this.steerIn) < 0.15 || sc * this.driftSide < -0.3 ? this.driftNeutral + dt : 0;
      if (this.driftNeutral > D.release || speed < D.minSpeed - 3 || (!inp.handbrake && Math.abs(beta) < D.off * D2R && this.betaRate * beta <= 0)) this.driftBoost = Math.max(0, this.driftBoost - dt * 4);
    }
    const boost = this.driftBoost * (inp.brake > 0.3 ? 0 : 1);   // a deliberate drift works once the brake is off (braking already loads the rear up)
    // a car's own slideCatch calms slides from steering alone; a deliberate drift (handbrake pull or brake tap) swings like the others
    const catchNow = slideCatch + (A.slideCatch - slideCatch) * boost;
    // a car's slideBite (CONFIG.cars) comes in once a key has been held biteAfter s (over biteRamp s), or at once in a deliberate drift.
    // Part steering (phone tilt) gets a share of it that grows from half to full lock, so tilting further deepens the drift smoothly
    const biteK = 1 + (slideBite - 1) * SS.bite * smoothstep(clamp((Math.abs(this.steerIn) - 0.5) / 0.45, 0, 1)) * Math.max(boost, smoothstep(clamp((this.keyHeld - pc('biteAfter', 0)) / pc('biteRamp', 0.01), 0, 1)));
    const rearRatio = (1 + (SS.rear * (CAR.rear || 1) - 1) * loose) * (1 - D.looser * boost);
    const muR = muF * rearRatio;
    let capF = muF * Nf0 * lf, capR = muR * Nr0 * lr, capRfull = muF * Math.max(1, rearRatio) * Nr0 * lr;
    // --- Engine, gears and wheelspin (Car.drivetrain): picks the gear, sets the revs and the wheelspin, gives the push along the nose
    const rearShare = clamp(A.rearDrive * (CAR.rearDrive || 1), 0, 1);
    const topV = A.topSpeed * SS.top * CAR.top;
    // (the push fades by the speed along the nose; the top-speed limit below uses the car's real speed, so a slide can't pass top speed)
    const vRun = vF > 0 ? speed : 0;
    // (drift memory: the loosened rear has less grip for driving too (drift.spinLoose), so the gas spins it up and keeps a deliberate drift going)
    // drift gear: on a loose surface (trac under gearbox.looseTrac) at speed with the steering held or the car sliding, the automatic
    // picks the gear that keeps the revs in the drift band (gearbox.driftLow–driftHigh), so the gas always has wheelspin to give
    const looseSurf = clamp((A.gearbox.looseTrac - SS.trac) / 0.08, 0, 1);
    const driftGear = looseSurf > 0.5 && SS.spin > 0.8 && loose > 0.3 && (Math.abs(this.steerIn) > 0.5 || Math.abs(beta) / D2R > A.gearbox.slideDeg);
    const aEng = this.drivetrain(dt, inp, throttle, vF, Math.abs(beta) / D2R, SS.trac * CAR.grip, Nf0 * Math.max(lf, 0.5), Nr0 * Math.max(lr, 0.5) * (1 - D.spinLoose * boost), rearShare, CAR, driftGear, speed);
    let aDrive = 0;
    if (this.gear > 0) aDrive = aEng * Math.max(0, 1 - Math.pow(Math.max(0, vF) / topV, A.topFade));
    else aDrive = -throttle * A.accel * 0.6 * Math.max(0, 1 - Math.max(0, -vF) / A.reverseTop);
    // engine braking off the gas: stronger at high revs (in a lower gear)
    const aLift = this.gear > 0 && throttle === 0 && vF > 3 ? A.liftDecel * clamp(this.rpm / 4500, 0.5, 1.5) : 0;
    // fast corners hold a smaller drift (fastHold): the full angle up to fastHold.from m/s, fastHold.share of it from fastHold.to m/s,
    // so fast S-bends can swing from one side to the other in time
    const fastK = 1 - (1 - A.fastHold.share) * smoothstep(clamp((speed - A.fastHold.from) / (A.fastHold.to - A.fastHold.from), 0, 1));
    const holdFull = fastK * Math.min(Math.max(4 * D2R, A.slideHold * SS.slide * D2R * CAR.drift) + D.holdExtra * D2R * CAR.drift * boost, (A.guard.from - 6) * D2R);
    // part steering (phone tilt): the slide settles at that share of the full hold angle, so a small tilt is a small slide.
    // Keys are always 0 or full, so this never changes keyboard driving.
    const part = Math.abs(inp.steer) > 0 && Math.abs(inp.steer) < 1 ? Math.abs(inp.steer) : 1;
    const holdA = part < 1 ? Math.max(4 * D2R, holdFull * Math.pow(part, A.partHold)) : holdFull;
    // Wheelspin (owner 2026-12-09: the gas, the revs and the gear control the drift). w = how hard the driven wheels spin, 0 (gripping)
    // to 1 (spinning wheelspin.full × the road speed or more); fades in with speed like the looseness (no slides at a crawl).
    // A spinning tyre has little side grip left (below), and the key stops adding rotation at holdA × (holdBase + (1 − holdBase) × w):
    // gas off = the wheels grip, the slide stays small and lifting tucks the nose in; more wheelspin = a wider slide, up to holdA
    const WS = A.wheelspin, sFull = Math.max(WS.fullMin, pc('spinFull', WS.full) * Math.abs(vF)), holdBase = pc('holdBase', WS.holdBase);
    // ...and never more than the gas lately allows (gasW: the gas smoothed over wheelspin.gasLag s, full effect from wheelspin.gasFull):
    // lifting calms the tail within a few tenths in any gear, and a quick blip of gas in a low gear is a small kick, not a full slide
    this.gasW += ((this.gear > 0 ? throttle : 0) - this.gasW) * Math.min(1, dt / WS.gasLag);
    const gasCap = smoothstep(clamp(this.gasW / WS.gasFull, 0, 1));
    const wSpin = gasCap * smoothstep(clamp(this.spinR * SS.spin * loose / sFull, 0, 1)), wSpinF = smoothstep(clamp(this.spinF * SS.spin * loose / sFull, 0, 1));
    // (a deliberate drift, drift memory above, keeps the full angle while it lasts: the gas then keeps it going)
    const holdKey = Math.max(4 * D2R, holdA * (holdBase + (1 - holdBase) * Math.max(wSpin, boost)));
    // right after a handbrake pull or brake tap overHold below doesn't fight the swing
    const liftOK = smoothstep(clamp((this.kickS - A.gasKick) / A.gasKick, 0, 1));
    // the drive and its wheelspin eat rear grip (power slide) up to about the hold angle; past it, they just drive the car forwards
    const powerFade = clamp(1 - (Math.abs(beta) - holdKey * 0.8) / (holdKey * 0.4), 0, 1);
    // the drive force the rear tyres hold uses up part of their grip (friction circle), and wheelspin takes most of the rest
    // (wheelspin.side × w): a spinning tyre's grip goes into spinning, not into holding the car sideways
    const used = A.powerSlide * this.driveR * powerFade + A.brakeSlide * brake * A.brakeDecel * A.brakeRear * m + aLift * m * 0.5;   // engine braking: half of it at the rear
    // ...but only while a key turns the car the way it is sliding (or into a turn). Steering against the slide (catching it) or no key:
    // the spinning tyres keep their side grip, so a countersteer or letting go always straightens the car, full gas or not (rule 1)
    const withKey = Math.sign(sc) * (beta + clamp(this.betaRate, -3, 3) * catchNow) / D2R;
    const spinGate = clamp(Math.abs(this.steerIn) / 0.5, 0, 1) * clamp((withKey + WS.gateDeg) / (2 * WS.gateDeg), 0, 1);
    const circle = Math.sqrt(Math.max(0.04, 1 - (used / Math.max(capR, 1)) ** 2)) * (1 - WS.side * Math.max(wSpin, boost * gasCap) * powerFade * spinGate);   // a deliberate kick (drift memory) counts as full wheelspin once the gas is back on
    // the rear's own side grip (which holds the tail) shrinks with the drive and the wheelspin: the tail swings out. Part of what they
    // take stays in the carried grip below (powerCarry), so in a power slide the tyres still pull the car round towards the nose
    capR *= circle; capRfull *= circle + (1 - circle) * A.powerCarry * loose;
    capF *= 1 - WS.side * WS.front * wSpinF;                          // all-wheel drive: front wheelspin pushes the nose wide
    if (inp.handbrake) capR *= A.handbrakeGrip;
    const peakF = SS.peak * D2R, peakR = SS.peak * D2R * 1.1;           // the rears peak a little later: they let go progressively

    // --- Front wheel angle. Low speed: plain lock. At speed: the key asks for front slip; as the car rotates
    //     towards the key the request shrinks to nothing at holdA (slideHold × surface slide × car drift), so the slide settles below it
    const kGeo = 1 / ((A.minRadius + A.radiusGrow * v) / (CAR.turn || 1));
    const lockLow = Math.atan(L * kGeo);
    const sf = clamp((vF - A.steerFrom) / (A.steerFull - A.steerFrom), 0, 1);
    this.betaRate += ((beta - this.prevBeta) / dt - this.betaRate) * Math.min(1, dt * 30); this.prevBeta = beta;
    // + = already rotated towards the key (looking slideCatch s ahead, so a fast swing is caught early)
    const into = (beta + clamp(this.betaRate, -3, 3) * catchNow) * Math.sign(sc);
    const aim = into > 0 ? clamp(1 - into / holdKey, -0.6, 1) : 1;      // past the hold angle the key even countersteers a little
    const deltaHigh = travF * A.selfAlign + sc * peakF * A.frontAim * (aim > 0 ? Math.min(1, biteK * aim) : aim);
    const maxLock = 0.62;                                              // rad (35°): the wheels' real lock
    const delta = clamp(sc * lockLow * (1 - sf) + deltaHigh * sf, -maxLock, maxLock);

    // --- Tyre forces (left = +): rise to the peak, then ease down to a sliding grip
    const tyre = (alpha, pk, fall) => {
      const x = Math.abs(alpha) / pk;
      const f = x < 1 ? x * (2 - x) : A.slideGrip + (1 - A.slideGrip) * Math.exp(-(x - 1) * fall);
      return -Math.sign(alpha) * f;
    };
    const alphaF = travF - delta, alphaR = travR;
    let Ff = capF * tyre(alphaF, peakF, A.falloff.front), Fr = capR * tyre(alphaR, peakR, A.falloff.rear);
    // past the hold angle the key asks the fronts to countersteer (aim < 0). Where the wheels' lock can't reach that (a big slide, or
    // weight thrown forward by a lift), they at least stop pulling the nose further in (fully by aim = -overHold). Not right after a
    // handbrake pull or brake tap (liftOK): there the swing is wanted
    if (aim < 0 && Ff * sc > 0) Ff *= 1 - (1 - clamp(1 + aim / A.overHold, 0, 1)) * liftOK;
    // slide carry: the grip the rear lost to looseness (and most of what the drive and the wheelspin took, powerCarry) is handed
    // back as a side force at the centre of mass. The tail still swings out (no turning push from it), but the car keeps
    // cornering in a slide, pulled round towards its nose. It scrubs speed like the tyres do (below).
    let Fc = A.slideCarry * (capRfull * tyre(alphaR, peakR, 0) - Fr * (inp.handbrake ? 1 / A.handbrakeGrip : 1));
    if (Fc * Fr < 0) Fc = 0;
    // ...and so is the front grip a held key gives up to hold the slide (aim < 1), so a held slide corners like gripping
    if (aim < 1 && sc !== 0) { const full = capF * tyre(-sc * peakF * A.frontAim, peakF, A.falloff.front); if (full * Ff >= 0 && Math.abs(full) > Math.abs(Ff)) Fc += A.slideCarry * (full - Ff); }
    // never push harder than would cancel the axle's sideways slip in a couple of steps (stable at low speed)
    const mEf = 1 / (1 / m + a * a / Iy), mEr = 1 / (1 / m + b * b / Iy);
    Ff = clamp(Ff, -mEf * vx * Math.abs(Math.tan(alphaF)) / dt * 0.5, mEf * vx * Math.abs(Math.tan(alphaF)) / dt * 0.5);
    Fr = clamp(Fr, -mEr * vx * Math.abs(Math.tan(alphaR)) / dt * 0.5, mEr * vx * Math.abs(Math.tan(alphaR)) / dt * 0.5);
    const wv = vF > 0 ? clamp((speed - 1.5) / 3, 0, 1) : 0;            // 0 = walking pace / reversing: plain wheel steering
    Ff *= wv; Fr *= wv; Fc *= wv;
    this.dbg.gripUse = Math.max(Math.abs(Ff) / Math.max(capF, 1), Math.abs(Fr) / Math.max(capR, 1)); this.dbg.wSpin = wSpin; this.dbg.holdKey = holdKey / D2R;
    this.dbg.traction = capR / Math.max(1, muR * Nr0 * lr);

    // --- Rotation helpers: settle (no key: bring the car back in line), spin guard, air, walking pace
    const travel = speed > 0.5 ? _aT.copy(this.vel).addScaledVector(n, -this.vel.dot(n)).normalize() : _aT.copy(fG);
    const left = _aD.crossVectors(n, travel);
    const pathRate = speed > 2 ? (this.force.dot(left) / m - g * left.y + (Ff + Fr + Fc) * Math.cos(beta) / m) / v : 0;
    const rel = r - pathRate;                                          // how fast the slide angle is changing (+ = nose going left)
    let yawAcc = 0;
    if (wv > 0 && nC) {
      const neutral = 1 - clamp(Math.abs(this.steerIn) / 0.3, 0, 1);
      yawAcc += -A.settle * neutral * (rel + beta * 3) * wv;
      // catch: as a slide swings back through straight, brake the swing (strongest near 0°) so it doesn't pendulum
      if (rel * beta < 0 || Math.abs(beta) < 3 * D2R) yawAcc += -A.catchDamp * rel * (1 - clamp(Math.abs(beta) / (20 * D2R), 0, 1)) * wv;
      const over = clamp((Math.abs(beta) - A.guard.from * D2R) / (A.guard.range * D2R), 0, 1);
      if (over > 0) {
        yawAcc += -Math.sign(beta) * A.guard.push * over;
        if (rel * beta > 0) yawAcc += -A.guard.damp * over * rel;
      }
    }
    const yawLow = sc * kGeo * vF;                                     // walking pace / reverse: wheels steer the car
    if (nC) yawAcc += clamp((yawLow - r) * 16, -26, 26) * (1 - wv);
    if (!nC && speed > 5) yawAcc += clamp((-beta * A.airAlign - r) * 3, -26, 26);    // in the air: line the nose up with the travel
    this.dbg.yawT = pathRate; this.dbg.yawNow = r;
    this.torque.addScaledVector(n, Iy * yawAcc);

    // --- Drift state (for HUD, sound, dust, replays): a big enough slide at speed
    const absB = Math.abs(beta) * 57.2958;
    if (!this.drift && nC >= 2 && speed > D.minSpeed && absB > D.on) { this.drift = true; this.driftDir = Math.sign(beta); }
    else if (this.drift && (absB < D.off || speed < D.minSpeed - 3)) this.drift = false;
    this.dbg.drift = this.drift;
    const drifting = this.drift;

    if (ground > 0.05) {
      // tyre side forces at each axle, at road level: they turn the car, bend its path and roll the body
      _aP.copy(this.pos).addScaledVector(fwd, a).addScaledVector(up, -0.35);
      _aF.copy(lG).multiplyScalar(Ff * ground); this.addForceAt(_aF, _aP);
      _aP.copy(this.pos).addScaledVector(fwd, -b).addScaledVector(up, -0.35);
      _aF.copy(lG).multiplyScalar(Fr * ground); this.addForceAt(_aF, _aP);
      // the carried grip pushes square to the direction of travel, bending the path towards where the nose points. It is
      // tyre grip too, so in a slide it scrubs speed like the tyres do (as if it leaned across the car); slideKeep hands back part of it
      const scrub = (Ff + Fr) * lG.dot(travel);                       // < 0 while sliding: the tyres pull against the travel
      const scrubC = Math.abs(Fc * lG.dot(travel));                   // what the carried grip would scrub if it leaned across the car
      _aP.copy(this.pos).addScaledVector(up, -0.35);
      _aF.copy(left).multiplyScalar(Fc * Math.sign(lG.dot(left) || 1) * ground);
      _aF.addScaledVector(travel, (Math.max(0, -scrub) * slideKeep - scrubC * (1 - slideKeep)) * ground);
      this.addForceAt(_aF, _aP);
      // engine along the nose (front and rear axle), so in a slide throttle drives the car round
      _aF.copy(fG).multiplyScalar(m * aDrive * (1 - rearShare) * ground * wv);
      _aP.copy(this.pos).addScaledVector(fwd, a).addScaledVector(up, -0.35); this.addForceAt(_aF, _aP);
      _aF.copy(fG).multiplyScalar(m * aDrive * rearShare * ground * wv);
      _aP.copy(this.pos).addScaledVector(fwd, -b).addScaledVector(up, -0.35); this.addForceAt(_aF, _aP);
      // brakes, engine braking, drag: along the direction of travel
      let ac = 0;
      const vAlong = this.vel.dot(travel);
      if (Math.abs(vAlong) > 0.4) ac -= Math.sign(vAlong) * (brake * A.brakeDecel + aLift);
      if (inp.handbrake && speed > 1) ac -= Math.sign(vAlong) * D.handbrakeDecel;
      ac -= vAlong * SS.drag + (vRun > topV ? (vRun - topV) * 0.5 : 0);
      // walking pace and reverse: the car rolls where it points
      const dir = _aV.copy(fG).multiplyScalar(1 - wv).addScaledVector(travel, wv);
      if (dir.lengthSq() > 1e-6) dir.normalize(); else dir.copy(fG);
      ac += aDrive * (1 - wv);
      let dvLow = -vL * (1 - Math.exp(-10 * dt)) * (1 - wv);
      if (speed < 0.6 && throttle === 0) { dvLow = -vL; ac = -vF / dt * 0.5; }           // parked: don't creep
      _aF.copy(dir).multiplyScalar(m * ac * ground).addScaledVector(rG, m * dvLow / dt * ground);
      _aP.copy(this.pos).addScaledVector(up, -0.35);                                     // below the centre of mass: body pitches and rolls
      this.addForceAt(_aF, _aP);
    } else {
      // in the air: a little lift for floaty jumps, and the car levels itself for a clean landing
      this.force.y += m * g * A.airFloat;
      _aF.crossVectors(up, _Yup);
      this.torque.addScaledVector(_aF, CONFIG.car.inertia.roll * A.airLevel);
      _aF.copy(this.angVel).addScaledVector(up, -this.angVel.dot(up));
      this.torque.addScaledVector(_aF, -CONFIG.car.inertia.roll * 2.5);
    }

    // wheels for the eye and ear (sound, HUD, dust): the driven wheels turn at road speed plus their wheelspin
    this.steer = clamp(delta, -0.6, 0.6) * -1;                        // + = right, as the wheel meshes expect
    for (const w of w0) {
      const ws = w.front ? this.spinF : this.spinR;
      w.omega = inp.handbrake && !w.front ? 0 : (vF + (this.gear > 0 ? ws : 0)) / R;
      w.vLong = vF;
      w.slipSpeed = w.contact ? (w.front ? vx * Math.abs(Math.sin(alphaF)) + ws : vx * Math.abs(Math.sin(alphaR)) + (inp.handbrake ? Math.abs(vF) * 0.5 : ws)) : 0;
    }
    this.dbg.spin = this.spinR * rearShare + this.spinF * (1 - rearShare);
  }

  /* ENGINE, GEARS AND WHEELSPIN (arcade path; docs/handling-revs.md says it in plain words).
     - Revs come from the driven wheels' speed, wheelspin included, so they flare when the wheels spin; the limiter caps them.
     - Torque at those revs (torqueAt, CONFIG.engine.torqueCurve) × gear × final drive × gas = force at the driven wheels
       (× CONFIG.arcade.power × car accel), split front / rear by the car's drive split (rearShare).
     - Each driven axle holds what its tyres can on this surface (trac = surface trac × car grip, × the load on that axle);
       the rest spins its wheels (CONFIG.arcade.wheelspin), never past the limiter.
     - Wheels spinning up to the redline stay there (the revs are pinned at the limiter). When the car itself reaches the limiter speed
       of its gear, the power cuts for a moment (wheelspin.cut): the wheelspin dies, the tyres bite, the car bounces off the limiter.
       A gear change cuts the power too (wheelspin.shiftCut).
     - Automatic (default): holds its gear through a slide, kicks down one gear when you floor it at low revs, changes up near the
       limiter on a straight and down when the revs fall (CONFIG.arcade.gearbox). Manual (pause menu, inp.manual): inp.shiftUp /
       inp.shiftDown, one gear per press; a change down that would over-rev is refused.
     Sets this.gear, this.rpm, this.spinR / spinF (m/s of wheelspin), this.revCut (limiter cutting), this.driveR (rear drive force
     the tyres hold, N). Returns the push along the nose in m/s² (before the top-speed fade). */
  drivetrain(dt, inp, throttle, vF, slideDeg, trac, Nf, Nr, rearShare, CAR, driftGear = false, spd = vF) {
    const E = CONFIG.engine, A = CONFIG.arcade, WS = A.wheelspin, GB = A.gearbox, G = E.gears, R = CONFIG.wheels.radius;
    const K = 60 / (2 * Math.PI * R);                                  // rpm per m/s of wheel speed, per unit of overall ratio
    const v = Math.max(0, vF), road = gr => v * G[gr - 1] * E.finalDrive * K;   // revs at this road speed in gear gr, no wheelspin
    const roadS = gr => Math.max(v, spd) * G[gr - 1] * E.finalDrive * K;     // the same from the car's whole speed (the drift gear: a big slide is not a slow car)
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.kickHold > 0) this.kickHold -= dt;
    // the gas pressed again after a real lift (off at least kickOff s, not feathering): the moment for a kick-down
    if (throttle < 0.5) { this.offS += dt; this.liftS = 0; } else { if (this.liftS === 0) this.offWas = this.offS; this.offS = 0; this.liftS += dt; }
    const lifted = this.liftS <= GB.kickLift && this.offWas >= GB.kickOff;
    this.gasAvg += (throttle - this.gasAvg) * Math.min(1, dt / GB.gasLag);   // how hard the gas has been pressed lately
    // --- gearbox (forward gears; reverse is picked in step())
    if (this.gear > G.length) this.gear = G.length;
    if (this.gear > 0 && this.shiftTimer <= 0) {
      const now = road(this.gear), shift = d => { this.gear += d; this.shiftTimer = WS.shiftCut; };
      if (inp.manual) {
        if (inp.shiftUp && this.gear < G.length) shift(1);
        else if (inp.shiftDown && this.gear > 1 && road(this.gear - 1) < E.redlineRpm - 200) shift(-1);
        else if (now > E.redlineRpm + 500 && this.gear < G.length) shift(1);         // over-rev guard (a rescue at speed in a low gear)
      } else {
        // in a slide it holds the gear (the revs flare with the wheelspin; that is no reason to change up) until the wheels have no room
        // left to spin: the revs on the limiter with the road speed alone past upPinned, or the road speed alone past upSlide
        // on a straight it changes up at shiftUpRpm with the gas down, earlier (upLight) on light gas, like a road car's automatic
        // drift gear (driftGear, loose surface + steering or sliding, gas on: never off the gas, the engine braking would swing the tail): changes down until the road speed alone gives driftLow revs (if the
        // lower gear stays under driftHigh) and never up before upSlide, so the gas always has wheelspin to give in the corner
        const sliding = slideDeg > GB.slideDeg || driftGear, pinned = this.rpm >= E.redlineRpm - 50 && now > GB.upPinned;
        const upAt = GB.upLight + (E.shiftUpRpm - GB.upLight) * smoothstep(clamp((this.gasAvg - 0.3) / 0.6, 0, 1));
        // past this gear's limiter on the road speed alone (a reset or rescue at speed): straight to the lowest gear that fits, in one change
        if (now > E.redlineRpm && this.gear < G.length) { let gr = this.gear; while (gr < G.length && road(gr) > GB.upSlide) gr++; shift(gr - this.gear); }
        else if (driftGear && throttle > 0.5 && this.gear > 2 && roadS(this.gear) < GB.driftLow && roadS(this.gear - 1) < GB.driftHigh) { shift(-1); this.kickHold = GB.kickHold; }
        else if (this.gear < G.length && (now > GB.upSlide || (pinned && !driftGear) || (!sliding && this.kickHold <= 0 && now > upAt))) shift(1);
        else if (this.gear > 1 && throttle > 0.9 && lifted && now < GB.kick && road(this.gear - 1) < GB.kickMax) { shift(-1); this.kickHold = GB.kickHold; }
        // down when the revs fall (the real revs, wheelspin included: a power slide keeps its gear); in a slide only when they are really low
        else if (this.gear > 1 && this.rpm < (sliding ? GB.downSlide : E.shiftDownRpm) && now < (sliding ? GB.downSlide : E.shiftDownRpm) && road(this.gear - 1) < E.shiftUpRpm - 400) shift(-1);
      }
    }
    // --- revs from the driven wheels (wheelspin included); pulling away, the clutch lets them rise with the gas
    const fwdGear = this.gear > 0, ratio = (fwdGear ? G[this.gear - 1] : E.reverseRatio) * E.finalDrive;
    const vLim = E.redlineRpm / (ratio * K), head = fwdGear ? Math.max(0, vLim - v) : 0;   // road speed at the limiter; wheelspin room before it
    let rpm = (Math.abs(vF) + rearShare * this.spinR + (1 - rearShare) * this.spinF) * ratio * K;
    rpm = Math.max(rpm, E.idleRpm + throttle * WS.launch * clamp(1 - Math.abs(vF) / 12, 0, 1));
    this.rpm = Math.min(rpm, E.redlineRpm);
    // the limiter. Wheels spinning up to it: the revs stay pinned at the redline (the engine bounces off it) and the wheels keep that
    // wheelspin. The car itself at the limiter speed of this gear: the power cuts for wheelspin.cut s, the tyres bite, the car bounces
    if (fwdGear && v >= vLim - 0.05) this.cutS = WS.cut; else if (this.cutS > 0) this.cutS -= dt;
    this.revCut = rpm >= E.redlineRpm - 50 && throttle > 0.05;        // for the sound: on the limiter
    // --- force at the driven wheels: torque at these revs × gear × final drive × gas
    const on = fwdGear && this.cutS <= 0 && this.shiftTimer <= 0;
    const Fw = on ? torqueAt(this.rpm) * throttle * ratio * E.efficiency / R * A.power * (CAR.accel || 1) : 0;
    // per axle: the tyres hold up to trac × load along the car; the rest spins the wheels (never past the limiter)
    const FrD = Fw * rearShare, FfD = Fw - FrD, TR = trac * Nr, TF = trac * Nf;
    // a tyre pulling along the car slips a little (up to wheelspin.peak × the road speed at its limit); past the limit it spins up fast
    const slipOf = (F, T) => { const u = F / Math.max(T, 1); return Math.min(head, u <= 1 ? WS.peak * v * u : WS.peak * v + WS.slip * (u - 1)); };
    const tR = slipOf(FrD, TR), tF = slipOf(FfD, TF);
    this.spinR += (tR - this.spinR) * Math.min(1, dt * (tR > this.spinR ? WS.up : WS.down));
    this.spinF += (tF - this.spinF) * Math.min(1, dt * (tF > this.spinF ? WS.up : WS.down));
    // never more stored wheelspin than wheelspin.store × full wheelspin, so a lift re-grips within a few tenths whatever the gear
    const sCap = WS.store * Math.max(WS.fullMin, WS.full * v);
    this.spinR = Math.min(this.spinR, sCap); this.spinF = Math.min(this.spinF, sCap);
    this.driveR = Math.min(FrD, TR);
    // the push: what the tyres hold, plus part of the rest (arcade: spinning tyres still drive the car forwards)
    return (Math.min(FrD, TR) + Math.min(FfD, TF) + WS.push * (Math.max(0, FrD - TR) + Math.max(0, FfD - TF))) / CONFIG.car.mass;
  }

  // Visual weight: body roll / pitch / heave from the accelerations the car really feels (drawn only).
  updateBodyPose(dt) {
    const B = CONFIG.arcade.body, V = this.vis;
    _aV.subVectors(this.vel, this.lastVel).divideScalar(dt);
    this.lastVel.copy(this.vel);
    if (!V.init) { V.init = true; return; }
    const aLeft = clamp(-_aV.dot(this.right), -25, 25), aFwd = clamp(_aV.dot(this.fwd), -25, 25), aUp = clamp(_aV.dot(this.up), -40, 40);
    const air = this.grounded === 0;
    const tR = air ? 0 : clamp(aLeft * B.roll, -B.maxRoll, B.maxRoll);
    const tP = air ? 0 : clamp(-aFwd * B.pitch, -B.maxPitch, B.maxPitch);
    const tH = air ? 0.02 : clamp(-aUp * B.heave, -B.maxHeave, B.maxHeave);
    const w = 2 * Math.PI * B.freq, z = B.damping;
    for (const [k, t] of [['roll', tR], ['pitch', tP], ['heave', tH]]) {
      const kv = k + 'V';
      V[kv] += (w * w * (t - V[k]) - 2 * z * w * V[kv]) * dt;
      V[k] += V[kv] * dt;
    }
  }

  // Wheel spin: drive torque in, brake + tyre reaction + rolling resistance out.
  // Solved semi-implicitly so stiff tyre forces don't make the wheel speed oscillate.
  integrateWheel(w, Tdrive, Tb, Fx, kSlip, rollF, dt) {
    const Iw = w.Ieff, R = CONFIG.wheels.radius, eps = 1.0;
    const th = Math.tanh(w.omega / eps);
    const Tbrk = Tb * th, dTbrk = Tb * (1 - th * th) / eps;
    const Troll = rollF * R * Math.tanh(w.omega * 2);
    const net = Tdrive - Tbrk - Fx * R - Troll - w.omega * 0.05;
    const prev = w.omega;
    w.omega += dt * net / (Iw + dt * (kSlip * R + dTbrk));
    if (Tb > 0 && prev !== 0 && Math.sign(w.omega) !== Math.sign(prev) && Math.abs(Tdrive) < Tb) w.omega = 0;
  }
}

