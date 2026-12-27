//! Surface nets: one vertex per cell the surface crosses, pulled onto the clay, with baked contact shade.

use crate::shape::{Mode, Op, Outlines, PART, V3, color, field, len, lumps};

#[derive(Default)]
pub struct Mesh {
    pub position: Vec<f32>,
    pub normal: Vec<f32>,
    /// Linear rgb of the clay, then how open the place is (1 = nothing near).
    pub color: Vec<f32>,
    pub index: Vec<u32>,
}

const MAX_CELLS: usize = 260;
/// Cells per block of the coarse pass.
const BLOCK: usize = 6;
/// Reach of the contact shade in units, and weight of each step.
const OPEN: [(f32, f32); 5] = [
    (1.2, 1.0),
    (2.8, 0.62),
    (5.0, 0.38),
    (8.0, 0.24),
    (12.0, 0.15),
];
/// How far above the pieces under it a spot must lie to stay visible, in cells.
const BURIED: f32 = 1.3;

/// What part of a model is wanted.
#[derive(Clone, Copy, Default)]
pub struct Frame {
    /// Everything below is left out: the sea or the table hides it.
    pub floor: f32,
    /// Sheets are only modelled inside this rectangle (x0, z0, x1, z1). Two models that share an edge
    /// fit together there without a seam: their cells lie on one lattice.
    pub clip: Option<[f32; 4]>,
}

pub fn bake(ops: &[Op], parts: &[f32], frame: Frame, seed: u32, outlines: &Outlines) -> Mesh {
    let mut mesh = Mesh::default();
    for (part, params) in parts.as_chunks::<PART>().0.iter().enumerate() {
        add_part(&mut mesh, ops, part, params, frame, seed, outlines);
    }
    mesh
}

