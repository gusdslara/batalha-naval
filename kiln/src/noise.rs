//! Seeded value noise: free in space for lumps, periodic in the plane for tiles.

fn hash(x: i32, y: i32, z: i32, seed: u32) -> f32 {
    let mut h = seed
        .wrapping_add((x as u32).wrapping_mul(0x8da6_b343))
        .wrapping_add((y as u32).wrapping_mul(0xd816_3841))
        .wrapping_add((z as u32).wrapping_mul(0xcb1a_b31f));
    h ^= h >> 15;
    h = h.wrapping_mul(0x2c1b_3c6d);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297a_2d39);
    h ^= h >> 15;
    (h & 0x00ff_ffff) as f32 / 8_388_607.5 - 1.0
}

fn fade(t: f32) -> f32 {
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// About -1 to 1.
pub fn noise3(x: f32, y: f32, z: f32, seed: u32) -> f32 {
    let (fx, fy, fz) = (x.floor(), y.floor(), z.floor());
    let (i, j, k) = (fx as i32, fy as i32, fz as i32);
    let (u, v, w) = (fade(x - fx), fade(y - fy), fade(z - fz));
    let at = |a: i32, b: i32, c: i32| hash(i + a, j + b, k + c, seed);
    let near = lerp(
        lerp(at(0, 0, 0), at(1, 0, 0), u),
        lerp(at(0, 1, 0), at(1, 1, 0), u),
        v,
    );
    let far = lerp(
        lerp(at(0, 0, 1), at(1, 0, 1), u),
        lerp(at(0, 1, 1), at(1, 1, 1), u),
        v,
    );
    lerp(near, far, w)
}

/// Noise that repeats after `px` by `py` cells.
pub fn tiled2(x: f32, y: f32, px: i32, py: i32, seed: u32) -> f32 {
    let (fx, fy) = (x.floor(), y.floor());
    let (i, j) = (fx as i32, fy as i32);
    let (u, v) = (fade(x - fx), fade(y - fy));
    let at = |a: i32, b: i32| hash((i + a).rem_euclid(px), (j + b).rem_euclid(py), 7, seed);
    lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}

/// Small deterministic random source.
pub struct Rng(pub u32);
impl Rng {
    pub fn roll(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) >> 8) as f32 / 16_777_216.0
    }
}
