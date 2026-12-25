/* =====================================================================
   BOX CRAFT — Self-hosted 3D WebGL & Canvas3D Engine (Zero Dependencies)
   Strict CSP friendly ('self'), DPR-aware, theme-reactive, touch & mouse
   ===================================================================== */
(function () {
  "use strict";

  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;

  function isDark() {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  // ---------- Small Math Helpers (Column-major mat4) ----------
  function vec3Norm(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
  function vec3Cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function mat4Identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  function mat4Mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }
  function mat4Translate(x, y, z) {
    const m = mat4Identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }
  function mat4Scale(sx, sy, sz) {
    const m = mat4Identity();
    m[0] = sx; m[5] = sy; m[10] = sz;
    return m;
  }
  function mat4RotateX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }
  function mat4RotateY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }
  function mat4RotateZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  function mat4TransformPoint(m, p) {
    return [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
  }
  function mat4TransformDir(m, v) {
    return vec3Norm(
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2]
    );
  }

  // ---------- Material Palette (Theme-reactive Electric Cyan + Obsidian + VIP Gold) ----------
  function getPalette() {
    const dark = isDark();
    return {
      // [r, g, b, shininess, specStrength, metalness]
      0: dark ? [0.10, 0.56, 0.94, 52, 0.90, 0.78] : [0.07, 0.44, 0.86, 54, 0.80, 0.68], // Electric Sapphire/Blue
      1: dark ? [0.80, 0.90, 0.98, 72, 0.95, 0.88] : [0.82, 0.88, 0.94, 68, 0.85, 0.82], // Polished Silver
      2: dark ? [0.05, 0.10, 0.19, 34, 0.50, 0.60] : [0.09, 0.15, 0.25, 36, 0.48, 0.55], // Midnight Obsidian Enamel
      3: dark ? [0.97, 0.74, 0.24, 66, 0.98, 0.90] : [0.88, 0.61, 0.12, 64, 0.92, 0.88], // Champagne Gold (VIP)
      4: dark ? [0.94, 0.98, 1.00, 46, 0.78, 0.36] : [0.96, 0.98, 1.00, 40, 0.68, 0.30], // Ice White Ribbon
      5: dark ? [0.14, 0.86, 0.96, 98, 1.00, 0.92] : [0.08, 0.72, 0.88, 88, 0.95, 0.86], // Electric Cyan Rim (#23D7F0)
      6: dark ? [1.00, 0.89, 0.54, 94, 1.00, 0.94] : [0.97, 0.80, 0.36, 88, 0.96, 0.90], // Bright Gold Specular
      bgHemiTop: dark ? [0.16, 0.36, 0.54] : [0.84, 0.93, 0.99],
      bgHemiBot: dark ? [0.04, 0.07, 0.13] : [0.58, 0.66, 0.78],
      keyCol: dark ? [1.0, 0.99, 0.97] : [1.0, 0.99, 0.97],
      fillCol: dark ? [0.22, 0.82, 0.96] : [0.44, 0.80, 0.98],
      rimCol: dark ? [0.14, 0.84, 0.94] : [0.12, 0.72, 0.92]
    };
  }

  // ---------- Procedural 3D Mesh Builder ----------
  class MeshBuilder {
    constructor() {
      this.pos = [];
      this.nrm = [];
      this.mat = [];
      this.stack = [mat4Identity()];
    }
    push(m) {
      const top = this.stack[this.stack.length - 1];
      this.stack.push(mat4Mul(top, m));
    }
    pop() {
      if (this.stack.length > 1) this.stack.pop();
    }
    _tri(a, b, c, matId, forcedNormal) {
      const m = this.stack[this.stack.length - 1];
      const pa = mat4TransformPoint(m, a);
      const pb = mat4TransformPoint(m, b);
      const pc = mat4TransformPoint(m, c);
      let n;
      if (forcedNormal) {
        n = mat4TransformDir(m, forcedNormal);
      } else {
        const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
        const e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
        const cr = vec3Cross(e1, e2);
        n = vec3Norm(cr[0], cr[1], cr[2]);
      }
      this.pos.push(
        pa[0], pa[1], pa[2],
        pb[0], pb[1], pb[2],
        pc[0], pc[1], pc[2]
      );
      this.nrm.push(
        n[0], n[1], n[2],
        n[0], n[1], n[2],
        n[0], n[1], n[2]
      );
      this.mat.push(matId, matId, matId);
    }
    _quad(a, b, c, d, matId, n) {
      this._tri(a, b, c, matId, n);
      this._tri(a, c, d, matId, n);
    }
    _quadSmooth(a, b, c, d, na, nb, nc, nd, matId) {
      const m = this.stack[this.stack.length - 1];
      const pa = mat4TransformPoint(m, a), pb = mat4TransformPoint(m, b);
      const pc = mat4TransformPoint(m, c), pd = mat4TransformPoint(m, d);
      const tna = mat4TransformDir(m, na), tnb = mat4TransformDir(m, nb);
      const tnc = mat4TransformDir(m, nc), tnd = mat4TransformDir(m, nd);
      this.pos.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], pc[0], pc[1], pc[2]);
      this.nrm.push(tna[0], tna[1], tna[2], tnb[0], tnb[1], tnb[2], tnc[0], tnc[1], tnc[2]);
      this.mat.push(matId, matId, matId);
      this.pos.push(pa[0], pa[1], pa[2], pc[0], pc[1], pc[2], pd[0], pd[1], pd[2]);
      this.nrm.push(tna[0], tna[1], tna[2], tnc[0], tnc[1], tnc[2], tnd[0], tnd[1], tnd[2]);
      this.mat.push(matId, matId, matId);
    }

    // Crisp box centered at origin
    addBox(w, h, d, matId) {
      const x = w / 2, y = h / 2, z = d / 2;
      this._quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], matId, [0, 0, 1]);
      this._quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], matId, [0, 0, -1]);
      this._quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], matId, [0, 1, 0]);
      this._quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], matId, [0, -1, 0]);
      this._quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], matId, [1, 0, 0]);
      this._quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], matId, [-1, 0, 0]);
    }

    // Extruded beveled box for hardware-grade specular edges
    addBeveledBox(w, h, d, b, matId) {
      const x = w / 2, y = h / 2, z = d / 2;
      const xi = Math.max(0.001, x - b);
      const yi = Math.max(0.001, y - b);
      const zi = Math.max(0.001, z - b);

      // 6 main flat faces
      this._quad([-xi, -yi, z], [xi, -yi, z], [xi, yi, z], [-xi, yi, z], matId, [0, 0, 1]);
      this._quad([xi, -yi, -z], [-xi, -yi, -z], [-xi, yi, -z], [xi, yi, -z], matId, [0, 0, -1]);
      this._quad([-xi, y, zi], [xi, y, zi], [xi, y, -zi], [-xi, y, -zi], matId, [0, 1, 0]);
      this._quad([-xi, -y, -zi], [xi, -y, -zi], [xi, -y, zi], [-xi, -y, zi], matId, [0, -1, 0]);
      this._quad([x, -yi, zi], [x, -yi, -zi], [x, yi, -zi], [x, yi, zi], matId, [1, 0, 0]);
      this._quad([-x, -yi, -zi], [-x, -yi, zi], [-x, yi, zi], [-x, yi, -zi], matId, [-1, 0, 0]);

      // 12 beveled edges
      this._quad([-xi, yi, z], [xi, yi, z], [xi, y, zi], [-xi, y, zi], matId);
      this._quad([xi, yi, -z], [-xi, yi, -z], [-xi, y, -zi], [xi, y, -zi], matId);
      this._quad([-xi, -y, zi], [xi, -y, zi], [xi, -yi, z], [-xi, -yi, z], matId);
      this._quad([xi, -y, -zi], [-xi, -y, -zi], [-xi, -yi, -z], [xi, -yi, -z], matId);

      this._quad([xi, -yi, z], [x, -yi, zi], [x, yi, zi], [xi, yi, z], matId);
      this._quad([-x, -yi, zi], [-xi, -yi, z], [-xi, yi, z], [-x, yi, zi], matId);
      this._quad([x, -yi, -zi], [xi, -yi, -z], [xi, yi, -z], [x, yi, -zi], matId);
      this._quad([-xi, -yi, -z], [-x, -yi, -zi], [-x, yi, -zi], [-xi, yi, -z], matId);

      this._quad([xi, y, zi], [x, yi, zi], [x, yi, -zi], [xi, y, -zi], matId);
      this._quad([-x, yi, zi], [-xi, y, zi], [-xi, y, -zi], [-x, yi, -zi], matId);
      this._quad([xi, -y, -zi], [x, -yi, -zi], [x, -yi, zi], [xi, -y, zi], matId);
      this._quad([-x, -yi, -zi], [-xi, -y, -zi], [-xi, -y, zi], [-x, -yi, zi], matId);

      // 8 corner bevel triangles
      this._tri([xi, yi, z], [x, yi, zi], [xi, y, zi], matId);
      this._tri([-xi, yi, z], [-xi, y, zi], [-x, yi, zi], matId);
      this._tri([xi, yi, -z], [xi, y, -zi], [x, yi, -zi], matId);
      this._tri([-xi, yi, -z], [-x, yi, -zi], [-xi, y, -zi], matId);
      this._tri([xi, -yi, z], [xi, -y, zi], [x, -yi, zi], matId);
      this._tri([-xi, -yi, z], [-x, -yi, zi], [-xi, -y, zi], matId);
      this._tri([xi, -yi, -z], [x, -yi, -zi], [xi, -y, -zi], matId);
      this._tri([-xi, -yi, -z], [-xi, -y, -zi], [-x, -yi, -zi], matId);
    }

    // Ring/Hollow cylinder along Z axis (for beveled coin rims & recessed faces)
    addRingZ(rIn, rOut, depth, segs, matId, smooth) {
      const hz = depth / 2;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * TAU;
        const a1 = ((i + 1) / segs) * TAU;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);

        // Front & back annulus
        this._quad(
          [c0 * rIn, s0 * rIn, hz], [c0 * rOut, s0 * rOut, hz],
          [c1 * rOut, s1 * rOut, hz], [c1 * rIn, s1 * rIn, hz], matId, [0, 0, 1]
        );
        this._quad(
          [c1 * rIn, s1 * rIn, -hz], [c1 * rOut, s1 * rOut, -hz],
          [c0 * rOut, s0 * rOut, -hz], [c0 * rIn, s0 * rIn, -hz], matId, [0, 0, -1]
        );
        // Outer wall
        if (smooth) {
          this._quadSmooth(
            [c0 * rOut, s0 * rOut, hz], [c0 * rOut, s0 * rOut, -hz],
            [c1 * rOut, s1 * rOut, -hz], [c1 * rOut, s1 * rOut, hz],
            [c0, s0, 0], [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], matId
          );
        } else {
          this._quad(
            [c0 * rOut, s0 * rOut, hz], [c0 * rOut, s0 * rOut, -hz],
            [c1 * rOut, s1 * rOut, -hz], [c1 * rOut, s1 * rOut, hz], matId
          );
        }
        // Inner wall (if hollow)
        if (rIn > 0.001) {
          this._quad(
            [c1 * rIn, s1 * rIn, hz], [c1 * rIn, s1 * rIn, -hz],
            [c0 * rIn, s0 * rIn, -hz], [c0 * rIn, s0 * rIn, hz], matId
          );
        }
      }
    }

    // Solid cylinder along Z
    addDiscZ(r, depth, segs, matId, smooth) {
      const hz = depth / 2;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * TAU;
        const a1 = ((i + 1) / segs) * TAU;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        this._tri([0, 0, hz], [c0 * r, s0 * r, hz], [c1 * r, s1 * r, hz], matId, [0, 0, 1]);
        this._tri([0, 0, -hz], [c1 * r, s1 * r, -hz], [c0 * r, s0 * r, -hz], matId, [0, 0, -1]);
        if (smooth) {
          this._quadSmooth(
            [c0 * r, s0 * r, hz], [c0 * r, s0 * r, -hz],
            [c1 * r, s1 * r, -hz], [c1 * r, s1 * r, hz],
            [c0, s0, 0], [c0, s0, 0], [c1, s1, 0], [c1, s1, 0], matId
          );
        } else {
          this._quad(
            [c0 * r, s0 * r, hz], [c0 * r, s0 * r, -hz],
            [c1 * r, s1 * r, -hz], [c1 * r, s1 * r, hz], matId
          );
        }
      }
    }

    // Sleek torus halo ring in XY plane
    addTorus(R, r, segU, segV, matId) {
      for (let i = 0; i < segU; i++) {
        const u0 = (i / segU) * TAU;
        const u1 = ((i + 1) / segU) * TAU;
        const cu0 = Math.cos(u0), su0 = Math.sin(u0);
        const cu1 = Math.cos(u1), su1 = Math.sin(u1);
        for (let j = 0; j < segV; j++) {
          const v0 = (j / segV) * TAU;
          const v1 = ((j + 1) / segV) * TAU;
          const cv0 = Math.cos(v0), sv0 = Math.sin(v0);
          const cv1 = Math.cos(v1), sv1 = Math.sin(v1);

          const p00 = [(R + r * cv0) * cu0, (R + r * cv0) * su0, r * sv0];
          const p10 = [(R + r * cv0) * cu1, (R + r * cv0) * su1, r * sv0];
          const p11 = [(R + r * cv1) * cu1, (R + r * cv1) * su1, r * sv1];
          const p01 = [(R + r * cv1) * cu0, (R + r * cv1) * su0, r * sv1];

          const n00 = [cv0 * cu0, cv0 * su0, sv0];
          const n10 = [cv0 * cu1, cv0 * su1, sv0];
          const n11 = [cv1 * cu1, cv1 * su1, sv1];
          const n01 = [cv1 * cu0, cv1 * su0, sv1];

          this._quadSmooth(p00, p10, p11, p01, n00, n10, n11, n01, matId);
        }
      }
    }

    // Faceted diamond / loot shard (CCW outward winding)
    addGem(r, h, segs, matId) {
      const top = [0, h, 0];
      const bot = [0, -h, 0];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * TAU;
        const a1 = ((i + 1) / segs) * TAU;
        const p0 = [Math.cos(a0) * r, 0, Math.sin(a0) * r];
        const p1 = [Math.cos(a1) * r, 0, Math.sin(a1) * r];
        this._tri(p1, p0, top, matId);
        this._tri(p0, p1, bot, matId);
      }
    }

    // Signature BOX CRAFT "B" Emblem (crisp, bold, unmistakable faceted B matching logo.png)
    addBEmblem(scale, depth, matId) {
      const s = scale;
      this.push(mat4Scale(s, s, 1));
      // Thick left vertical spine
      this.push(mat4Translate(-0.24, 0, 0));
      this.addBeveledBox(0.20, 0.88, depth, 0.025, matId);
      this.pop();
      // Left top & bottom serifs
      this.push(mat4Translate(-0.34, 0.37, 0));
      this.addBeveledBox(0.14, 0.14, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(-0.34, -0.37, 0));
      this.addBeveledBox(0.14, 0.14, depth, 0.02, matId);
      this.pop();
      // Top & bottom double vertical ticks (signature B currency marks)
      this.push(mat4Translate(-0.10, 0.54, 0));
      this.addBeveledBox(0.12, 0.22, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(0.11, 0.54, 0));
      this.addBeveledBox(0.12, 0.22, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(-0.10, -0.54, 0));
      this.addBeveledBox(0.12, 0.22, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(0.11, -0.54, 0));
      this.addBeveledBox(0.12, 0.22, depth, 0.02, matId);
      this.pop();
      // Three bold horizontal crossbars (top, middle, bottom)
      this.push(mat4Translate(0.03, 0.37, 0));
      this.addBeveledBox(0.52, 0.15, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(0.06, 0.02, 0));
      this.addBeveledBox(0.56, 0.14, depth, 0.02, matId);
      this.pop();
      this.push(mat4Translate(0.05, -0.37, 0));
      this.addBeveledBox(0.56, 0.15, depth, 0.02, matId);
      this.pop();
      // Right outer walls enclosing clear upper & lower bowls
      this.push(mat4Translate(0.27, 0.20, 0));
      this.push(mat4RotateZ(-0.10));
      this.addBeveledBox(0.16, 0.32, depth, 0.02, matId);
      this.pop(); this.pop();
      this.push(mat4Translate(0.31, -0.18, 0));
      this.push(mat4RotateZ(0.10));
      this.addBeveledBox(0.17, 0.36, depth, 0.02, matId);
      this.pop(); this.pop();

      this.pop();
    }

    // Complete layered metallic BOX CRAFT Coin
    addCoin(r, thickness, opts) {
      const mOuter = opts.outer ?? 0;
      const mFace = opts.face ?? 2;
      const mEmblem = opts.emblem ?? 5;
      const mEdge = opts.edge ?? 1;
      const segs = opts.segs ?? 40;

      // Inner dark enamel core
      this.addDiscZ(r * 0.92, thickness * 0.72, segs, mFace, true);
      // Raised outer metallic rim ring
      this.addRingZ(r * 0.80, r, thickness, segs, mOuter, false);
      // Subtle bright bevel edge ring
      this.addRingZ(r * 0.74, r * 0.81, thickness * 0.88, segs, mEdge, true);
      // Outer milled gear notches (for real machined-coin look!)
      const notches = 24;
      for (let i = 0; i < notches; i++) {
        const a = (i / notches) * TAU;
        this.push(mat4RotateZ(a));
        this.push(mat4Translate(r * 0.995, 0, 0));
        this.addBox(0.03 * r, 0.055 * r, thickness * 0.84, mEdge);
        this.pop(); this.pop();
      }
      // Sculpted "B" Emblem cleanly protruding on BOTH front and back faces
      this.push(mat4Translate(0, 0, thickness * 0.45));
      this.addBEmblem(r * 0.90, thickness * 0.30, mEmblem);
      this.pop();

      this.push(mat4RotateY(Math.PI));
      this.push(mat4Translate(0, 0, thickness * 0.45));
      this.addBEmblem(r * 0.90, thickness * 0.30, mEmblem);
      this.pop(); this.pop();
    }

    // Sculpted 3D Gift Crate with lid, satin cross-ribbons, and multi-loop bow
    addGiftBox(size, opts) {
      const mBody = opts.body ?? 0;
      const mLid = opts.lid ?? 2;
      const mRibbon = opts.ribbon ?? 4;
      const mBow = opts.bow ?? 5;
      const b = size * 0.05;

      // Base body
      this.push(mat4Translate(0, -size * 0.08, 0));
      this.addBeveledBox(size, size * 0.82, size, b, mBody);
      // Vertical satin ribbons around body
      this.addBeveledBox(size * 1.03, size * 0.83, size * 0.19, b * 0.35, mRibbon);
      this.addBeveledBox(size * 0.19, size * 0.83, size * 1.03, b * 0.35, mRibbon);
      this.pop();

      // Overhanging beveled lid
      this.push(mat4Translate(0, size * 0.40, 0));
      this.addBeveledBox(size * 1.09, size * 0.24, size * 1.09, b * 0.85, mLid);
      // Cross ribbon over lid
      this.addBeveledBox(size * 1.12, size * 0.26, size * 0.20, b * 0.35, mRibbon);
      this.addBeveledBox(size * 0.20, size * 0.26, size * 1.12, b * 0.35, mRibbon);
      this.pop();

      // Bow knot center
      this.push(mat4Translate(0, size * 0.56, 0));
      this.addBeveledBox(size * 0.18, size * 0.13, size * 0.18, b * 0.45, mBow);
      // 4 sculpted bow loops
      for (let i = 0; i < 4; i++) {
        this.push(mat4RotateY((i * Math.PI) / 2 + Math.PI / 4));
        this.push(mat4Translate(size * 0.21, size * 0.08, 0));
        this.push(mat4RotateZ(0.42));
        this.addBeveledBox(size * 0.34, size * 0.12, size * 0.16, b * 0.4, mBow);
        this.pop(); this.pop(); this.pop();
      }
      this.pop();
    }

    build() {
      return {
        positions: new Float32Array(this.pos),
        normals: new Float32Array(this.nrm),
        materials: new Float32Array(this.mat),
        count: this.mat.length
      };
    }
  }

  // ---------- Scene Presets ----------
  function buildPreset(name, opts) {
    const withRing = !opts || opts.rings !== false;
    const m = new MeshBuilder();

    if (name === "coin" || name === "800") {
      m.push(mat4RotateY(-0.22));
      m.push(mat4RotateX(0.08));
      m.addCoin(0.95, 0.22, { outer: 0, face: 2, emblem: 5, edge: 1, segs: 44 });
      m.pop(); m.pop();

      if (withRing) {
        // Sleek orbital ring (WebGL z-buffer only for pixel-perfect occlusion)
        m.push(mat4RotateX(1.22));
        m.push(mat4RotateY(0.32));
        m.addTorus(1.48, 0.032, 56, 12, 1);
        m.pop(); m.pop();
      }

      if (name === "coin") {
        // Floating loot shards + mini gift cube
        m.push(mat4Translate(1.26, 0.62, 0.24));
        m.push(mat4RotateY(0.6)); m.push(mat4RotateX(0.4));
        m.addGem(0.16, 0.26, 6, 5);
        m.pop(); m.pop(); m.pop();

        m.push(mat4Translate(-1.28, -0.45, 0.25));
        m.push(mat4RotateY(-0.5)); m.push(mat4RotateZ(0.35));
        m.addGiftBox(0.32, { body: 0, lid: 2, ribbon: 4, bow: 3 });
        m.pop(); m.pop(); m.pop();

        m.push(mat4Translate(-1.05, 0.85, -0.35));
        m.push(mat4RotateZ(0.4));
        m.addGem(0.11, 0.18, 6, 3);
        m.pop(); m.pop();
      }
    } else if (name === "2400") {
      // Twin dynamic coins side-by-side + bright cobalt halo
      m.push(mat4Translate(-0.46, 0.10, 0.22));
      m.push(mat4RotateY(-0.28));
      m.addCoin(0.70, 0.17, { outer: 0, face: 2, emblem: 5, edge: 1, segs: 40 });
      m.pop(); m.pop();

      m.push(mat4Translate(0.46, -0.10, -0.22));
      m.push(mat4RotateY(0.28)); m.push(mat4RotateX(-0.14));
      m.addCoin(0.70, 0.17, { outer: 1, face: 2, emblem: 5, edge: 5, segs: 40 });
      m.pop(); m.pop(); m.pop();

      if (withRing) {
        m.push(mat4RotateX(1.26));
        m.push(mat4RotateY(-0.28));
        m.addTorus(1.50, 0.030, 56, 12, 5);
        m.pop(); m.pop();
      }
    } else if (name === "gift" || name === "4500") {
      // Sculpted Gift Crate + hovering B-Coin
      m.push(mat4Translate(0, -0.12, 0));
      m.push(mat4RotateY(-0.38));
      m.addGiftBox(1.08, { body: 0, lid: 2, ribbon: 4, bow: 5 });
      m.pop(); m.pop();

      // Orbiting B-Coins
      m.push(mat4Translate(0.95, 0.56, 0.34));
      m.push(mat4RotateY(-0.4)); m.push(mat4RotateZ(-0.2));
      m.addCoin(0.38, 0.10, { outer: 1, face: 2, emblem: 5, edge: 0, segs: 32 });
      m.pop(); m.pop(); m.pop();

      m.push(mat4Translate(-0.98, 0.35, -0.22));
      m.push(mat4RotateY(0.55));
      m.addGem(0.15, 0.25, 6, 3);
      m.pop(); m.pop();

      if (withRing) {
        m.push(mat4RotateX(1.32));
        m.push(mat4RotateY(0.24));
        m.addTorus(1.44, 0.026, 56, 12, 1);
        m.pop(); m.pop();
      }
    } else if (name === "9000") {
      // VIP Gold Gift Box + Twin Gold Coins
      m.push(mat4Translate(-0.24, -0.18, 0.08));
      m.push(mat4RotateY(-0.42));
      m.addGiftBox(0.96, { body: 2, lid: 3, ribbon: 6, bow: 3 });
      m.pop(); m.pop();

      m.push(mat4Translate(0.72, -0.28, -0.15));
      m.push(mat4RotateX(Math.PI / 2));
      m.addCoin(0.46, 0.14, { outer: 3, face: 2, emblem: 6, edge: 6, segs: 36 });
      m.pop(); m.pop();

      m.push(mat4Translate(0.68, -0.09, -0.12));
      m.push(mat4RotateX(Math.PI / 2)); m.push(mat4RotateZ(0.3));
      m.addCoin(0.46, 0.14, { outer: 3, face: 2, emblem: 6, edge: 6, segs: 36 });
      m.pop(); m.pop(); m.pop();

      m.push(mat4Translate(0.72, 0.56, 0.24));
      m.push(mat4RotateY(-0.3));
      m.addCoin(0.36, 0.10, { outer: 3, face: 2, emblem: 6, edge: 6, segs: 32 });
      m.pop(); m.pop();

      if (withRing) {
        m.push(mat4RotateX(1.26));
        m.push(mat4RotateY(-0.25));
        m.addTorus(1.48, 0.032, 56, 12, 3);
        m.pop(); m.pop();
      }
    } else if (name === "vault" || name === "12500") {
      // Collector's Gold Vault: Sculpted Coin Stack + Crowned Gold Coin + Obsidian Gift Box
      m.push(mat4Translate(0.34, -0.16, 0.08));
      m.push(mat4RotateY(-0.34));
      m.addGiftBox(0.86, { body: 2, lid: 3, ribbon: 6, bow: 5 });
      m.pop(); m.pop();

      const coinHeights = [-0.52, -0.35, -0.18, -0.01];
      coinHeights.forEach((cy, idx) => {
        m.push(mat4Translate(-0.62 + (idx % 2) * 0.05, cy, 0.16 - idx * 0.04));
        m.push(mat4RotateX(Math.PI / 2));
        m.push(mat4RotateZ(idx * 0.45));
        m.addCoin(0.44, 0.13, { outer: 3, face: 2, emblem: 6, edge: 6, segs: 34 });
        m.pop(); m.pop(); m.pop();
      });

      // Hero hovering Gold B-Coin
      m.push(mat4Translate(-0.52, 0.58, 0.28));
      m.push(mat4RotateY(-0.28)); m.push(mat4RotateX(0.12));
      m.addCoin(0.42, 0.12, { outer: 3, face: 2, emblem: 6, edge: 6, segs: 36 });
      m.pop(); m.pop(); m.pop();

      // Floating gold crystals
      m.push(mat4Translate(1.05, 0.62, -0.15));
      m.addGem(0.14, 0.24, 6, 6);
      m.pop();

      if (withRing) {
        m.push(mat4RotateX(1.2));
        m.push(mat4RotateY(0.3));
        m.addTorus(1.52, 0.032, 56, 12, 3);
        m.pop(); m.pop();
      }
    }

    return m.build();
  }

  // ---------- WebGL Shaders ----------
  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNrm;
    attribute float aMat;
    uniform mat4 uProj;
    uniform mat4 uModelView;
    varying vec3 vNrm;
    varying vec3 vViewPos;
    varying float vMat;
    void main() {
      vec4 mv = uModelView * vec4(aPos, 1.0);
      vViewPos = -mv.xyz;
      vNrm = mat3(uModelView[0].xyz, uModelView[1].xyz, uModelView[2].xyz) * aNrm;
      vMat = aMat;
      gl_Position = uProj * mv;
    }
  `;

  const FS_SRC = `
    precision mediump float;
    varying vec3 vNrm;
    varying vec3 vViewPos;
    varying float vMat;
    uniform vec3 uColors[7];
    uniform vec3 uProps[7]; // x=shininess, y=spec, z=metalness
    uniform vec3 uHemiTop;
    uniform vec3 uHemiBot;
    uniform vec3 uKeyCol;
    uniform vec3 uFillCol;
    uniform vec3 uRimCol;

    void main() {
      int idx = int(vMat + 0.5);
      vec3 baseCol = uColors[0];
      vec3 props = uProps[0];
      if (idx == 1) { baseCol = uColors[1]; props = uProps[1]; }
      else if (idx == 2) { baseCol = uColors[2]; props = uProps[2]; }
      else if (idx == 3) { baseCol = uColors[3]; props = uProps[3]; }
      else if (idx == 4) { baseCol = uColors[4]; props = uProps[4]; }
      else if (idx == 5) { baseCol = uColors[5]; props = uProps[5]; }
      else if (idx == 6) { baseCol = uColors[6]; props = uProps[6]; }

      vec3 N = normalize(vNrm);
      vec3 V = normalize(vViewPos);

      // Studio 3-point lighting
      vec3 Lkey = normalize(vec3(0.65, 0.78, 0.85));
      vec3 Lfill = normalize(vec3(-0.82, 0.25, 0.55));
      vec3 Lrim = normalize(vec3(-0.35, 0.58, -0.82));

      float diffKey = max(dot(N, Lkey), 0.0);
      float diffFill = max(dot(N, Lfill), 0.0);
      float diffRim = max(dot(N, Lrim), 0.0);

      // Blinn-Phong specular
      vec3 Hkey = normalize(Lkey + V);
      float specKey = pow(max(dot(N, Hkey), 0.0), props.x) * props.y;
      vec3 Hfill = normalize(Lfill + V);
      float specFill = pow(max(dot(N, Hfill), 0.0), props.x * 0.6) * props.y * 0.35;

      // Crisp Fresnel rim for metallic pop
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

      // Hemisphere studio bounce
      vec3 hemi = mix(uHemiBot, uHemiTop, N.y * 0.5 + 0.5);

      vec3 specTint = mix(vec3(1.0), baseCol * 1.15 + 0.15, props.z * 0.6);
      vec3 col = baseCol * (hemi * 0.62 + uKeyCol * diffKey * 0.86 + uFillCol * diffFill * 0.36);
      col += specTint * (uKeyCol * specKey + uFillCol * specFill);
      col += uRimCol * fresnel * (0.28 + props.z * 0.34) * (0.45 + diffRim * 0.55);

      // Slight soft tone-mapping & gamma polish
      col = col / (col + vec3(0.65)) * 1.48;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn("Shader error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  // ---------- Interactive WebGL Stage ----------
  function createWebGLStage(container, initialPreset, opts) {
    const isMini = !!(opts && opts.mini);
    const withRings = opts && typeof opts.rings === "boolean" ? opts.rings : !isMini;
    const initPhase = (opts && typeof opts.phase === "number") ? opts.phase : 0;

    const canvas = document.createElement("canvas");
    canvas.className = "scene3d-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "high-performance" })
      || canvas.getContext("experimental-webgl", { alpha: true, antialias: true });

    if (!gl) {
      // Fallback to Canvas 2D software 3D renderer
      container.removeChild(canvas);
      return createSoftware3DStage(container, initialPreset, !isMini);
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) {
      container.removeChild(canvas);
      return createSoftware3DStage(container, initialPreset, true);
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      container.removeChild(canvas);
      return createSoftware3DStage(container, initialPreset, true);
    }

    gl.useProgram(prog);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const loc = {
      aPos: gl.getAttribLocation(prog, "aPos"),
      aNrm: gl.getAttribLocation(prog, "aNrm"),
      aMat: gl.getAttribLocation(prog, "aMat"),
      uProj: gl.getUniformLocation(prog, "uProj"),
      uMV: gl.getUniformLocation(prog, "uModelView"),
      uHemiTop: gl.getUniformLocation(prog, "uHemiTop"),
      uHemiBot: gl.getUniformLocation(prog, "uHemiBot"),
      uKeyCol: gl.getUniformLocation(prog, "uKeyCol"),
      uFillCol: gl.getUniformLocation(prog, "uFillCol"),
      uRimCol: gl.getUniformLocation(prog, "uRimCol"),
      uColors: [],
      uProps: []
    };
    for (let i = 0; i < 7; i++) {
      loc.uColors.push(gl.getUniformLocation(prog, `uColors[${i}]`));
      loc.uProps.push(gl.getUniformLocation(prog, `uProps[${i}]`));
    }

    const bufPos = gl.createBuffer();
    const bufNrm = gl.createBuffer();
    const bufMat = gl.createBuffer();

    const meshCache = {};
    let currentVerts = 0;

    function loadPreset(name) {
      const key = `${name}:${withRings ? 1 : 0}`;
      if (!meshCache[key]) meshCache[key] = buildPreset(name, { rings: withRings });
      const mesh = meshCache[key];
      gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufNrm);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufMat);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.materials, gl.STATIC_DRAW);
      currentVerts = mesh.count;
    }

    loadPreset(initialPreset);

    function applyPalette() {
      const p = getPalette();
      for (let i = 0; i < 7; i++) {
        const m = p[i];
        gl.uniform3f(loc.uColors[i], m[0], m[1], m[2]);
        gl.uniform3f(loc.uProps[i], m[3], m[4], m[5]);
      }
      gl.uniform3fv(loc.uHemiTop, p.bgHemiTop);
      gl.uniform3fv(loc.uHemiBot, p.bgHemiBot);
      gl.uniform3fv(loc.uKeyCol, p.keyCol);
      gl.uniform3fv(loc.uFillCol, p.fillCol);
      gl.uniform3fv(loc.uRimCol, p.rimCol);
    }

    // State & smooth interactive physics
    let rotX = isMini ? 0.22 : 0.24;
    let rotY = -0.35 + initPhase;
    let velX = 0;
    let velY = 0;
    let hoverX = 0;
    let hoverY = 0;
    let cardHovered = false;
    let dragging = false;
    let dragMoved = false;
    let lastPX = 0;
    let lastPY = 0;
    let lastInteract = -10000;
    let scaleAnim = 0.88;
    let pulseScale = 0;
    let width = 1, height = 1;
    let visible = true;
    let rafId = null;

    if (isMini) {
      const parentCard = container.closest(".pkg");
      if (parentCard) {
        parentCard.addEventListener("pointerenter", () => { cardHovered = true; });
        parentCard.addEventListener("pointerleave", () => { cardHovered = false; });
      }
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener("resize", resize);

    // Pointer interaction (drag to orbit, hover tilt, click spin impulse, dblclick reset)
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragMoved = false;
      lastPX = e.clientX;
      lastPY = e.clientY;
      lastInteract = performance.now();
      canvas.classList.add("is-dragging");
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    canvas.addEventListener("pointermove", (e) => {
      const rect = canvas.getBoundingClientRect();
      hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      hoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (!dragging) return;
      const dx = e.clientX - lastPX;
      const dy = e.clientY - lastPY;
      if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true;
      lastPX = e.clientX;
      lastPY = e.clientY;
      rotY += dx * 0.011;
      rotX += dy * 0.009;
      rotX = Math.max(-1.05, Math.min(1.05, rotX));
      velY = dx * 0.0018;
      velX = dy * 0.0014;
      lastInteract = performance.now();
      if (REDUCED_MOTION) drawFrame(performance.now());
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      canvas.classList.remove("is-dragging");
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      if (!dragMoved) {
        // Click spin impulse!
        velY += 0.095;
        pulseScale = 0.09;
        lastInteract = performance.now();
      }
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("pointerleave", () => { hoverX = 0; hoverY = 0; });
    canvas.addEventListener("dblclick", () => {
      rotX = 0.24;
      rotY = -0.35;
      velX = 0;
      velY = 0;
      pulseScale = 0.07;
      if (REDUCED_MOTION) drawFrame(performance.now());
    });

    function drawFrame(now) {
      const t = now * 0.001;
      if (!dragging) {
        rotY += velY;
        rotX += velX;
        velY *= 0.94;
        velX *= 0.94;
        if (!REDUCED_MOTION && now - lastInteract > 2200) {
          rotY += cardHovered ? 0.022 : (isMini ? 0.0085 : 0.0055);
          // Gentle return toward neutral X angle
          rotX += ((isMini ? 0.22 : 0.20) - rotX) * 0.01;
        }
        rotX = Math.max(-1.05, Math.min(1.05, rotX));
      }

      const targetScale = cardHovered ? 1.07 : 1.0;
      scaleAnim += (targetScale - scaleAnim) * 0.14;
      pulseScale *= 0.88;
      const sc = scaleAnim + pulseScale;
      const bobY = REDUCED_MOTION ? 0 : Math.sin(t * 1.85 + initPhase) * (isMini ? 0.055 : 0.075);

      applyPalette();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const fov = isMini ? 0.56 : 0.68;
      const camZ = isMini ? -4.55 : -4.45;
      const proj = mat4Perspective(fov, width / height, 0.1, 30);
      let mv = mat4Translate(0, bobY - (isMini ? 0.02 : 0.03), camZ);
      mv = mat4Mul(mv, mat4RotateX(rotX + hoverY * 0.12));
      mv = mat4Mul(mv, mat4RotateY(rotY + hoverX * 0.18));
      mv = mat4Mul(mv, mat4Scale(sc, sc, sc));

      gl.uniformMatrix4fv(loc.uProj, false, proj);
      gl.uniformMatrix4fv(loc.uMV, false, mv);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufNrm);
      gl.enableVertexAttribArray(loc.aNrm);
      gl.vertexAttribPointer(loc.aNrm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufMat);
      gl.enableVertexAttribArray(loc.aMat);
      gl.vertexAttribPointer(loc.aMat, 1, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, currentVerts);
    }

    function loop(now) {
      if (!visible) { rafId = null; return; }
      drawFrame(now);
      if (!REDUCED_MOTION) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    }

    function ensureRunning() {
      if (REDUCED_MOTION) {
        drawFrame(performance.now());
      } else if (visible && rafId === null) {
        rafId = requestAnimationFrame(loop);
      }
    }

    // Pause when offscreen
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        ensureRunning();
      }, { threshold: 0.02 });
      io.observe(container);
    }

    // Re-render on theme toggle
    const mo = new MutationObserver(() => drawFrame(performance.now()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    ensureRunning();

    return {
      setPreset(name) {
        scaleAnim = 0.72;
        pulseScale = 0.08;
        velY = 0.14;
        loadPreset(name);
        ensureRunning();
      }
    };
  }

  // ---------- High-DPI Software 3D Canvas Renderer (for Package Cards & Fallback) ----------
  function shadeTri(n, matId, p) {
    const base = p[matId] || p[0];
    const lx = 0.56, ly = 0.68, lz = 0.72;
    const ln = Math.hypot(lx, ly, lz);
    const dot = Math.max(0, (n[0] * lx + n[1] * ly + n[2] * lz) / ln);
    const fill = Math.max(0, -n[0] * 0.7 + n[1] * 0.25 + n[2] * 0.5);
    const hx = lx / ln, hy = ly / ln, hz = (lz / ln + 1);
    const hn = Math.hypot(hx, hy, hz) || 1;
    const spec = Math.pow(Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hn), Math.min(36, base[3] * 0.55)) * base[4] * 0.85;
    const hemi = 0.34 + (n[1] * 0.5 + 0.5) * 0.28;
    const r = Math.min(255, Math.floor((base[0] * (hemi + dot * 0.92 + fill * 0.24) + spec * 0.88) * 255));
    const g = Math.min(255, Math.floor((base[1] * (hemi + dot * 0.92 + fill * 0.28) + spec * 0.90) * 255));
    const b = Math.min(255, Math.floor((base[2] * (hemi + dot * 0.92 + fill * 0.34) + spec * 0.96) * 255));
    return `rgb(${r},${g},${b})`;
  }

  function createSoftware3DStage(container, presetName, interactive) {
    const canvas = document.createElement("canvas");
    canvas.className = "scene3d-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const safePreset = String(presetName || "800");
    const mesh = buildPreset(safePreset, { rings: !!interactive });
    const triCount = mesh.count / 3;
    const pos = mesh.positions;
    const nrm = mesh.normals;
    const mat = mesh.materials;

    let rotX = 0.28;
    let rotY = -0.35 + Math.random() * 0.4;
    let hovered = false;
    let tiltX = 0, tiltY = 0;
    let width = 1, height = 1, dpr = 1;
    let visible = true;
    let rafId = null;

    function resize() {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    resize();
    window.addEventListener("resize", resize);

    const card = container.closest(".pkg") || container;
    card.addEventListener("pointerenter", () => { hovered = true; ensureRunning(); });
    card.addEventListener("pointerleave", () => { hovered = false; tiltX = 0; tiltY = 0; });
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      tiltX = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
      tiltY = ((e.clientY - r.top) / r.height - 0.5) * 0.35;
    });

    function drawFrame(now) {
      const t = now * 0.001;
      if (!REDUCED_MOTION) {
        rotY += hovered ? 0.024 : 0.0075;
      }
      const rx = rotX + tiltY;
      const ry = rotY + tiltX;
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);

      const scaleBase = Math.min(width, height) * (interactive ? 0.44 : 0.43);
      const bob = REDUCED_MOTION ? 0 : Math.sin(t * 2.1 + safePreset.length) * (height * 0.022);
      const ox = width * 0.5;
      const oy = height * 0.5 + bob;
      const camZ = 4.2;

      const palette = getPalette();
      const tris = [];

      for (let i = 0; i < triCount; i++) {
        const bi = i * 9;
        // Average vertex normal for clean faceted shading (Y then X, matching vertices)
        const nx0 = nrm[bi], ny0 = nrm[bi + 1], nz0 = nrm[bi + 2];
        const nxr = nx0 * cy + nz0 * sy;
        const nzr1 = -nx0 * sy + nz0 * cy;
        const nyr = ny0 * cx - nzr1 * sx;
        const nzr = ny0 * sx + nzr1 * cx;
        if (nzr <= -0.05) continue; // Back-face cull

        let zSum = 0;
        let zMax = -Infinity;
        const pts = [];
        for (let v = 0; v < 3; v++) {
          const x0 = pos[bi + v * 3];
          const y0 = pos[bi + v * 3 + 1];
          const z0 = pos[bi + v * 3 + 2];
          // Rotate Y then X (matching WebGL model view)
          const xr = x0 * cy + z0 * sy;
          const zr1 = -x0 * sy + z0 * cy;
          const yr = y0 * cx - zr1 * sx;
          const zr = y0 * sx + zr1 * cx;
          const persp = camZ / (camZ - zr);
          pts.push(ox + xr * scaleBase * persp, oy - yr * scaleBase * persp);
          zSum += zr;
          if (zr > zMax) zMax = zr;
        }
        tris.push({ z: (zSum / 3) * 0.72 + zMax * 0.28, pts, n: [nxr, nyr, nzr], m: Math.round(mat[i * 3]) });
      }

      tris.sort((a, b) => a.z - b.z);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < tris.length; i++) {
        const tr = tris[i];
        const color = shadeTri(tr.n, tr.m, palette);
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(tr.pts[0], tr.pts[1]);
        ctx.lineTo(tr.pts[2], tr.pts[3]);
        ctx.lineTo(tr.pts[4], tr.pts[5]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    function loop(now) {
      if (!visible) { rafId = null; return; }
      drawFrame(now);
      if (!REDUCED_MOTION) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    }

    function ensureRunning() {
      if (REDUCED_MOTION) {
        drawFrame(performance.now());
      } else if (visible && rafId === null) {
        rafId = requestAnimationFrame(loop);
      }
    }

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        ensureRunning();
      }, { threshold: 0.05 });
      io.observe(container);
    }

    const mo = new MutationObserver(() => drawFrame(performance.now()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    ensureRunning();
    return { setPreset() {} };
  }

  // ---------- Initialize All 3D Elements ----------
  document.addEventListener("DOMContentLoaded", () => {
    // 1. Hero Interactive WebGL Stage
    const heroMount = document.getElementById("hero3d");
    if (heroMount) {
      const stage = createWebGLStage(heroMount, "coin");
      const switchers = document.querySelectorAll("[data-model-preset]");
      switchers.forEach((btn) => {
        btn.addEventListener("click", () => {
          const preset = btn.dataset.modelPreset;
          switchers.forEach((b) => {
            const active = b === btn;
            b.classList.toggle("active", active);
            b.setAttribute("aria-pressed", String(active));
          });
          stage.setPreset(preset);
        });
      });
    }

    // 2. Package Page Big Interactive WebGL Stage
    const pkgMount = document.getElementById("pkg3d");
    if (pkgMount) {
      const vb = new URLSearchParams(window.location.search).get("vb") || "2400";
      const valid = ["800", "2400", "4500", "9000", "12500"];
      const preset = valid.includes(vb) ? vb : "2400";
      createWebGLStage(pkgMount, preset);
    }

    // 3. Package Card Mini Real-Time 3D Previews (True WebGL GPU z-buffer — crisp & zero sorting bugs!)
    document.querySelectorAll("[data-card-3d]").forEach((el, idx) => {
      const preset = el.getAttribute("data-card-3d");
      if (preset) {
        createWebGLStage(el, preset, { mini: true, rings: false, phase: idx * 0.55 });
      }
    });
  });
})();
