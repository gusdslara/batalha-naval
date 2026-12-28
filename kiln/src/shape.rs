//! Signed distances of the pieces a model is made of, and how they are pressed together.

use crate::noise::noise3;

pub type V3 = [f32; 3];

/// Floats per operation in the buffer written by `src/clay/shape.ts`.
pub const STRIDE: usize = 20;
/// Floats per part: cell, lump depth, lump spacing.
pub const PART: usize = 3;

#[derive(Clone, Copy, PartialEq)]
pub enum Mode {
    Add,
    Carve,
    /// Another clay smeared over the surface; the form stays.
    Stain,
}

pub struct Op {
    kind: u8,
    pub mode: Mode,
    /// A cut that dyes nothing around itself, a stain with a painted edge: for small, fine pieces.
    sharp: bool,
    k: f32,
    pub part: usize,
    pos: V3,
    /// Rows of the model-to-local rotation.
    rot: [V3; 3],
    p: [f32; 6],
    pub color: V3,
    /// Half extents in model axes, without the blend.
    pub half: V3,
    pub center: V3,
    radius: f32,
}

/// Outline of a letter as a distance field: rows of `w` samples, in units of the field's cells.
#[derive(Default)]
pub struct Stencil {
    pub w: usize,
    pub h: usize,
    pub d: Vec<f32>,
}

/// What an operation may read besides its own numbers.
#[derive(Default)]
pub struct Outlines {
    /// Outline of a letter.
    pub glyph: Stencil,
    /// Sheets of an island: signed distances in units, spread over the piece from edge to edge.
    pub sheets: Vec<Stencil>,
}

impl Stencil {
    /// Distance on a field that holds units, stretched over `2 hx` by `2 hz`.
    fn over(&self, x: f32, z: f32, hx: f32, hz: f32) -> f32 {
        if self.w < 2 || self.h < 2 {
            return 1.0e3;
        }
        let (cx, cz) = (x.clamp(-hx, hx), z.clamp(-hz, hz));
        let u = (cx + hx) / (2.0 * hx) * (self.w - 1) as f32;
        let v = (cz + hz) / (2.0 * hz) * (self.h - 1) as f32;
        self.at(u, v) + (x - cx).hypot(z - cz)
    }

    fn at(&self, u: f32, v: f32) -> f32 {
        if self.w < 2 || self.h < 2 {
            return 1.0e3;
        }
        let x = u.clamp(0.0, (self.w - 1) as f32);
        let y = v.clamp(0.0, (self.h - 1) as f32);
        let (i, j) = ((x as usize).min(self.w - 2), (y as usize).min(self.h - 2));
        let (fx, fy) = (x - i as f32, y - j as f32);
        let g = |a: usize, b: usize| self.d[(j + b) * self.w + i + a];
        let inside = (g(0, 0) * (1.0 - fx) + g(1, 0) * fx) * (1.0 - fy)
            + (g(0, 1) * (1.0 - fx) + g(1, 1) * fx) * fy;
        inside + (u - x).hypot(v - y)
    }
}

pub fn len(v: V3) -> f32 {
    (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt()
}
pub fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: V3, b: V3) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn round_rect(x: f32, z: f32, hx: f32, hz: f32, r: f32) -> f32 {
    let qx = x.abs() - hx + r;
    let qz = z.abs() - hz + r;
    qx.max(qz).min(0.0) + qx.max(0.0).hypot(qz.max(0.0)) - r
}

/// Flat outline `d` given a thickness, with a rounded edge.
fn extrude(d: f32, y: f32, half: f32, edge: f32) -> f32 {
    let wx = d + edge;
    let wy = y.abs() - half + edge;
    wx.max(wy).min(0.0) + wx.max(0.0).hypot(wy.max(0.0)) - edge
}

/// Outline of a boat seen from above, bow towards +x.
fn hull(x: f32, z: f32, a: f32, c: f32) -> f32 {
    let t = x / a;
    let z = z.abs();
    if t >= 1.0 {
        return (x - a).hypot(z);
    }
    let w = if t > 0.1 {
        let u = (t - 0.1) / 0.9;
        c * (1.0 - u * u).max(0.0).powf(0.78)
    } else {
        let u = ((0.1 - t) / 1.1).min(1.2);
        c * (1.0 - 0.34 * u * u)
    };
    ((z - w) * 0.82).max(-a - x)
}

