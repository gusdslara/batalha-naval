//! Flat clay for the interface: an outline swells into a rounded, lit piece. Same lamp as the scene.

use crate::noise::Lattice;
use std::sync::OnceLock;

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

/// `x` to the power of `e` for a highlight: `x` from 0 to 1, `e` well above 1. Good to about a thousandth,
/// where one step of a byte is four times that.
fn power(x: f32, e: f32) -> f32 {
    if x < 0.5 {
        return 0.0; // not a tenth of a byte is left of it
    }
    // From 0.5 to 1 the logarithm is a short series in t.
    let t = (x - 1.0) / (x + 1.0);
    let t2 = t * t;
    let log2 = 2.885_39 * t * (1.0 + t2 * (0.333_333_34 + t2 * (0.2 + t2 * 0.142_857)));
    let y = (e * log2).max(-60.0);
    let whole = y.floor();
    let f = y - whole;
    let part = 1.0 + f * (0.695_556_85 + f * (0.226_173_43 + f * 0.078_269_72));
    f32::from_bits(((whole as i32 + 127) as u32) << 23) * part
}

/// Linear light to an sRGB byte. Three powers per pixel were a third of the work: they are looked up,
/// between points close enough that no byte is off by more than one.
fn srgb(v: f32) -> u8 {
    const STEPS: usize = 4096;
    static CURVE: OnceLock<Vec<f32>> = OnceLock::new();
    let curve = CURVE.get_or_init(|| {
        (0..=STEPS + 1)
            .map(|i| {
                let v = i as f32 / STEPS as f32;
                let s = if v <= 0.003_130_8 {
                    v * 12.92
                } else {
                    1.055 * v.powf(1.0 / 2.4) - 0.055
                };
                s * 255.0
            })
            .collect()
    });
    let at = v.clamp(0.0, 1.0) * STEPS as f32;
    let i = at as usize;
    (curve[i] + (curve[i + 1] - curve[i]) * (at - i as f32) + 0.5) as u8
}

/// Smallest rectangle around the clay (left, top, width, height), with a rim of empty pixels where there is room.
fn reach(mask: &[u8], w: usize, h: usize) -> Option<(usize, usize, usize, usize)> {
    let (mut left, mut right, mut top, mut bottom) = (w, 0, h, 0);
    for (y, row) in mask.chunks_exact(w).enumerate() {
        let Some(first) = row.iter().position(|&m| m > 0) else {
            continue;
        };
        let last = row.iter().rposition(|&m| m > 0).unwrap_or(first);
        (left, right) = (left.min(first), right.max(last));
        (top, bottom) = (top.min(y), y);
    }
    if left > right {
        return None;
    }
    let (x0, y0) = (left.saturating_sub(2), top.saturating_sub(2));
    Some((x0, y0, (right + 3).min(w) - x0, (bottom + 3).min(h) - y0))
}

/// `detail` is a tile from `detail::bake`, `n` wide. Returns straight-alpha sRGB pixels.
/// A letter on a large sign is a small part of the picture: only the part with clay is worked on.
pub fn bake(mask: &[u8], w: usize, h: usize, r: &Relief, detail: &[u8], n: usize) -> Vec<u8> {
    let mut out = vec![0; w * h * 4];
    if let Some((x0, y0, cw, ch)) = reach(mask, w, h) {
        let part: Vec<u8> = (y0..y0 + ch)
            .flat_map(|y| &mask[y * w + x0..y * w + x0 + cw])
            .copied()
            .collect();
        let lit = light(&part, (x0, y0), cw, ch, r, detail, n);
        for (y, row) in lit.chunks_exact(cw * 4).enumerate() {
            let to = ((y0 + y) * w + x0) * 4;
            out[to..to + cw * 4].copy_from_slice(row);
        }
    }
    out
}

