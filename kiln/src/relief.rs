//! Flat clay for the interface: an outline swells into a rounded, lit piece. Same lamp as the scene.

use crate::noise::tiled2;

pub struct Relief {
    pub color: [f32; 3],
    /// Radius of the rounded edge, in pixels.
    pub edge: f32,
    /// Depth of the skin (prints and presses) in pixels, and size of its tile.
    pub skin: f32,
    pub tile: f32,
    pub shift: [f32; 2],
    /// Slow lumps: depth and spacing in pixels.
    pub lump: f32,
    pub spacing: f32,
    /// The lumps repeat after this many pixels, so nine-slice edges join.
    pub period: [f32; 2],
    /// 1 swells, below 0 is pressed in.
    pub swell: f32,
    pub seed: u32,
}

const LAMP: [f32; 3] = [-0.55, -0.60, 0.58];
const FAR: f32 = 1.0e12;

/// Noise per pixel, 0 to 1.
fn speck(x: usize, y: usize) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (y as u32).wrapping_mul(0x85EB_CA77);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    ((h ^ (h >> 13)) & 0xFFFF) as f32 / 65535.0
}

/// Exact squared distances along one line (Felzenszwalb and Huttenlocher).
fn line(f: &[f32], out: &mut [f32], v: &mut [usize], z: &mut [f32]) {
    let n = f.len();
    let mut k = 0;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for q in 1..n {
        loop {
            let p = v[k];
            let s = ((f[q] + (q * q) as f32) - (f[p] + (p * p) as f32)) / (2 * (q - p)) as f32;
            if s <= z[k] && k > 0 {
                k -= 1;
                continue;
            }
            k += 1;
            v[k] = q;
            z[k] = s.max(-FAR);
            z[k + 1] = FAR;
            break;
        }
    }
    k = 0;
    for (q, o) in out.iter_mut().enumerate() {
        while z[k + 1] < q as f32 {
            k += 1;
        }
        let d = q as f32 - v[k] as f32;
        *o = d * d + f[v[k]];
    }
}

fn transform(f: &mut [f32], w: usize, h: usize) {
    let n = w.max(h);
    let (mut v, mut z) = (vec![0; n + 1], vec![0.0; n + 2]);
    let (mut from, mut to) = (vec![0.0; n], vec![0.0; n]);
    for x in 0..w {
        for y in 0..h {
            from[y] = f[y * w + x];
        }
        line(&from[..h], &mut to[..h], &mut v, &mut z);
        for y in 0..h {
            f[y * w + x] = to[y];
        }
    }
    for y in 0..h {
        from[..w].copy_from_slice(&f[y * w..(y + 1) * w]);
        line(&from[..w], &mut to[..w], &mut v, &mut z);
        f[y * w..(y + 1) * w].copy_from_slice(&to[..w]);
    }
}

/// Signed distance to the outline of a coverage mask, in pixels; negative inside.
pub fn distances(mask: &[u8], w: usize, h: usize) -> Vec<f32> {
    let side = |inside: bool| {
        let mut f: Vec<f32> = mask
            .iter()
            .map(|&m| {
                let a = m as f32 / 255.0;
                let a = if inside { 1.0 - a } else { a };
                if a >= 1.0 {
                    0.0
                } else if a <= 0.0 {
                    FAR
                } else {
                    (0.5 - a).max(0.0).powi(2)
                }
            })
            .collect();
        transform(&mut f, w, h);
        f
    };
    let (out, inn) = (side(false), side(true));
    out.iter()
        .zip(&inn)
        .map(|(o, i)| o.min(FAR).sqrt() - i.min(FAR).sqrt())
        .collect()
}

