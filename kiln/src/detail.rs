//! The skin of the clay as a seamless tile: thumb presses, tool strokes and a few fingerprints.
//! Red and green hold the slope, blue the height, alpha how rough the place is.

use crate::noise::{Rng, tiled2};

fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Shortest way from b to a on a tile of size 1.
fn wrap(a: f32, b: f32) -> f32 {
    let d = a - b;
    d - d.round()
}

pub fn bake(n: usize, seed: u32, prints: usize) -> Vec<u8> {
    let mut rng = Rng(seed);
    let mut height = vec![0.0_f32; n * n];
    let mut rough = vec![0.0_f32; n * n];
    let fine = |x: f32, y: f32, f: i32, s: u32| tiled2(x * f as f32, y * f as f32, f, f, seed ^ s);
    for j in 0..n {
        for i in 0..n {
            let (x, y) = (i as f32 / n as f32, j as f32 / n as f32);
            let strokes = tiled2(x * 9.0, y * 46.0, 9, 46, seed ^ 5);
            height[j * n + i] = 0.58 * fine(x, y, 4, 1)
                + 0.26 * fine(x, y, 9, 2)
                + 0.055 * fine(x, y, 23, 3)
                + 0.012 * fine(x, y, 64, 4)
                + 0.018 * strokes;
            rough[j * n + i] = 0.4 * fine(x, y, 13, 6) + 0.15 * fine(x, y, 70, 7);
        }
    }
    let presses: Vec<[f32; 4]> = (0..5)
        .map(|_| {
            [
                rng.roll(),
                rng.roll(),
                0.08 + 0.10 * rng.roll(),
                0.35 + 0.35 * rng.roll(),
            ]
        })
        .collect();
    for [cx, cy, r, deep] in presses {
        for j in 0..n {
            for i in 0..n {
                let q =
                    wrap(i as f32 / n as f32, cx).hypot(wrap(j as f32 / n as f32, cy) * 1.15) / r;
                if q < 1.6 {
                    let bowl = if q < 1.0 { (1.0 - q * q).powi(2) } else { 0.0 };
                    height[j * n + i] +=
                        deep * (0.22 * (-((q - 1.05).powi(2)) / 0.02).exp() - 0.9 * bowl);
                    rough[j * n + i] -= 0.25 * bowl;
                }
            }
        }
    }
    for index in 0..prints {
        let (cx, cy) = (rng.roll(), rng.roll());
        let size = 0.095 + 0.030 * rng.roll();
        let turn = rng.roll() * std::f32::consts::TAU;
        let whorl = index % 3 == 2;
        let lean = 0.25 * (rng.roll() - 0.5);
        let force = 0.6 + 0.4 * rng.roll();
        for j in 0..n {
            for i in 0..n {
                let (x, y) = (i as f32 / n as f32, j as f32 / n as f32);
                let (dx, dy) = (wrap(x, cx), wrap(y, cy));
                let u = (dx * turn.cos() + dy * turn.sin()) / size;
                let v = (dy * turn.cos() - dx * turn.sin()) / size;
                let edge = u.hypot(v / 1.35);
                if edge >= 1.0 {
                    continue;
                }
                let warp = 0.09 * fine(x, y, 11, 8) + 0.03 * fine(x, y, 27, 9);
                let f = if whorl {
                    u.hypot(0.8 * v)
                } else if v > 0.0 {
                    (u - lean * v).hypot(1.05 * v)
                } else {
                    (u - lean * v).abs() * (1.0 + 0.15 * v) - 0.18 * v
                };
                let ridge = 0.5 + 0.5 * (std::f32::consts::TAU * 5.5 * (f + warp)).sin();
                let patchy = 0.55 + 0.45 * smooth(-0.5, 0.4, fine(x, y, 17, 10 + index as u32));
                let mask = (1.0 - smooth(0.62, 1.0, edge)) * patchy * force;
                height[j * n + i] += (ridge - 0.5) * 0.30 * mask - 0.20 * mask;
                // Clay pressed by a finger is smoother.
                rough[j * n + i] -= 0.5 * mask;
            }
        }
    }
    let slope = n as f32 / 512.0 * 7.0;
    let byte = |v: f32| (v * 255.0).round().clamp(0.0, 255.0) as u8;
    let mut out = vec![0; n * n * 4];
    for j in 0..n {
        for i in 0..n {
            let h = |a: usize, b: usize| height[(b % n) * n + a % n];
            let gx = (h(i + 1, j) - h(i + n - 1, j)) * slope;
            let gy = (h(i, j + 1) - h(i, j + n - 1)) * slope;
            let l = 1.0 / (gx * gx + gy * gy + 1.0).sqrt();
            let o = (j * n + i) * 4;
            out[o] = byte(-gx * l * 0.5 + 0.5);
            out[o + 1] = byte(-gy * l * 0.5 + 0.5);
            out[o + 2] = byte(0.5 + height[j * n + i] * 0.35);
            out[o + 3] = byte(0.5 + rough[j * n + i] * 0.43);
        }
    }
    out
}