fn star(x: f32, z: f32, points: f32, outer: f32, inner: f32) -> f32 {
    let an = std::f32::consts::PI / points;
    let r = x.hypot(z);
    let a = z.atan2(x).rem_euclid(2.0 * an);
    let a = if a > an { 2.0 * an - a } else { a };
    let (px, pz) = (r * a.cos(), r * a.sin());
    let (bx, bz) = (inner * an.cos(), inner * an.sin());
    let (ex, ez) = (bx - outer, bz);
    let (wx, wz) = (px - outer, pz);
    let t = ((wx * ex + wz * ez) / (ex * ex + ez * ez)).clamp(0.0, 1.0);
    let d = (wx - ex * t).hypot(wz - ez * t);
    if ex * wz - ez * wx > 0.0 { -d } else { d }
}

impl Op {
    pub fn read(f: &[f32]) -> Op {
        let q = [f[7], f[8], f[9], f[10]];
        let (x, y, z, w) = (q[0], q[1], q[2], q[3]);
        // Transposed on purpose: model to local.
        let rot = [
            [
                1.0 - 2.0 * (y * y + z * z),
                2.0 * (x * y + z * w),
                2.0 * (x * z - y * w),
            ],
            [
                2.0 * (x * y - z * w),
                1.0 - 2.0 * (x * x + z * z),
                2.0 * (y * z + x * w),
            ],
            [
                2.0 * (x * z + y * w),
                2.0 * (y * z - x * w),
                1.0 - 2.0 * (x * x + y * y),
            ],
        ];
        let p = [f[11], f[12], f[13], f[14], f[15], f[16]];
        let kind = f[0] as u8;
        let local = match kind {
            0 => [p[0], p[1], p[2]],
            1 => [p[0], p[1] + p[4].abs() + p[5].abs(), p[2]],
            2 => {
                let r = p[1].max(p[2]);
                [p[0] + r, r, r]
            }
            4 => [p[0] + p[1], p[1], p[2] + p[1]],
            5 => [p[1], p[3], p[1]],
            7 => [p[0] + p[1], p[1], p[2] + p[1]],
            10 => {
                let r = p[1].max(p[2]);
                [p[0] + r, p[0] + r, r]
            }
            11 => [p[0] * p[4].max(1.0), p[1], p[2] * p[5].max(1.0)],
            _ => [p[0], p[1], p[2]],
        };
        let mut half = [0.0; 3];
        for (axis, h) in half.iter_mut().enumerate() {
            *h = (0..3).map(|row| rot[row][axis].abs() * local[row]).sum();
        }
        Op {
            kind,
            mode: match f[1] as u8 {
                1 | 3 => Mode::Carve,
                2 | 4 => Mode::Stain,
                _ => Mode::Add,
            },
            sharp: f[1] as u8 >= 3,
            k: f[2],
            part: f[3] as usize,
            pos: [f[4], f[5], f[6]],
            rot,
            p,
            color: [f[17], f[18], f[19]],
            half,
            center: [f[4], f[5], f[6]],
            radius: len(local),
        }
    }

    /// Sheets are cut out of a larger island: only they follow the clip of the model.
    pub fn is_sheet(&self) -> bool {
        self.kind == 9
    }

