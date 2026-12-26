//! The kiln: every piece of clay in the game is modelled here, once, when it is needed.
//!
//! Plain exports without bindings. The caller writes numbers into `input(len)`, calls one of the
//! functions and reads the result through `result(slot)`; `src/clay/kiln.ts` is the only caller.

pub mod detail;
pub mod mesh;
pub mod noise;
pub mod relief;
pub mod shape;

use std::cell::RefCell;

#[derive(Default)]
struct Bench {
    input: Vec<f32>,
    outlines: shape::Outlines,
    clip: Option<[f32; 4]>,
    mesh: mesh::Mesh,
    skin: Vec<u8>,
    skin_size: usize,
    pixels: Vec<u8>,
}

thread_local! {
    static BENCH: RefCell<Bench> = RefCell::new(Bench::default());
}

fn with<T>(work: impl FnOnce(&mut Bench) -> T) -> T {
    BENCH.with(|bench| work(&mut bench.borrow_mut()))
}

/// Room for `len` floats (or four times as many bytes).
#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut f32 {
    with(|b| {
        b.input.clear();
        b.input.resize(len, 0.0);
        b.input.as_mut_ptr()
    })
}

fn bytes(input: &[f32]) -> Vec<u8> {
    input.iter().flat_map(|f| f.to_le_bytes()).collect()
}

/// Input: coverage mask, one byte per pixel. Kept as the outline of glyph pieces.
#[unsafe(no_mangle)]
pub extern "C" fn stencil(w: usize, h: usize) {
    with(|b| {
        let mask = bytes(&b.input);
        b.outlines.glyph = shape::Stencil {
            w,
            h,
            d: relief::distances(&mask[..w * h], w, h),
        };
    });
}

/// Input: signed distances in units, `w` by `h`. Sheet `slot` of the next model; slot 0 clears the others.
#[unsafe(no_mangle)]
pub extern "C" fn sheet(slot: usize, w: usize, h: usize) {
    with(|b| {
        b.outlines.sheets.truncate(slot);
        let d = b.input[..w * h].to_vec();
        b.outlines.sheets.push(shape::Stencil { w, h, d });
    });
}

/// The next model keeps its sheets inside this rectangle.
#[unsafe(no_mangle)]
pub extern "C" fn clip(x0: f32, z0: f32, x1: f32, z1: f32) {
    with(|b| b.clip = Some([x0, z0, x1, z1]));
}

/// Input: `parts` part records, then `ops` operations. Results: 0 position, 1 normal, 2 colour, 3 index.
#[unsafe(no_mangle)]
pub extern "C" fn model(parts: usize, ops: usize, floor: f32, seed: u32) {
    with(|b| {
        let (head, tail) = b.input.split_at(parts * shape::PART);
        let ops: Vec<shape::Op> = tail
            .as_chunks::<{ shape::STRIDE }>()
            .0
            .iter()
            .take(ops)
            .map(|record| shape::Op::read(record))
            .collect();
        let frame = mesh::Frame {
            floor,
            clip: b.clip.take(),
        };
        b.mesh = mesh::bake(&ops, head, frame, seed, &b.outlines);
    });
}

/// Result 4: the tile, `n` by `n` pixels. Kept as the skin of later reliefs.
#[unsafe(no_mangle)]
pub extern "C" fn skin(n: usize, seed: u32, prints: usize) {
    with(|b| {
        b.skin = detail::bake(n, seed, prints);
        b.skin_size = n;
    });
}

/// Input: 14 parameters, then the coverage mask. Result 5: pixels.
#[unsafe(no_mangle)]
pub extern "C" fn relief(w: usize, h: usize, seed: u32) {
    with(|b| {
        let p = &b.input[..14];
        let r = relief::Relief {
            color: [p[0], p[1], p[2]],
            edge: p[3],
            skin: p[4],
            tile: p[5],
            shift: [p[6], p[7]],
            lump: p[8],
            spacing: p[9],
            period: [p[10], p[11]],
            swell: p[12],
            seed,
        };
        let mask = bytes(&b.input[14..]);
        b.pixels = relief::bake(&mask[..w * h], w, h, &r, &b.skin, b.skin_size);
    });
}

/// Address of a result.
#[unsafe(no_mangle)]
pub extern "C" fn result(slot: u32) -> *const u8 {
    with(|b| match slot {
        0 => b.mesh.position.as_ptr().cast(),
        1 => b.mesh.normal.as_ptr().cast(),
        2 => b.mesh.color.as_ptr().cast(),
        3 => b.mesh.index.as_ptr().cast(),
        4 => b.skin.as_ptr(),
        _ => b.pixels.as_ptr(),
    })
}