fn add_part(
    mesh: &mut Mesh,
    all: &[Op],
    part: usize,
    params: &[f32],
    frame: Frame,
    seed: u32,
    outlines: &Outlines,
) {
    let floor = frame.floor;
    let [mut cell, depth, spacing] = [params[0], params[1], params[2]];
    let own: Vec<&Op> = all.iter().filter(|op| op.part == part).collect();
    let mut lo = [f32::MAX; 3];
    let mut hi = [f32::MIN; 3];
    for op in own.iter().filter(|op| op.mode == Mode::Add) {
        for i in 0..3 {
            lo[i] = lo[i].min(op.center[i] - op.half[i]);
            hi[i] = hi[i].max(op.center[i] + op.half[i]);
        }
    }
    if lo[0] > hi[0] {
        return;
    }
    lo[1] = lo[1].max(floor);
    if hi[1] <= lo[1] {
        return;
    }
    let clip = frame.clip.filter(|_| own.iter().any(|op| op.is_sheet()));
    if let Some([x0, z0, x1, z1]) = clip {
        (lo[0], hi[0]) = (x0, x1);
        (lo[2], hi[2]) = (z0, z1);
    }
    let widest = (0..3).map(|i| hi[i] - lo[i]).fold(0.0, f32::max) + depth * 2.0;
    cell = cell.max(widest / (MAX_CELLS - 6) as f32);
    let margin = depth + cell * 1.6;
    let mut n = [0usize; 3];
    for i in 0..3 {
        lo[i] -= if i == 1 && lo[i] <= floor {
            0.0
        } else {
            margin
        };
        n[i] = ((hi[i] + margin - lo[i]) / cell).ceil() as usize + 1;
    }
    // Nodes whose edges belong to this piece of a clipped model: from the first to before the last.
    let mut mine = [[0usize, usize::MAX]; 3];
    if let Some([x0, z0, x1, z1]) = clip {
        let (from, to) = ([x0, 0.0, z0], [x1, 0.0, z1]);
        for i in 0..3 {
            if i == 1 {
                lo[1] = (lo[1] / cell).floor() * cell;
                n[1] = ((hi[1] + margin - lo[1]) / cell).ceil() as usize + 1;
                continue;
            }
            let (from, to) = (from[i], to[i]);
            let first = (from / cell - 1.0e-3).ceil();
            let last = (to / cell - 1.0e-3).ceil();
            lo[i] = (first - 1.0) * cell;
            n[i] = (last - first) as usize + 2;
            mine[i] = [1, (last - first) as usize + 1];
        }
    }
    let clay = |p: V3| {
        let d = field(own.iter().copied(), p, outlines);
        if d.abs() > depth * 2.0 + cell * 2.0 {
            d
        } else {
            d + lumps(p, depth, spacing, seed)
        }
    };
    let at = |i: usize, j: usize, k: usize| {
        [
            lo[0] + i as f32 * cell,
            lo[1] + j as f32 * cell,
            lo[2] + k as f32 * cell,
        ]
    };
    let id = |i: usize, j: usize, k: usize| (k * n[1] + j) * n[0] + i;

    // Far from the surface one look per block is enough.
    let mut grid = vec![1.0e3_f32; n[0] * n[1] * n[2]];
    let reach = BLOCK as f32 * cell * 0.5 * 1.7321;
    for bk in (0..n[2]).step_by(BLOCK) {
        for bj in (0..n[1]).step_by(BLOCK) {
            for bi in (0..n[0]).step_by(BLOCK) {
                let c = at(bi, bj, bk);
                let middle = BLOCK as f32 * cell * 0.5;
                let d = field(
                    own.iter().copied(),
                    [c[0] + middle, c[1] + middle, c[2] + middle],
                    outlines,
                );
                let far = d.abs() > reach * 1.35 + depth;
                for k in bk..(bk + BLOCK).min(n[2]) {
                    for j in bj..(bj + BLOCK).min(n[1]) {
                        for i in bi..(bi + BLOCK).min(n[0]) {
                            grid[id(i, j, k)] = if far { d } else { clay(at(i, j, k)) };
                        }
                    }
                }
            }
        }
    }

    const NONE: u32 = u32::MAX;
    let mut vertex = vec![NONE; grid.len()];
    let mut buried: Vec<bool> = Vec::new();
    let first = (mesh.position.len() / 3) as u32;
    for k in 0..n[2] - 1 {
        for j in 0..n[1] - 1 {
            for i in 0..n[0] - 1 {
                let mut corner = [0.0_f32; 8];
                let mut inside = 0;
                for (c, d) in corner.iter_mut().enumerate() {
                    *d = grid[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
                    inside += (*d < 0.0) as u32;
                }
                if inside == 0 || inside == 8 {
                    continue;
                }
                let mut sum = [0.0_f32; 3];
                let mut hits = 0.0;
                for a in 0..8usize {
                    for axis in 0..3 {
                        let b = a | (1 << axis);
                        if b == a || (corner[a] < 0.0) == (corner[b] < 0.0) {
                            continue;
                        }
                        let t = corner[a] / (corner[a] - corner[b]);
                        for (s, v) in sum.iter_mut().enumerate() {
                            *v += ((a >> s) & 1) as f32 + if s == axis { t } else { 0.0 };
                        }
                        hits += 1.0;
                    }
                }
                let base = at(i, j, k);
                let mut p = [
                    base[0] + sum[0] / hits * cell,
                    base[1] + sum[1] / hits * cell,
                    base[2] + sum[2] / hits * cell,
                ];
                let slope = |p: V3| {
                    let e = cell * 0.35;
                    let g = [
                        clay([p[0] + e, p[1], p[2]]) - clay([p[0] - e, p[1], p[2]]),
                        clay([p[0], p[1] + e, p[2]]) - clay([p[0], p[1] - e, p[2]]),
                        clay([p[0], p[1], p[2] + e]) - clay([p[0], p[1], p[2] - e]),
                    ];
                    let l = len(g).max(1.0e-6);
                    [g[0] / l, g[1] / l, g[2] / l]
                };
                let mut normal = slope(p);
                let off = clay(p).clamp(-cell * 0.4, cell * 0.4);
                for a in 0..3 {
                    p[a] -= normal[a] * off;
                }
                normal = slope(p);

                let mut shut = 0.0;
                let mut total = 0.0;
                for (step, weight) in OPEN {
                    let q = [
                        p[0] + normal[0] * step,
                        p[1] + normal[1] * step,
                        p[2] + normal[2] * step,
                    ];
                    shut += weight * (1.0 - field(all.iter(), q, outlines) / step).clamp(0.0, 1.0);
                    total += weight;
                }
                let tint = color(own.iter().copied(), p, outlines, seed, cell);
                vertex[id(i, j, k)] = first + buried.len() as u32;
                buried.push(
                    field(all.iter().filter(|op| op.part != part), p, outlines) < -BURIED * cell,
                );
                mesh.position.extend_from_slice(&p);
                mesh.normal.extend_from_slice(&normal);
                mesh.color.extend_from_slice(&[
                    tint[0],
                    tint[1],
                    tint[2],
                    1.0 - 0.85 * (shut / total).min(1.0),
                ]);
            }
        }
    }

    let hidden = |v: u32| buried[(v - first) as usize];
    for k in 0..n[2] - 1 {
        for j in 0..n[1] - 1 {
            for i in 0..n[0] - 1 {
                let here = grid[id(i, j, k)] < 0.0;
                for axis in 0..3 {
                    let (u, v) = ((axis + 1) % 3, (axis + 2) % 3);
                    let c = [i, j, k];
                    if c[u] == 0
                        || c[v] == 0
                        || (0..3).any(|a| c[a] < mine[a][0] || c[a] >= mine[a][1])
                    {
                        continue;
                    }
                    let mut next = c;
                    next[axis] += 1;
                    if here == (grid[id(next[0], next[1], next[2])] < 0.0) {
                        continue;
                    }
                    let quad = |du: usize, dv: usize| {
                        let mut q = c;
                        q[u] -= du;
                        q[v] -= dv;
                        vertex[id(q[0], q[1], q[2])]
                    };
                    let (a, b, d, e) = (quad(1, 1), quad(0, 1), quad(0, 0), quad(1, 0));
                    if [a, b, d, e].contains(&NONE) || [a, b, d, e].iter().all(|&v| hidden(v)) {
                        continue;
                    }
                    if here {
                        mesh.index.extend_from_slice(&[a, b, d, a, d, e]);
                    } else {
                        mesh.index.extend_from_slice(&[a, d, b, a, e, d]);
                    }
                }
            }
        }
    }
}