/// `detail` is a tile from `detail::bake`, `n` wide. Returns straight-alpha sRGB pixels.
pub fn bake(mask: &[u8], w: usize, h: usize, r: &Relief, detail: &[u8], n: usize) -> Vec<u8> {
    let d = distances(mask, w, h);
    let skin = |x: f32, y: f32, c: usize| {
        let u = (x / r.tile + r.shift[0]).rem_euclid(1.0) * n as f32;
        let v = (y / r.tile + r.shift[1]).rem_euclid(1.0) * n as f32;
        let (i, j) = (u as usize % n, v as usize % n);
        let (fx, fy) = (u.fract(), v.fract());
        let g =
            |a: usize, b: usize| detail[(((j + b) % n) * n + (i + a) % n) * 4 + c] as f32 / 255.0;
        (g(0, 0) * (1.0 - fx) + g(1, 0) * fx) * (1.0 - fy)
            + (g(0, 1) * (1.0 - fx) + g(1, 1) * fx) * fy
    };
    let (cx, cy) = (
        (r.period[0] / r.spacing).round().max(1.0),
        (r.period[1] / r.spacing).round().max(1.0),
    );
    let mut height = vec![0.0_f32; w * h];
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            if d[i] > 2.0 {
                continue;
            }
            let e = (-d[i] / r.edge).clamp(0.0, 1.0);
            let dome = r.edge * (1.0 - (1.0 - e) * (1.0 - e)).max(0.0).sqrt();
            let (px, py) = (x as f32, y as f32);
            let slow = tiled2(
                px / r.period[0] * cx,
                py / r.period[1] * cy,
                cx as i32,
                cy as i32,
                r.seed,
            );
            height[i] = dome * r.swell + r.lump * slow + r.skin * (skin(px, py, 2) - 0.5);
        }
    }
    let norm = |v: [f32; 3]| {
        let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        [v[0] / l, v[1] / l, v[2] / l]
    };
    let lamp = norm(LAMP);
    let half = norm([lamp[0], lamp[1], lamp[2] + 1.0]);
    let mut out = vec![0; w * h * 4];
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            let alpha = (0.5 - d[i]).clamp(0.0, 1.0);
            if alpha <= 0.0 {
                continue;
            }
            // Outside the outline the height means nothing: use this pixel instead.
            let at = |a: usize, b: usize| {
                if d[b * w + a] > 0.5 {
                    height[i]
                } else {
                    height[b * w + a]
                }
            };
            let gx = (at((x + 1).min(w - 1), y) - at(x.saturating_sub(1), y)) * 0.5;
            let gy = (at(x, (y + 1).min(h - 1)) - at(x, y.saturating_sub(1))) * 0.5;
            let m = norm([-gx.clamp(-2.2, 2.2), -gy.clamp(-2.2, 2.2), 1.0]);
            let (px, py) = (x as f32, y as f32);
            let facing = m[0] * lamp[0] + m[1] * lamp[1] + m[2] * lamp[2];
            let diffuse = ((facing + 0.35) / 1.35).max(0.0);
            let rough = skin(px, py, 3);
            let shine = (m[0] * half[0] + m[1] * half[1] + m[2] * half[2]).max(0.0);
            let gloss = 0.16 * shine.powf(12.0 + 34.0 * (1.0 - rough)) * (1.3 - rough);
            // A breath of film grain, so the interface sits in the same picture as the scene.
            let cavity = (0.86 + 0.24 * skin(px, py, 2)) * (0.985 + 0.03 * speck(x, y));
            let light = [
                0.40 + 0.92 * diffuse,
                0.42 + 0.86 * diffuse,
                0.48 + 0.76 * diffuse,
            ];
            for c in 0..3 {
                let v =
                    (r.color[c] * light[c] * cavity + gloss * [1.0, 0.95, 0.86][c]).clamp(0.0, 1.0);
                let s = if v <= 0.003_130_8 {
                    v * 12.92
                } else {
                    1.055 * v.powf(1.0 / 2.4) - 0.055
                };
                out[i * 4 + c] = (s * 255.0).round() as u8;
            }
            out[i * 4 + 3] = (alpha * 255.0).round() as u8;
        }
    }
    out
}
