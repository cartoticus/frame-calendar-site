"use strict";
// Looping knot animations, ported from the frame app (ui/KnotView.kt, KnotShapes) so both draw the same.
// Each knot is the tag end travelling along a route in a 1000 x 600 box; z < 0 = passes behind the line.
const Knots = (() => {
  const D = Math.PI / 180;
  const pt = (x, y, z) => ({ x, y, z });

  class Route {
    constructor(x, y) { this.pts = [pt(x, y, 1)]; this.ends = []; }
    get last() { return this.pts[this.pts.length - 1]; }
    to(x, y, z = 1) {
      const a = this.last, n = Math.max(1, Math.trunc(Math.hypot(x - a.x, y - a.y) / 8));
      for (let k = 1; k <= n; k++) this.pts.push(pt(a.x + (x - a.x) * k / n, a.y + (y - a.y) * k / n, z));
      return this;
    }
    curve(cx, cy, x, y, z = 1) {
      const a = this.last, n = Math.max(2, Math.trunc((Math.hypot(cx - a.x, cy - a.y) + Math.hypot(x - cx, y - cy)) / 8));
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t;
        this.pts.push(pt(u * u * a.x + 2 * u * t * cx + t * t * x, u * u * a.y + 2 * u * t * cy + t * t * y, z));
      }
      return this;
    }
    wraps(x1, y, turns, amp = 42) {
      const x0 = this.last.x, n = Math.trunc(turns * 48);
      for (let k = 1; k <= n; k++) {
        const t = k / n, ang = 2 * Math.PI * turns * t;
        this.pts.push(pt(x0 + (x1 - x0) * t, y - amp * Math.cos(ang), Math.sin(ang) >= 0 ? 1 : -1));
      }
      return this;
    }
    circle(cx, cy, r, from, sweep, z = 1) {
      const n = Math.max(8, Math.trunc(Math.abs(sweep) * r / 8));
      for (let k = 1; k <= n; k++) { const a = from + sweep * k / n; this.pts.push(pt(cx + r * Math.cos(a), cy + r * Math.sin(a), z)); }
      return this;
    }
    step() { this.ends.push(this.pts.length - 1); return this; }
  }
  const S = (x0, y0, x1, y1, width = 9, second = false) => ({ x0, y0, x1, y1, width, second });
  const shape = (r, props, standing, ax, ay) => ({ points: r.pts, stepEnds: r.ends, props, standing, anchorX: ax, anchorY: ay, steps: r.ends.length + 1 });

  function get(id) {
    switch (id) {
      case "clinch": {
        const r = new Route(176, 300).to(100, 300, -1).step()
          .curve(40, 380, 210, 340).wraps(520, 300, 5).step()
          .curve(560, 210, 360, 220).curve(200, 220, 196, 270).to(196, 340, -1).step()
          .curve(220, 420, 300, 330).curve(360, 260, 330, 190).to(330, 260, 1).to(330, 300, -1).step();
        return shape(r, [{ eye: [140, 300, 36] }], [S(176, 300, 1000, 300)], 140, 300);
      }
      case "palomar": {
        const r = new Route(176, 290).to(40, 290, -1).curve(0, 300, 40, 314).to(176, 314, -1).to(520, 314).step()
          .curve(560, 200, 420, 220).curve(330, 240, 360, 330, -1).curve(400, 420, 300, 380).to(260, 300).step()
          .curve(160, 120, 20, 200).curve(-40, 300, 20, 420).curve(160, 470, 250, 340).step();
        return shape(r, [{ eye: [140, 300, 36] }], [S(176, 290, 1000, 290)], 160, 300);
      }
      case "uni": {
        const r = new Route(176, 300).to(100, 300, -1).curve(40, 340, 140, 345).to(560, 345).step()
          .curve(660, 345, 640, 230).curve(600, 150, 480, 190).curve(400, 220, 460, 320).step()
          .wraps(220, 322, 5, 56).step();
        return shape(r, [{ eye: [140, 300, 36] }], [S(176, 300, 1000, 300)], 160, 320);
      }
      case "doubleuni": {
        const r = new Route(700, 290).to(300, 290).step()
          .curve(200, 290, 230, 200).curve(300, 140, 380, 220).wraps(620, 300, 4, 50).step()
          .curve(760, 330, 720, 420).curve(640, 480, 600, 380).wraps(380, 300, 4, 50).step();
        return shape(r, [], [S(0, 310, 700, 310), S(300, 290, 1000, 290, 9, true)], 500, 300);
      }
      case "surgeon": {
        const r = new Route(1000, 300).to(500, 300).step()
          .curve(300, 300, 330, 200).circle(420, 230, 90, 200 * D, 300 * D).step()
          .circle(420, 300, 70, 160 * D, -340 * D, -1).circle(420, 300, 55, 180 * D, -340 * D).to(700, 330).step();
        return shape(r, [], [S(0, 310, 500, 310, 9, true)], 420, 300);
      }
      case "blood": {
        const r = new Route(300, 300).to(500, 300).step()
          .curve(560, 260, 560, 300).wraps(800, 300, 5).step()
          .curve(840, 200, 640, 230).curve(520, 250, 500, 300).to(500, 330, -1).step()
          .to(470, 360).curve(440, 380, 430, 300).wraps(200, 300, 5).step()
          .curve(160, 420, 360, 380).curve(480, 350, 500, 270, -1).to(510, 240).step();
        return shape(r, [], [S(0, 300, 520, 300, 9, true), S(480, 300, 1000, 300)], 500, 300);
      }
      case "loop": {
        const r = new Route(760, 300).curve(700, 180, 640, 300, -1).curve(600, 400, 560, 300).to(500, 300).step()
          .to(176, 300).to(100, 300, -1).step()
          .curve(40, 360, 200, 360).curve(520, 360, 620, 330).curve(680, 280, 600, 250).step()
          .curve(560, 240, 560, 300).wraps(860, 300, 4).step()
          .curve(900, 200, 700, 230).to(650, 300, -1).step();
        return shape(r, [{ eye: [140, 300, 36] }], [S(760, 300, 1000, 300)], 600, 300);
      }
      case "perfection": {
        const r = new Route(1000, 300).to(500, 300).circle(500, 210, 90, 90 * D, 330 * D).step()
          .circle(420, 230, 90, 40 * D, 320 * D).step()
          .curve(520, 330, 480, 210, -1).to(470, 120).step()
          .curve(400, 0, 300, 140).curve(260, 260, 420, 300).step();
        return shape(r, [], [], 460, 260);
      }
      case "nail": {
        const r = new Route(1000, 330).to(300, 330).step()
          .curve(220, 330, 260, 260).wraps(700, 300, 5, 60).step()
          .curve(760, 300, 720, 300, -1).to(260, 300, -1).to(200, 300).step();
        return shape(r, [{ tube: [240, 760, 300] }], [S(0, 280, 800, 280, 20, true)], 480, 300);
      }
      case "arbor": {
        const r = new Route(1000, 380).to(200, 380).step()
          .circle(200, 300, 80, 90 * D, 180 * D, -1).to(420, 220).curve(500, 300, 440, 400).curve(380, 420, 400, 340).to(500, 330).step()
          .curve(600, 330, 580, 270).curve(540, 230, 520, 300, -1).to(620, 300).step();
        return shape(r, [{ spool: [200, 300, 80] }], [], 260, 330);
      }
      case "snell": {
        const r = new Route(1000, 300).to(770, 300).to(730, 300, -1).to(500, 312).step()
          .curve(400, 330, 430, 420).curve(500, 480, 560, 420).step()
          .wraps(720, 306, 7, 30).step();
        return shape(r, [{ hook: [750, 300] }], [], 650, 306);
      }
      default: return get("clinch");
    }
  }

  /** [index of last point to draw, tightness 0..1] for progress 0..steps. */
  function progressPoint(k, progress) {
    const drawn = k.stepEnds.length;
    if (progress >= drawn) return [k.points.length - 1, Math.min(1, Math.max(0, progress - drawn))];
    const i = Math.trunc(progress), start = i === 0 ? 0 : k.stepEnds[i - 1], end = k.stepEnds[i];
    return [Math.trunc(start + (end - start) * (progress - i)), 0];
  }

  const STEP_SECONDS = 2.4, HOLD_SECONDS = 2.5;
  const LINE = "rgb(250,214,90)", SECOND = "rgb(120,200,255)", PROP = "rgb(170,176,188)";

  /** A looping player on a canvas. onStep(i) fires when the shown step changes. */
  class Player {
    constructor(canvas, back) {
      this.c = canvas; this.back = back; this.speed = 1; this.playing = true;
      this.k = null; this.progress = 0; this.hold = 0; this.last = 0; this.shown = -1; this.onStep = null;
      this.frame = this.frame.bind(this);
      requestAnimationFrame(this.frame);
    }
    show(id) { this.k = get(id); this.progress = 0; this.hold = 0; this.last = 0; this.shown = -1; this.playing = true; }
    get steps() { return this.k ? this.k.steps : 0; }
    get step() { return Math.max(0, Math.min(Math.trunc(this.progress), this.steps - 1)); }
    goTo(i) { this.progress = Math.max(0, Math.min(i, this.steps - 1)) + 1 - 0.001; this.hold = 0; this.playing = false; }
    frame(now) {
      requestAnimationFrame(this.frame);
      const k = this.k; if (!k) return;
      if (this.playing) {
        if (this.last) {
          const dt = Math.min(0.1, (now - this.last) / 1000);
          if (this.hold > 0) { this.hold -= dt * this.speed; if (this.hold <= 0) this.progress = 0; }
          else { this.progress += dt * this.speed / STEP_SECONDS; if (this.progress >= k.steps) { this.progress = k.steps; this.hold = HOLD_SECONDS; } }
        }
        this.last = now;
      } else this.last = 0;
      if (this.step !== this.shown) { this.shown = this.step; this.onStep && this.onStep(this.step); }
      this.draw();
    }
    draw() {
      const k = this.k, cv = this.c, dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const s = Math.min(w / 1000, h / 600);
      g.translate((w - 1000 * s) / 2, (h - 600 * s) / 2); g.scale(s, s);
      g.lineCap = "round"; g.lineJoin = "round";
      const [upTo, tight] = progressPoint(k, this.progress);
      for (const p of k.props) this.prop(g, p);
      const P = k.points;
      const px = i => k.anchorX + (P[i].x - k.anchorX) * (1 - 0.55 * tight);
      const py = i => k.anchorY + (P[i].y - k.anchorY) * (1 - 0.55 * tight);
      const stroke = (pathPts, color, halo) => {
        g.beginPath(); pathPts.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y));
        if (halo) { g.strokeStyle = this.back; g.lineWidth = 17; g.stroke(); }
        g.strokeStyle = color; g.lineWidth = 9; g.stroke();
      };
      const run = (front, color) => {
        let cur = null;
        for (let i = 1; i <= Math.min(upTo, P.length - 1); i++) {
          const on = front ? P[i].z >= 0 : P[i].z < 0;
          if (on) { if (!cur) cur = [[px(i - 1), py(i - 1)]]; cur.push([px(i), py(i)]); }
          else if (cur) { stroke(cur, color, front); cur = null; }
        }
        if (cur) stroke(cur, color, front);
      };
      run(false, "rgba(250,214,90,0.5)");
      for (const sl of k.standing) {
        g.beginPath(); g.moveTo(sl.x0, sl.y0); g.lineTo(sl.x1, sl.y1);
        g.strokeStyle = this.back; g.lineWidth = sl.width + 8; g.stroke();
        g.strokeStyle = sl.second ? SECOND : LINE; g.lineWidth = sl.width; g.stroke();
      }
      run(true, LINE);
      if (upTo >= 0 && upTo < P.length) { g.beginPath(); g.arc(px(upTo), py(upTo), 10, 0, 2 * Math.PI); g.fillStyle = LINE; g.fill(); }
    }
    prop(g, p) {
      g.strokeStyle = PROP; g.lineWidth = 10;
      if (p.eye) { const [x, y, r] = p.eye; g.beginPath(); g.ellipse(x, y, r * 0.7, r, 0, 0, 2 * Math.PI); g.stroke(); }
      if (p.hook) {
        const [x, y] = p.hook;
        g.beginPath(); g.ellipse(x, y, 20, 28, 0, 0, 2 * Math.PI); g.stroke();
        g.beginPath(); g.moveTo(x - 20, y); g.lineTo(x - 260, y); g.stroke();
        g.beginPath(); g.moveTo(x - 260, y); g.bezierCurveTo(x - 360, y, x - 360, y + 150, x - 260, y + 150); g.lineTo(x - 200, y + 110); g.stroke();
      }
      if (p.spool) { const [x, y, r] = p.spool; g.lineWidth = 14; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.25, 0, 2 * Math.PI); g.stroke(); }
      if (p.tube) {
        const [x0, x1, y] = p.tube;
        g.beginPath(); g.roundRect ? g.roundRect(x0, y - 12, x1 - x0, 24, 12) : g.rect(x0, y - 12, x1 - x0, 24);
        g.fillStyle = "rgba(170,176,188,0.4)"; g.fill(); g.lineWidth = 4; g.stroke();
      }
    }
  }
  return { get, Player };
})();
