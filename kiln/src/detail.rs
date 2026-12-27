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

/// `style` 0 is the skin of the table, seen from far above; 1 is the skin of a puppet, at the size of
/// the thumb that made it: many small presses, prints, tool strokes, pores, lint and crumbs.
pub fn bake(n: usize, seed: u32, prints: usize, style: usize) -> Vec<u8> {
    if style == 1 {
        return bake_fine(n, seed, prints);
    }
    bake_wide(n, seed, prints)
}

/// Adds `shape(u, v)` to every pixel within `reach` (in tiles) of a spot; u and v are the way from the spot, in tiles.
fn stamp(
    field: &mut [f32],
    n: usize,
    cx: f32,
    cy: f32,
    reach: f32,
    mut shape: impl FnMut(f32, f32) -> f32,
) {
    let r = (reach * n as f32).ceil() as i32 + 1;
    let (ci, cj) = ((cx * n as f32) as i32, (cy * n as f32) as i32);
    for dj in -r..=r {
        for di in -r..=r {
            let (i, j) = (
                (ci + di).rem_euclid(n as i32) as usize,
                (cj + dj).rem_euclid(n as i32) as usize,
            );
            let (u, v) = (wrap(i as f32 / n as f32, cx), wrap(j as f32 / n as f32, cy));
            field[j * n + i] += shape(u, v);
        }
    }
}