/// Number of elements of a result.
#[unsafe(no_mangle)]
pub extern "C" fn size(slot: u32) -> usize {
    with(|b| match slot {
        0 => b.mesh.position.len(),
        1 => b.mesh.normal.len(),
        2 => b.mesh.color.len(),
        3 => b.mesh.index.len(),
        4 => b.skin.len(),
        _ => b.pixels.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ball(radius: f32) -> Vec<shape::Op> {
        let mut f = [0.0; shape::STRIDE];
        f[10] = 1.0;
        f[11] = radius;
        f[12] = radius;
        f[13] = radius;
        f[17] = 1.0;
        vec![shape::Op::read(&f)]
    }

    #[test]
    fn a_ball_is_closed_round_and_faces_out() {
        let mesh = mesh::bake(
            &ball(10.0),
            &[1.5, 0.0, 1.0],
            mesh::Frame {
                floor: -1.0e3,
                clip: None,
            },
            1,
            &shape::Outlines::default(),
        );
        assert!(mesh.index.len() > 600);
        for (p, n) in mesh
            .position
            .as_chunks::<3>()
            .0
            .iter()
            .zip(mesh.normal.as_chunks::<3>().0)
        {
            let r = shape::len([p[0], p[1], p[2]]);
            assert!((r - 10.0).abs() < 0.1, "radius {r}");
            assert!((p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / r > 0.99);
        }
        // Every edge is shared by two triangles that run it in opposite directions.
        let mut edges = std::collections::HashMap::new();
        for t in mesh.index.as_chunks::<3>().0 {
            for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
                *edges.entry((a, b)).or_insert(0) += 1;
            }
            let v = |i: u32| &mesh.position[i as usize * 3..i as usize * 3 + 3];
            let (a, b, c) = (v(t[0]), v(t[1]), v(t[2]));
            let (e, f) = (
                [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
                [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
            );
            let up = [
                e[1] * f[2] - e[2] * f[1],
                e[2] * f[0] - e[0] * f[2],
                e[0] * f[1] - e[1] * f[0],
            ];
            assert!(
                up[0] * a[0] + up[1] * a[1] + up[2] * a[2] >= -1.0e-3,
                "a triangle faces inwards"
            );
        }
        assert!(
            edges
                .iter()
                .all(|(&(a, b), &n)| n == 1 && edges.get(&(b, a)) == Some(&1))
        );
    }

    #[test]
    fn nothing_is_modelled_below_the_floor() {
        let mesh = mesh::bake(
            &ball(10.0),
            &[1.0, 0.0, 1.0],
            mesh::Frame::default(),
            1,
            &shape::Outlines::default(),
        );
        assert!(!mesh.index.is_empty());
        assert!(mesh.position.as_chunks::<3>().0.iter().all(|p| p[1] > -1.0));
    }

    #[test]
    fn neighbouring_pieces_of_a_sheet_meet_without_a_seam() {
        // A round island of radius 60 on a field of 21 by 21 nodes, 8 units apart.
        let d = (0..21 * 21)
            .map(|i| ((i % 21) as f32 * 8.0 - 80.0).hypot((i / 21) as f32 * 8.0 - 80.0) - 60.0)
            .collect();
        let outlines = shape::Outlines {
            sheets: vec![shape::Stencil { w: 21, h: 21, d }],
            ..Default::default()
        };
        let mut f = [0.0; shape::STRIDE];
        (f[0], f[10], f[11], f[12], f[13], f[14]) = (9.0, 1.0, 80.0, 6.0, 80.0, 4.0);
        let piece = |clip| {
            mesh::bake(
                &[shape::Op::read(&f)],
                &[3.0, 2.0, 20.0],
                mesh::Frame { floor: -2.0, clip },
                1,
                &outlines,
            )
        };
        let whole = piece(Some([-80.0, -80.0, 80.0, 80.0]));
        let west = piece(Some([-80.0, -80.0, 7.0, 80.0]));
        let east = piece(Some([7.0, -80.0, 80.0, 80.0]));
        assert!(whole.index.len() > 3000);
        assert_eq!(west.index.len() + east.index.len(), whole.index.len());
        let near = |m: &mesh::Mesh| -> std::collections::BTreeSet<[i32; 3]> {
            m.index
                .iter()
                .map(|&i| {
                    let p = &m.position[i as usize * 3..i as usize * 3 + 3];
                    [p[0], p[1], p[2]].map(|v| (v * 100.0).round() as i32)
                })
                .collect()
        };
        let (w, e) = (near(&west), near(&east));
        // The row of corners along the cut is in both.
        assert!(w.intersection(&e).count() > 30);
        assert_eq!(w.union(&e).count(), near(&whole).len());
    }

    #[test]
    fn the_skin_has_no_seam() {
        let n = 128;
        let tile = detail::bake(n, 5, 3);
        let step = |a: usize, b: usize| (tile[a * 4 + 2] as i32 - tile[b * 4 + 2] as i32).abs();
        let inside = (0..n).map(|y| step(y * n + 40, y * n + 41)).max().unwrap();
        let across = (0..n).map(|y| step(y * n + n - 1, y * n)).max().unwrap();
        assert!(across <= inside * 3 + 12, "{across} against {inside}");
    }

    #[test]
    fn distances_are_signed_pixels() {
        let (w, h) = (40, 40);
        let mask: Vec<u8> = (0..w * h)
            .map(|i| {
                if (10..30).contains(&(i % w)) && (10..30).contains(&(i / w)) {
                    255
                } else {
                    0
                }
            })
            .collect();
        let d = relief::distances(&mask, w, h);
        assert!((d[20 * w + 20] + 10.0).abs() < 1.1);
        assert!((d[20 * w + 4] - 6.0).abs() < 1.1);
    }
}