    pub fn distance(&self, m: V3, outlines: &Outlines) -> f32 {
        let q = sub(m, self.pos);
        let l = [
            dot(self.rot[0], q),
            dot(self.rot[1], q),
            dot(self.rot[2], q),
        ];
        let [a, b, c, d, e, f] = self.p;
        match self.kind {
            0 => {
                let k0 = len([l[0] / a, l[1] / b, l[2] / c]);
                let k1 = len([l[0] / (a * a), l[1] / (b * b), l[2] / (c * c)]);
                if k1 < 1.0e-6 {
                    -a.min(b).min(c)
                } else {
                    k0 * (k0 - 1.0) / k1
                }
            }
            1 => {
                let bent = e != 0.0 || f != 0.0;
                let y = l[1] + e * (l[2] / c).powi(2) + f * (l[0] / a).powi(2);
                let q = [l[0].abs() - a + d, y.abs() - b + d, l[2].abs() - c + d];
                let out = len([q[0].max(0.0), q[1].max(0.0), q[2].max(0.0)])
                    + q[0].max(q[1]).max(q[2]).min(0.0)
                    - d;
                if bent { out * 0.85 } else { out }
            }
            2 => {
                let x = l[0].clamp(-a, a);
                let t = if a > 0.0 { (x + a) / (2.0 * a) } else { 0.0 };
                len([l[0] - x, l[1], l[2]]) - (b + (c - b) * t)
            }
            3 => extrude(round_rect(l[0], l[2], a, c, d), l[1], b, e),
            4 => round_rect(l[0], l[2], a, c, d).hypot(l[1]) - b,
            5 => extrude(star(l[0], l[2], a, b, c), l[1], d, e),
            // The sides lean out towards the deck.
            6 => extrude(
                hull(
                    l[0],
                    l[2],
                    a,
                    c * (0.86 + 0.14 * (l[1] / b).clamp(-1.0, 1.0)),
                ),
                l[1],
                b,
                e,
            ),
            7 => hull(l[0], l[2], a, c).hypot(l[1]) - b,
            // d = field cells per unit.
            8 => extrude(
                outlines.glyph.at((l[0] + a) * d, (l[2] + c) * d) / d,
                l[1],
                b,
                e,
            ),
            // e = which sheet, f = how much wider than its outline.
            9 => outlines.sheets.get(e as usize).map_or(1.0e3, |sheet| {
                extrude(sheet.over(l[0], l[2], a, c) - f, l[1], b, d)
            }),
            // A coil bent into an arc: a = half its length, d = the angle it turns through; the ends curl towards +y.
            10 => {
                if d.abs() < 1.0e-3 {
                    let x = l[0].clamp(-a, a);
                    let t = if a > 0.0 { (x + a) / (2.0 * a) } else { 0.0 };
                    return len([l[0] - x, l[1], l[2]]) - (b + (c - b) * t);
                }
                let radius = 2.0 * a / d.abs();
                let s = d.signum();
                let half = d.abs() * 0.5;
                let at = l[0].atan2(radius - s * l[1]).clamp(-half, half);
                let t = at / (2.0 * half) + 0.5;
                let near = [radius * at.sin(), s * radius * (1.0 - at.cos())];
                len([l[0] - near[0], l[1] - near[1], l[2]]) - (b + (c - b) * t)
            }
            // A rounded block that gets wider or narrower towards the top: e and f are its width and depth there, as shares of the bottom.
            11 => {
                let t = (l[1] / b).clamp(-1.0, 1.0) * 0.5 + 0.5;
                let (sx, sz) = (1.0 + (e - 1.0) * t, 1.0 + (f - 1.0) * t);
                let q = [
                    l[0].abs() - a * sx + d,
                    l[1].abs() - b + d,
                    l[2].abs() - c * sz + d,
                ];
                let out = len([q[0].max(0.0), q[1].max(0.0), q[2].max(0.0)])
                    + q[0].max(q[1]).max(q[2]).min(0.0)
                    - d;
                let lean = (a * (e - 1.0).abs()).max(c * (f - 1.0).abs()) / (2.0 * b);
                out / (1.0 + lean * lean).sqrt()
            }
            _ => 1.0e3,
        }
    }

    /// Paint laid on with a brush: its edge is a line, not a smear.
    pub fn is_brush(&self) -> bool {
        self.sharp && self.mode == Mode::Stain
    }

    /// Never larger than the distance.
    fn at_least(&self, m: V3) -> f32 {
        len(sub(m, self.center)) - self.radius * 1.02
    }
}