fn encode(n: usize, height: &[f32], rough: &[f32], steep: f32) -> Vec<u8> {
    let slope = n as f32 / 512.0 * steep;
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

fn bake_fine(n: usize, seed: u32, prints: usize) -> Vec<u8> {
    let mut rng = Rng(seed);
    let mut height = vec![0.0_f32; n * n];
    let mut rough = vec![0.0_f32; n * n];
    let fine = |x: f32, y: f32, f: i32, s: u32| tiled2(x * f as f32, y * f as f32, f, f, seed ^ s);
    for j in 0..n {
        for i in 0..n {
            let (x, y) = (i as f32 / n as f32, j as f32 / n as f32);
            // A wooden tool drawn over the clay, here along and there across: only where it was used.
            let along =
                tiled2(x * 6.0, y * 64.0, 6, 64, seed ^ 5) * smooth(0.05, 0.5, fine(x, y, 3, 31));
            let across =
                tiled2(x * 58.0, y * 7.0, 58, 7, seed ^ 6) * smooth(0.1, 0.55, fine(x, y, 3, 32));
            height[j * n + i] = 0.26 * fine(x, y, 5, 1)
                + 0.2 * fine(x, y, 11, 2)
                + 0.07 * fine(x, y, 27, 3)
                + 0.022 * fine(x, y, 90, 4)
                + 0.05 * (along + across);
            // Where fingers have been the clay is oily and shines; elsewhere it is dry.
            rough[j * n + i] =
                0.55 * fine(x, y, 4, 6) + 0.2 * fine(x, y, 15, 7) + 0.12 * fine(x, y, 96, 8);
        }
    }
    // Presses of a thumb pad: shallow bowls with a faint rim.
    for _ in 0..16 {
        let (cx, cy) = (rng.roll(), rng.roll());
        let r = 0.03 + 0.03 * rng.roll();
        let deep = 0.22 + 0.3 * rng.roll();
        let turn = rng.roll() * std::f32::consts::TAU;
        let (c, s) = (turn.cos(), turn.sin());
        let bowl = |u: f32, v: f32| {
            let q = (u * c + v * s).hypot((v * c - u * s) * 1.4) / r;
            if q < 1.0 { (1.0 - q * q).powi(2) } else { 0.0 }
        };
        stamp(&mut height, n, cx, cy, r * 1.7, |u, v| {
            let q = (u * c + v * s).hypot((v * c - u * s) * 1.4) / r;
            deep * (0.2 * (-((q - 1.05).powi(2)) / 0.03).exp() - 0.85 * bowl(u, v))
        });
        stamp(&mut rough, n, cx, cy, r * 1.1, |u, v| -0.3 * bowl(u, v));
    }
    // Prints: loops and whorls, never whole, pressed at any angle and over each other.
    for index in 0..prints {
        let (cx, cy) = (rng.roll(), rng.roll());
        let size = 0.036 + 0.014 * rng.roll();
        let turn = rng.roll() * std::f32::consts::TAU;
        let whorl = index % 4 == 3;
        let lean = 0.3 * (rng.roll() - 0.5);
        let force = 0.55 + 0.45 * rng.roll();
        let cut = rng.roll() * 0.8 - 0.4;
        let (c, s) = (turn.cos(), turn.sin());
        let mark = |x: f32, y: f32, u: f32, v: f32| {
            let edge = u.hypot(v / 1.35);
            if edge >= 1.0 || v < cut - 1.0 {
                return (0.0, 0.0);
            }
            let warp = 0.1 * fine(x, y, 13, 9) + 0.035 * fine(x, y, 31, 10);
            let f = if whorl {
                u.hypot(0.8 * v)
            } else if v > 0.0 {
                (u - lean * v).hypot(1.05 * v)
            } else {
                (u - lean * v).abs() * (1.0 + 0.15 * v) - 0.18 * v
            };
            let ridge = 0.5 + 0.5 * (std::f32::consts::TAU * 8.5 * (f + warp)).sin();
            let patchy = 0.2 + 0.8 * smooth(-0.3, 0.45, fine(x, y, 19, 11 + index as u32));
            let mask = (1.0 - smooth(0.6, 1.0, edge)) * patchy * force;
            (ridge, mask)
        };
        let local = move |u: f32, v: f32| ((u * c + v * s) / size, (v * c - u * s) / size);
        stamp(&mut height, n, cx, cy, size * 1.4, |u, v| {
            let (a, b) = local(u, v);
            let (ridge, mask) = mark(cx + u, cy + v, a, b);
            (ridge - 0.5) * 0.2 * mask - 0.18 * mask
        });
        stamp(&mut rough, n, cx, cy, size * 1.4, |u, v| {
            let (a, b) = local(u, v);
            -0.55 * mark(cx + u, cy + v, a, b).1
        });
    }
    // Cuts of a knife and scratches of a fingernail.
    for _ in 0..9 {
        let (cx, cy) = (rng.roll(), rng.roll());
        let long = 0.04 + 0.1 * rng.roll();
        let turn = rng.roll() * std::f32::consts::TAU;
        let (c, s) = (turn.cos(), turn.sin());
        let wide = (1.1 + rng.roll()) / n as f32;
        let deep = 0.1 + 0.14 * rng.roll();
        let bent = (rng.roll() - 0.5) * 0.5;
        stamp(&mut height, n, cx, cy, long * 1.1, |u, v| {
            let (a, mut b) = (u * c + v * s, v * c - u * s);
            if a.abs() > long {
                return 0.0;
            }
            b -= bent * (a * a / long - long);
            let end = 1.0 - (a.abs() / long).powi(4);
            let q = b / wide;
            deep * end * (0.4 * (-(q.abs() - 1.8).powi(2)).exp() - (-q * q).exp())
        });
    }
    // Lint and hairs that stuck to it: thin, raised, never straight.
    for _ in 0..22 {
        let (cx, cy) = (rng.roll(), rng.roll());
        let long = 0.012 + 0.045 * rng.roll() * rng.roll();
        let turn = rng.roll() * std::f32::consts::TAU;
        let (c, s) = (turn.cos(), turn.sin());
        let wide = (0.75 + 0.5 * rng.roll()) / n as f32;
        let curl = (rng.roll() - 0.5) * 2.4;
        let wave = 6.0 + 20.0 * rng.roll();
        let fibre = move |u: f32, v: f32| {
            let (a, mut b) = (u * c + v * s, v * c - u * s);
            if a.abs() > long {
                return 0.0;
            }
            b -= curl * (a * a / long - long) * 0.5 + (a / long * wave).sin() * long * 0.06;
            (1.0 - (a.abs() / long).powi(6)) * (-(b / wide).powi(2)).exp()
        };
        stamp(&mut height, n, cx, cy, long * 1.3, |u, v| 0.2 * fibre(u, v));
        stamp(&mut rough, n, cx, cy, long * 1.3, |u, v| 0.9 * fibre(u, v));
    }
    // Pores where air came out, and crumbs that were pressed in.
    for index in 0..170 {
        let (cx, cy) = (rng.roll(), rng.roll());
        let r = (0.9 + 1.9 * rng.roll() * rng.roll()) / n as f32 * (n as f32 / 512.0).max(1.0);
        let up = if index % 3 == 0 { 0.12 } else { -0.13 };
        stamp(&mut height, n, cx, cy, r * 2.2, |u, v| {
            up * (-(u * u + v * v) / (r * r)).exp()
        });
    }
    encode(n, &height, &rough, 6.0)
}

fn bake_wide(n: usize, seed: u32, prints: usize) -> Vec<u8> {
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