/// The part of a picture that starts at `x0`, `y0`: skin, lumps and grain are those of the whole.
fn light(
    mask: &[u8],
    (x0, y0): (usize, usize),
    w: usize,
    h: usize,
    r: &Relief,
    detail: &[u8],
    n: usize,
) -> Vec<u8> {
    let d = distances(mask, w, h);
    // Height and roughness of the skin under a pixel. Floor instead of a remainder: that one is a loop.
    let place = |at: f32, shift: f32| {
        let t = at / r.tile + shift;
        let u = (t - t.floor()) * n as f32;
        let i = u as usize;
        (
            if i >= n { 0 } else { i },
            if i + 1 >= n { 0 } else { i + 1 },
            u - i as f32,
        )
    };
    let columns: Vec<_> = (0..w).map(|x| place((x0 + x) as f32, r.shift[0])).collect();
    let skin = |x: usize, (j, below, fy): (usize, usize, f32)| {
        let (i, next, fx) = columns[x];
        let g = |a: usize, b: usize, c: usize| detail[(b * n + a) * 4 + c] as f32 / 255.0;
        [2, 3].map(|c| {
            (g(i, j, c) * (1.0 - fx) + g(next, j, c) * fx) * (1.0 - fy)
                + (g(i, below, c) * (1.0 - fx) + g(next, below, c) * fx) * fy
        })
    };
    let (cx, cy) = (
        (r.period[0] / r.spacing).round().max(1.0),
        (r.period[1] / r.spacing).round().max(1.0),
    );
    let lumps = Lattice::new(cx as usize, cy as usize, r.seed);
    let across: Vec<_> = (0..w)
        .map(|x| lumps.column((x0 + x) as f32 / r.period[0] * cx))
        .collect();
    let mut height = vec![0.0_f32; w * h];
    let mut prints = vec![[0.0_f32; 2]; w * h];
    for y in 0..h {
        let row = place((y0 + y) as f32, r.shift[1]);
        let down = lumps.row((y0 + y) as f32 / r.period[1] * cy);
        for x in 0..w {
            let i = y * w + x;
            if d[i] > 2.0 {
                continue;
            }
            let e = (-d[i] / r.edge).clamp(0.0, 1.0);
            let dome = r.edge * (1.0 - (1.0 - e) * (1.0 - e)).max(0.0).sqrt();
            let slow = lumps.at(across[x], down);
            prints[i] = skin(x, row);
            height[i] = dome * r.swell + r.lump * slow + r.skin * (prints[i][0] - 0.5);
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
            let facing = m[0] * lamp[0] + m[1] * lamp[1] + m[2] * lamp[2];
            let diffuse = ((facing + 0.35) / 1.35).max(0.0);
            let [deep, rough] = prints[i];
            let shine = (m[0] * half[0] + m[1] * half[1] + m[2] * half[2]).max(0.0);
            let gloss = 0.16 * power(shine, 12.0 + 34.0 * (1.0 - rough)) * (1.3 - rough);
            // A breath of film grain, so the interface sits in the same picture as the scene.
            let cavity = (0.86 + 0.24 * deep) * (0.985 + 0.03 * speck(x0 + x, y0 + y));
            let light = [
                0.40 + 0.92 * diffuse,
                0.42 + 0.86 * diffuse,
                0.48 + 0.76 * diffuse,
            ];
            for c in 0..3 {
                out[i * 4 + c] =
                    srgb(r.color[c] * light[c] * cavity + gloss * [1.0, 0.95, 0.86][c]);
            }
            out[i * 4 + 3] = (alpha * 255.0 + 0.5) as u8;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn working_on_a_part_changes_no_pixel() {
        let (w, h, n) = (90, 70, 64);
        let mut mask = vec![0; w * h];
        for y in 21..44 {
            for x in 33..61 {
                mask[y * w + x] = if x == 33 || y == 43 { 120 } else { 255 };
            }
        }
        let r = Relief {
            color: [0.4, 0.2, 0.1],
            edge: 7.0,
            skin: 3.0,
            tile: 50.0,
            shift: [0.3, 0.7],
            lump: 2.0,
            spacing: 14.0,
            period: [120.0, 100.0],
            swell: 1.0,
            seed: 9,
        };
        let detail = crate::detail::bake(n, 11, 3, 0);
        assert_eq!(reach(&mask, w, h), Some((31, 19, 32, 27)));
        assert!(bake(&mask, w, h, &r, &detail, n) == light(&mask, (0, 0), w, h, &r, &detail, n));
        assert!(
            bake(&vec![0; w * h], w, h, &r, &detail, n)
                .iter()
                .all(|&p| p == 0)
        );
    }

    #[test]
    fn the_quick_curves_match_the_exact_ones() {
        for i in 0..=1000 {
            let x = i as f32 / 1000.0;
            for e in [12.0, 23.5, 46.0] {
                assert!(
                    (power(x, e) - x.powf(e)).abs() < 2e-3,
                    "{x} to the power of {e}"
                );
            }
            let exact = if x <= 0.003_130_8 {
                x * 12.92
            } else {
                1.055 * x.powf(1.0 / 2.4) - 0.055
            };
            assert!((srgb(x) as f32 - exact * 255.0).abs() < 0.6, "{x}");
        }
        assert_eq!((srgb(-1.0), srgb(2.0)), (0, 255));
    }
}