/// The clay of a set of pieces at a point, before lumps.
pub fn field<'a>(ops: impl Iterator<Item = &'a Op>, m: V3, outlines: &Outlines) -> f32 {
    let mut d = 1.0e3_f32;
    for op in ops {
        match op.mode {
            Mode::Add => {
                if op.at_least(m) > d + op.k {
                    continue;
                }
                let s = op.distance(m, outlines);
                let h = if op.k > 0.0 {
                    (op.k - (d - s).abs()).max(0.0) / op.k
                } else {
                    0.0
                };
                d = d.min(s) - h * h * op.k * 0.25;
            }
            Mode::Carve => {
                if op.at_least(m) > op.k - d {
                    continue;
                }
                let s = -op.distance(m, outlines);
                let h = if op.k > 0.0 {
                    (op.k - (d - s).abs()).max(0.0) / op.k
                } else {
                    0.0
                };
                d = d.max(s) + h * h * op.k * 0.25;
            }
            Mode::Stain => {}
        }
    }
    d
}

/// Distance to the edge of a stain or a brush stroke, a little unsteady as a hand is.
pub fn edge(op: &Op, m: V3, outlines: &Outlines, seed: u32, cell: f32) -> f32 {
    let fine = (cell * 2.0).min(1.0);
    let (fine, rough) = if op.sharp {
        (fine * 0.4, 0.3)
    } else {
        (fine, 1.5)
    };
    let wave = 6.0 * fine;
    op.distance(m, outlines)
        + rough * fine * noise3(m[0] / wave, m[1] / wave, m[2] / wave, seed ^ 91)
}

/// Which brush strokes cover a point: a bit for each of the first 64, in the order they were painted.
pub fn strokes(brushes: &[&Op], m: V3, outlines: &Outlines, seed: u32, cell: f32) -> u64 {
    let mut on = 0;
    for (i, op) in brushes.iter().take(64).enumerate() {
        if edge(op, m, outlines, seed, cell) < 0.0 {
            on |= 1 << i;
        }
    }
    on
}

/// Which clay shows at a surface point: seams between pieces stay crisp. `cell` is the size of the
/// mesh: on small, fine pieces a cut dyes less around itself. `painted` says which brush strokes
/// lie here (see `strokes`): a stroke covers or it does not.
pub fn color<'a>(
    ops: impl Iterator<Item = &'a Op>,
    m: V3,
    outlines: &Outlines,
    seed: u32,
    cell: f32,
    painted: u64,
) -> V3 {
    let mut brush = 0;
    let reach = (cell * 1.2).min(0.6);
    let fine = (cell * 2.0).min(1.0);
    let mut nearest = 1.0e3_f32;
    let mut out = [1.0, 1.0, 1.0];
    for op in ops {
        if op.is_brush() {
            let on = brush < 64 && painted >> brush & 1 == 1;
            brush += 1;
            if on {
                let t = op.k.clamp(0.0, 1.0);
                for i in 0..3 {
                    out[i] += (op.color[i] - out[i]) * t;
                }
            }
            continue;
        }
        let s = op.distance(m, outlines);
        match op.mode {
            Mode::Add => {
                if s < nearest {
                    nearest = s;
                    out = op.color;
                }
            }
            Mode::Carve => {
                if s < if op.sharp { reach * 0.25 } else { reach } {
                    out = op.color;
                }
            }
            Mode::Stain => {
                let ragged = edge(op, m, outlines, seed, cell);
                let t = (0.5 - ragged / (2.0 * fine)).clamp(0.0, 1.0) * op.k.clamp(0.0, 1.0);
                for i in 0..3 {
                    out[i] += (op.color[i] - out[i]) * t;
                }
            }
        }
    }
    out
}

pub fn lumps(m: V3, depth: f32, spacing: f32, seed: u32) -> f32 {
    if depth <= 0.0 {
        return 0.0;
    }
    let s = 1.0 / spacing;
    let t = 2.3 / spacing;
    depth
        * (0.75 * noise3(m[0] * s, m[1] * s, m[2] * s, seed)
            + 0.25 * noise3(m[0] * t, m[1] * t, m[2] * t, seed ^ 0x55))
}
