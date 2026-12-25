//! Khelo India — simulation core (Rust → WebAssembly).
//!
//! Responsibilities kept in Rust/WASM:
//!  * lane-following traffic with car-following safety and Bihar-style plates
//!  * pedestrian crowd movement, idle vendors and local avoidance
//!  * compact spatial hash grids for proximity queries
//!  * static oriented-box collision resolution (circle vs. buildings)
//!  * chunk streaming / 3-level LOD priority decisions
//!  * compact save-state validation, CRC32 + LZSS compression
//!
//! Deliberately dependency-light (only wasm-bindgen) so the release `.wasm`
//! stays tiny; all heavy art/rendering lives in Three.js on the JS side.

use wasm_bindgen::prelude::*;

// ---------------------------------------------------------------------------
// Constants & small helpers
// ---------------------------------------------------------------------------
const VEH_STRIDE: usize = 10;
const PED_STRIDE: usize = 8;

const KIND_CAR: u8 = 0;
const KIND_BIKE: u8 = 1;
const KIND_AUTO: u8 = 2;
const KIND_ERICK: u8 = 3;
const KIND_BUS: u8 = 4;

const LANE_CAR: u32 = 1 << 0;
const LANE_BIKE: u32 = 1 << 1;
const LANE_AUTO: u32 = 1 << 2;
const LANE_ERICK: u32 = 1 << 3;
const LANE_BUS: u32 = 1 << 4;
const LANE_ALL: u32 = LANE_CAR | LANE_BIKE | LANE_AUTO | LANE_ERICK;

#[inline]
fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo { lo } else if v > hi { hi } else { v }
}

#[inline]
fn wrap_pos(v: f32, len: f32) -> f32 {
    let r = v % len;
    if r < 0.0 { r + len } else { r }
}

#[inline]
fn wrap_delta(a: f32, b: f32, len: f32) -> f32 {
    // Forward distance from `a` to `b` on a lane (mod len).
    wrap_pos(b - a, len)
}

/// Tiny deterministic xorshift32 PRNG.
#[derive(Clone)]
struct Rng(u32);

impl Rng {
    fn new(seed: u32) -> Self {
        let s = if seed == 0 { 0x9E37_79B9 } else { seed };
        Rng(s)
    }
    #[inline]
    fn next_u32(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
    #[inline]
    fn f32(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / 16_777_216.0
    }
    #[inline]
    fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.f32()
    }
    #[inline]
    fn usize(&mut self, n: usize) -> usize {
        if n == 0 { 0 } else { (self.next_u32() as usize) % n }
    }
}

// ---------------------------------------------------------------------------
// Polyline path (shared by traffic lanes and pedestrian paths)
// ---------------------------------------------------------------------------
#[derive(Clone)]
struct Path {
    pts: Vec<(f32, f32)>,
    cum: Vec<f32>,
    len: f32,
    speed: f32,
    flags: u32,
    closed: bool,
}

impl Path {
    fn new(points: &[f32], speed: f32, flags: u32, closed: bool) -> Option<Self> {
        if points.len() < 4 || points.len() % 2 != 0 {
            return None;
        }
        let mut pts: Vec<(f32, f32)> = Vec::with_capacity(points.len() / 2);
        for chunk in points.chunks_exact(2) {
            let p = (chunk[0], chunk[1]);
            if let Some(&last) = pts.last() {
                if (last.0 - p.0).abs() < 0.0001 && (last.1 - p.1).abs() < 0.0001 {
                    continue;
                }
            }
            pts.push(p);
        }
        if pts.len() < 2 {
            return None;
        }
        let mut cum = Vec::with_capacity(pts.len());
        cum.push(0.0);
        for i in 1..pts.len() {
            let d = ((pts[i].0 - pts[i - 1].0).powi(2) + (pts[i].1 - pts[i - 1].1).powi(2)).sqrt();
            cum.push(cum[i - 1] + d);
        }
        let mut len = *cum.last().unwrap();
        // For closed loops, drop duplicate end point and add closing length implicitly.
        let mut pts_out = pts;
        if closed && pts_out.len() > 2 {
            let first = pts_out[0];
            let last = *pts_out.last().unwrap();
            let close_d = ((first.0 - last.0).powi(2) + (first.1 - last.1).powi(2)).sqrt();
            if close_d < 0.05 {
                pts_out.pop();
                cum.pop();
            }
        }
        if pts_out.len() < 2 || len < 1.0 {
            return None;
        }
        // Recompute helper closed length including closing segment.
        if closed {
            let first = pts_out[0];
            let last = *pts_out.last().unwrap();
            let close_d = ((first.0 - last.0).powi(2) + (first.1 - last.1).powi(2)).sqrt();
            len = cum.last().copied().unwrap_or(0.0) + close_d;
        }
        Some(Path { pts: pts_out, cum, len, speed: speed.max(0.1), flags, closed })
    }

    /// Samples position, forward tangent (tx, tz) and returns yaw = atan2(tx, tz).
    fn sample(&self, s: f32) -> (f32, f32, f32, f32, f32) {
        let s = wrap_pos(s, self.len);
        let n = self.pts.len();
        // Find segment i where cum[i] <= s <= cum[i+1] (or wrap closing segment).
        let mut seg = n - 1;
        if s <= *self.cum.last().unwrap_or(&0.0) {
            // binary search over cumulative table
            let mut lo = 0usize;
            let mut hi = n - 1;
            while lo + 1 < hi {
                let mid = (lo + hi) / 2;
                if self.cum[mid] <= s { lo = mid; } else { hi = mid; }
            }
            seg = lo;
        }
        let a = self.pts[seg];
        let b = if seg + 1 < n {
            self.pts[seg + 1]
        } else if self.closed {
            self.pts[0]
        } else {
            // Open path wraps back to start; segment from last to first.
            self.pts[0]
        };
        let seg_len = ((b.0 - a.0).powi(2) + (b.1 - a.1).powi(2)).sqrt().max(0.0001);
        let seg_start = self.cum[seg];
        let t = clamp((s - seg_start) / seg_len, 0.0, 1.0);
        let x = a.0 + (b.0 - a.0) * t;
        let z = a.1 + (b.1 - a.1) * t;
        let tx = (b.0 - a.0) / seg_len;
        let tz = (b.1 - a.1) / seg_len;
        (x, z, tx, tz, tx.atan2(tz))
    }
}

// ---------------------------------------------------------------------------
// Spatial hash grid for dynamic agents
// ---------------------------------------------------------------------------
struct AgentGrid {
    cell: f32,
    min_x: f32,
    min_z: f32,
    cols: i32,
    rows: i32,
    heads: Vec<i32>,
    next: Vec<i32>,
}

impl AgentGrid {
    fn new(min_x: f32, min_z: f32, max_x: f32, max_z: f32, cell: f32) -> Self {
        let cols = (((max_x - min_x) / cell).ceil() as i32 + 1).clamp(4, 512);
        let rows = (((max_z - min_z) / cell).ceil() as i32 + 1).clamp(4, 512);
        AgentGrid {
            cell,
            min_x,
            min_z,
            cols,
            rows,
            heads: vec![-1; (cols * rows) as usize],
            next: Vec::new(),
        }
    }

    fn ensure(&mut self, min_x: f32, min_z: f32, max_x: f32, max_z: f32) {
        let want_cols = (((max_x - min_x) / self.cell).ceil() as i32 + 1).clamp(4, 512);
        let want_rows = (((max_z - min_z) / self.cell).ceil() as i32 + 1).clamp(4, 512);
        if want_cols != self.cols || want_rows != self.rows || (self.min_x - min_x).abs() > 1.0 || (self.min_z - min_z).abs() > 1.0 {
            self.min_x = min_x;
            self.min_z = min_z;
            self.cols = want_cols;
            self.rows = want_rows;
            self.heads.resize((want_cols * want_rows) as usize, -1);
            self.heads.fill(-1);
        }
    }

    #[inline]
    fn cell_coord(&self, x: f32, z: f32) -> (i32, i32) {
        let cx = ((x - self.min_x) / self.cell).floor() as i32;
        let cz = ((z - self.min_z) / self.cell).floor() as i32;
        (cx, cz)
    }

    fn rebuild(&mut self, positions: &[(f32, f32)]) {
        for h in self.heads.iter_mut() { *h = -1; }
        self.next.clear();
        self.next.resize(positions.len(), -1);
        let cols = self.cols;
        let rows = self.rows;
        for (i, &(x, z)) in positions.iter().enumerate() {
            let (mut cx, mut cz) = self.cell_coord(x, z);
            cx = cx.clamp(0, cols - 1);
            cz = cz.clamp(0, rows - 1);
            let idx = (cz * cols + cx) as usize;
            self.next[i] = self.heads[idx];
            self.heads[idx] = i as i32;
        }
    }

    /// Calls `f` for each index in cells intersecting the query circle.
    fn for_each_in_radius<F: FnMut(usize)>(&self, x: f32, z: f32, radius: f32, mut f: F) {
        let (cx0, cz0) = self.cell_coord(x - radius, z - radius);
        let (cx1, cz1) = self.cell_coord(x + radius, z + radius);
        let cx0 = cx0.max(0);
        let cz0 = cz0.max(0);
        let cx1 = cx1.min(self.cols - 1);
        let cz1 = cz1.min(self.rows - 1);
        for cz in cz0..=cz1 {
            for cx in cx0..=cx1 {
                let mut cur = self.heads[(cz * self.cols + cx) as usize];
                while cur >= 0 {
                    let idx = cur as usize;
                    f(idx);
                    cur = self.next[idx];
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Static colliders (oriented boxes) + collision grid
// ---------------------------------------------------------------------------
#[derive(Clone, Copy)]
struct Collider {
    x: f32,
    z: f32,
    hx: f32,
    hz: f32,
    rot: f32,
    cos: f32,
    sin: f32,
    bound_r: f32,
}

struct ColliderGrid {
    cell: f32,
    min_x: f32,
    min_z: f32,
    cols: i32,
    rows: i32,
    cells: Vec<Vec<u32>>,
    built: bool,
}

impl ColliderGrid {
    fn new() -> Self {
        ColliderGrid {
            cell: 48.0,
            min_x: -5000.0,
            min_z: -4000.0,
            cols: 0,
            rows: 0,
            cells: Vec::new(),
            built: false,
        }
    }

    fn rebuild(&mut self, colliders: &[Collider], bounds: (f32, f32, f32, f32)) {
        let (min_x, min_z, max_x, max_z) = bounds;
        self.min_x = min_x - 80.0;
        self.min_z = min_z - 80.0;
        self.cols = (((max_x - self.min_x + 80.0) / self.cell).ceil() as i32 + 1).clamp(4, 1024);
        self.rows = (((max_z - self.min_z + 80.0) / self.cell).ceil() as i32 + 1).clamp(4, 1024);
        self.cells = vec![Vec::new(); (self.cols * self.rows) as usize];
        for (i, c) in colliders.iter().enumerate() {
            let (cx0, cz0) = self.coord(c.x - c.bound_r, c.z - c.bound_r);
            let (cx1, cz1) = self.coord(c.x + c.bound_r, c.z + c.bound_r);
            for cz in cz0.max(0)..=cz1.min(self.rows - 1) {
                for cx in cx0.max(0)..=cx1.min(self.cols - 1) {
                    self.cells[(cz * self.cols + cx) as usize].push(i as u32);
                }
            }
        }
        self.built = true;
    }

    #[inline]
    fn coord(&self, x: f32, z: f32) -> (i32, i32) {
        (((x - self.min_x) / self.cell).floor() as i32, ((z - self.min_z) / self.cell).floor() as i32)
    }
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------
#[derive(Clone)]
struct Vehicle {
    lane: u16,
    s: f32,
    speed: f32,
    base_speed: f32,
    kind: u8,
    color: u8,
    plate_district: u8,
    plate_letters: u16,
    plate_number: u16,
    half_len: f32,
    brake: f32,
    x: f32,
    z: f32,
    yaw: f32,
}

#[derive(Clone)]
struct Ped {
    path: i32, // -1 => idle vendor
    s: f32,
    dir: f32,
    speed: f32,
    kind: u8,
    variant: u8,
    phase: f32,
    lateral: f32,
    wander: f32,
    x: f32,
    z: f32,
    yaw: f32,
    idle_yaw: f32,
    moving: bool,
}

#[derive(Clone, Copy)]
struct Chunk {
    x: f32,
    z: f32,
    half: f32,
}

#[derive(Clone, Copy)]
struct IdleSpot {
    x: f32,
    z: f32,
    yaw: f32,
    variant: u32,
}

// ---------------------------------------------------------------------------
// Public simulation object
// ---------------------------------------------------------------------------
#[wasm_bindgen]
pub struct Simulation {
    rng: Rng,
    time: f32,
    lanes: Vec<Path>,
    ped_paths: Vec<Path>,
    idle_spots: Vec<IdleSpot>,
    vehicles: Vec<Vehicle>,
    peds: Vec<Ped>,
    colliders: Vec<Collider>,
    collider_grid: ColliderGrid,
    veh_grid: AgentGrid,
    ped_grid: AgentGrid,
    veh_pos: Vec<(f32, f32)>,
    ped_pos: Vec<(f32, f32)>,
    chunks: Vec<Chunk>,
    bounds: (f32, f32, f32, f32),
    bounds_set: bool,
}

#[wasm_bindgen]
impl Simulation {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Simulation {
        let bounds = (-4500.0, -3500.0, 4500.0, 3500.0);
        let veh_grid = AgentGrid::new(bounds.0, bounds.1, bounds.2, bounds.3, 32.0);
        let ped_grid = AgentGrid::new(bounds.0, bounds.1, bounds.2, bounds.3, 32.0);
        Simulation {
            rng: Rng::new(seed),
            time: 0.0,
            lanes: Vec::new(),
            ped_paths: Vec::new(),
            idle_spots: Vec::new(),
            vehicles: Vec::new(),
            peds: Vec::new(),
            colliders: Vec::new(),
            collider_grid: ColliderGrid::new(),
            veh_grid,
            ped_grid,
            veh_pos: Vec::new(),
            ped_pos: Vec::new(),
            chunks: Vec::new(),
            bounds,
            bounds_set: false,
        }
    }

    /// Reset all world data (keeps the object alive for map reloads).
    pub fn clear_world(&mut self) {
        self.lanes.clear();
        self.ped_paths.clear();
        self.idle_spots.clear();
        self.vehicles.clear();
        self.peds.clear();
        self.colliders.clear();
        self.chunks.clear();
        self.collider_grid.built = false;
        self.time = 0.0;
        self.bounds_set = false;
    }

    pub fn set_bounds(&mut self, min_x: f32, min_z: f32, max_x: f32, max_z: f32) {
        self.bounds = (min_x, min_z, max_x, max_z);
        self.bounds_set = true;
        self.veh_grid.ensure(min_x - 60.0, min_z - 60.0, max_x + 60.0, max_z + 60.0);
        self.ped_grid.ensure(min_x - 60.0, min_z - 60.0, max_x + 60.0, max_z + 60.0);
    }

    /// Adds a lane polyline. `points` = [x0,z0,x1,z1,...]. Flags: bit0 car, bit1 bike, bit2 auto, bit3 e-rickshaw, bit4 bus.
    pub fn add_lane(&mut self, points: Vec<f32>, speed: f32, flags: u32, closed: bool) -> u32 {
        if let Some(p) = Path::new(&points, speed, flags | LANE_ALL, closed) {
            self.lanes.push(p);
            (self.lanes.len() - 1) as u32
        } else {
            u32::MAX
        }
    }

    /// Adds a pedestrian sidewalk/park path. Flags: bit0 promenade, bit1 park lawn, bit2 market.
    pub fn add_ped_path(&mut self, points: Vec<f32>, flags: u32, closed: bool) -> u32 {
        if let Some(p) = Path::new(&points, 1.3, flags, closed) {
            self.ped_paths.push(p);
            (self.ped_paths.len() - 1) as u32
        } else {
            u32::MAX
        }
    }

    pub fn add_idle_spot(&mut self, x: f32, z: f32, yaw: f32, variant: u32) {
        self.idle_spots.push(IdleSpot { x, z, yaw, variant });
    }

    /// Static oriented-box collider (buildings, landmark bases, walls).
    pub fn add_collider(&mut self, x: f32, z: f32, hx: f32, hz: f32, rot: f32) {
        let cos = rot.cos();
        let sin = rot.sin();
        let bound_r = (hx * hx + hz * hz).sqrt();
        self.colliders.push(Collider { x, z, hx, hz, rot, cos, sin, bound_r });
        self.collider_grid.built = false;
    }

    pub fn collider_count(&self) -> u32 {
        self.colliders.len() as u32
    }

    /// Spawns traffic across all lanes. Vehicles are stable-indexed for InstancedMesh use.
    pub fn spawn_traffic(&mut self, count: u32, seed: u32) {
        self.rng = Rng::new(seed ^ 0xA53C_9E17);
        self.vehicles.clear();
        if self.lanes.is_empty() || count == 0 {
            self.veh_pos.clear();
            return;
        }
        // Precompute lane lengths and a total for proportional allocation.
        let total_len: f32 = self.lanes.iter().map(|l| l.len.max(60.0)).sum();
        let mut per_lane: Vec<f32> = self.lanes.iter().map(|l| l.len.max(60.0) / total_len * count as f32).collect();
        let mut remainder = count as i32 - per_lane.iter().map(|v| v.floor() as i32).sum::<i32>();
        let mut cursor = 0usize;
        while remainder > 0 && !self.lanes.is_empty() {
            per_lane[cursor % self.lanes.len()] += 1.0;
            cursor += 1;
            remainder -= 1;
        }
        // Shuffle lane order so extras are spread out deterministically.
        let n_lanes = self.lanes.len();
        let mut order: Vec<usize> = (0..n_lanes).collect();
        for i in (1..order.len()).rev() {
            let j = self.rng.usize(i + 1);
            order.swap(i, j);
        }
        let mut spawned = 0u32;
        for &li in &order {
            let n = per_lane[li].floor() as u32;
            if n == 0 { continue; }
            let lane_len = self.lanes[li].len;
            let flags = self.lanes[li].flags;
            let spacing = lane_len / n as f32;
            for k in 0..n {
                let kind = self.pick_vehicle_kind(flags, lane_len, spawned);
                let (half_len, len_factor) = match kind {
                    KIND_BUS => (5.2, 0.62),
                    KIND_CAR => (2.1, 0.92),
                    KIND_AUTO => (1.35, 0.85),
                    KIND_ERICK => (1.35, 0.72),
                    _ => (1.0, 0.95),
                };
                // Keep vehicles from spawning on top of each other: spacing naturally separates them.
                let base = spacing * k as f32 + self.rng.range(0.0, (spacing * 0.35).min(6.0));
                let s = wrap_pos(base + self.rng.range(0.0, 3.0), lane_len);
                let lane_speed = self.lanes[li].speed;
                let base_speed = (lane_speed * len_factor * self.rng.range(0.82, 1.05)).max(2.2);
                let district = [1u8, 1, 1, 1, 1, 1, 1, 1, 6, 7, 9, 10, 28, 33, 34, 37, 38, 45, 49, 50, 55, 56][self.rng.usize(22)];
                let letters = self.rng.next_u32() as u16 % 676; // 2 letters A..Z
                let number = (self.rng.next_u32() % 10000) as u16;
                let color = if kind == KIND_CAR { self.rng.usize(8) as u8 } else { self.rng.usize(6) as u8 };
                let (x, z, _, _, yaw) = self.lanes[li].sample(s);
                self.vehicles.push(Vehicle {
                    lane: li as u16, s, speed: base_speed, base_speed, kind, color,
                    plate_district: district, plate_letters: letters, plate_number: number,
                    half_len, brake: 0.0, x, z, yaw,
                });
                spawned += 1;
            }
        }
        self.veh_pos = self.vehicles.iter().map(|v| (v.x, v.z)).collect();
        self.rebuild_vehicle_grid();
    }

    fn pick_vehicle_kind(&mut self, flags: u32, lane_len: f32, index: u32) -> u8 {
        let allow_bus = flags & LANE_BUS != 0 && lane_len > 280.0;
        // Slight deterministic weaving so types aren't clustered.
        let r = (self.rng.f32() + (index as f32 * 0.618_034).fract()) * 0.5;
        let r = r.clamp(0.0, 0.9999);
        if r < 0.30 { KIND_BIKE }
        else if r < 0.58 { KIND_CAR }
        else if r < 0.78 { KIND_AUTO }
        else if r < 0.92 { KIND_ERICK }
        else if allow_bus { KIND_BUS } else { KIND_AUTO }
    }

    /// Spawns pedestrians on pedestrian paths + vendors at idle spots.
    pub fn spawn_pedestrians(&mut self, count: u32, seed: u32) {
        self.rng = Rng::new(seed ^ 0x51ED_270B);
        self.peds.clear();
        // Vendors first.
        for spot in &self.idle_spots {
            let variant = self.rng.usize(6) as u8;
            let kind = if (spot.variant & 1) == 0 { 2 } else { 2 };
            self.peds.push(Ped {
                path: -1, s: 0.0, dir: 1.0, speed: 0.0, kind, variant,
                phase: self.rng.range(0.0, 6.28), lateral: 0.0, wander: self.rng.range(0.0, 6.28),
                x: spot.x, z: spot.z, yaw: spot.yaw, idle_yaw: spot.yaw, moving: false,
            });
        }
        let vendor_count = self.peds.len() as u32;
        if self.ped_paths.is_empty() || count <= vendor_count {
            self.ped_pos = self.peds.iter().map(|p| (p.x, p.z)).collect();
            return;
        }
        let walkers = count - vendor_count;
        let total_weight: f32 = self.ped_paths.iter().map(|p| {
            let mut w = 1.0;
            if p.flags & 1 != 0 { w = 1.6; }
            if p.flags & 2 != 0 { w = 2.2; }
            if p.flags & 4 != 0 { w = 1.5; }
            w
        }).sum();
        let mut spawned = 0u32;
        for (pi, path) in self.ped_paths.iter().enumerate() {
            let mut w = 1.0;
            if path.flags & 1 != 0 { w = 1.6; }
            if path.flags & 2 != 0 { w = 2.2; }
            if path.flags & 4 != 0 { w = 1.5; }
            let share = (w / total_weight) * walkers as f32;
            let n = (share.floor() as u32).max(if spawned < walkers { 1 } else { 0 });
            let n = n.min(walkers - spawned);
            for k in 0..n {
                let path_len = path.len;
                let open = !path.closed;
                let s = if open {
                    // Avoid the very edges so ping-pong starts inside.
                    path_len * (0.04 + 0.92 * ((k as f32 + self.rng.f32()) / n.max(1) as f32))
                } else {
                    wrap_pos(path_len * ((k as f32 + self.rng.f32()) / n.max(1) as f32), path_len)
                };
                let kind_roll = self.rng.f32();
                let kind = if kind_roll < 0.54 { 0u8 } else if kind_roll < 0.92 { 1u8 } else { 3u8 };
                let variant = self.rng.usize(8) as u8;
                let base_speed = match kind {
                    3 => self.rng.range(1.15, 1.55),
                    1 => self.rng.range(0.78, 1.18),
                    _ => self.rng.range(0.9, 1.4),
                };
                let dir = if self.rng.f32() < 0.5 { 1.0 } else { -1.0 };
                let lateral = self.rng.range(-0.55, 0.55);
                let phase = self.rng.range(0.0, 6.28);
                let wander = self.rng.range(0.0, 6.28);
                let (x, z, _, _, yaw) = path.sample(s);
                self.peds.push(Ped {
                    path: pi as i32, s, dir, speed: base_speed, kind, variant, phase, lateral, wander,
                    x, z, yaw, idle_yaw: yaw, moving: true,
                });
                spawned += 1;
                if spawned >= walkers { break; }
            }
            if spawned >= walkers { break; }
        }
        self.ped_pos = self.peds.iter().map(|p| (p.x, p.z)).collect();
        self.rebuild_ped_grid();
    }

    /// One simulation step. `player_speed` is used so traffic slows for the player ahead.
    pub fn update(&mut self, dt: f32, player_x: f32, player_z: f32, player_speed: f32, driving: bool) {
        let dt = clamp(dt, 0.001, 0.05);
        self.time += dt;
        self.rebuild_vehicle_grid();
        self.rebuild_ped_grid();
        self.update_vehicles(dt, player_x, player_z, player_speed, driving);
        self.update_peds(dt, player_x, player_z, driving);

        // Refresh positions for queries (cheap copy).
        self.veh_pos.clear();
        self.veh_pos.extend(self.vehicles.iter().map(|v| (v.x, v.z)));
        self.ped_pos.clear();
        self.ped_pos.extend(self.peds.iter().map(|p| (p.x, p.z)));
        self.rebuild_vehicle_grid();
        self.rebuild_ped_grid();
    }

    fn update_vehicles(&mut self, dt: f32, player_x: f32, player_z: f32, player_speed: f32, driving: bool) {
        let n = self.vehicles.len();
        if n == 0 { return; }
        // Pass 1: compute following targets using current positions.
        let mut targets: Vec<f32> = Vec::with_capacity(n);
        let mut brakes: Vec<f32> = Vec::with_capacity(n);
        for i in 0..n {
            let v = &self.vehicles[i];
            let lane = &self.lanes[v.lane as usize];
            let lane_len = lane.len;
            let mut target = v.base_speed;
            let mut nearest_gap = f32::MAX;
            // Find leader on the same lane (including loop-around).
            for j in 0..n {
                if i == j { continue; }
                let o = &self.vehicles[j];
                if o.lane != v.lane { continue; }
                let mut d = wrap_delta(v.s, o.s, lane_len);
                if d < 0.2 { d += lane_len; } // nearly same spot -> treat as ahead around the loop
                let gap = d - (v.half_len + o.half_len + 1.7);
                if d > 0.01 && gap < nearest_gap {
                    nearest_gap = gap;
                    if gap < 0.0 {
                        target = 0.0;
                    } else {
                        let follow = o.speed * clamp(gap / 9.0, 0.25, 1.0);
                        let close = clamp(gap / 5.0, 0.0, 1.0);
                        target = target.min(o.speed * 0.92 + (follow - o.speed * 0.92) * close);
                        if gap < 6.0 { target = target.min(follow); }
                    }
                }
            }
            // Yield to the player when they are close in front (not when inside a car — cars are solid too).
            let fx = v.yaw.sin();
            let fz = v.yaw.cos();
            let rx = player_x - v.x;
            let rz = player_z - v.z;
            let along = rx * fx + rz * fz;
            let across = (rx * fz - rz * fx).abs();
            let look = if driving { 12.0 } else { 9.0 };
            let half_lane = if driving { 2.4 } else { 1.6 };
            if along > 0.5 && along < look && across < half_lane && v.speed > 0.6 {
                let obstacle = if driving { player_speed.max(0.0) } else { 0.0 };
                let gap = along - (v.half_len + 1.2);
                let brake_zone = clamp(gap / 5.0, 0.0, 1.0);
                target = target.min(obstacle * brake_zone + (0.15 * brake_zone));
            }
            targets.push(target);
            let braking = if target < v.speed - 0.15 { 1.0 } else { 0.0 };
            brakes.push(braking);
        }
        // Pass 2: integrate speed and position.
        for i in 0..n {
            let target = targets[i];
            let v = &mut self.vehicles[i];
            let dv = target - v.speed;
            if dv > 0.0 {
                v.speed += dv.min(2.6 * dt + 0.02);
            } else {
                v.speed += dv.max(-7.5 * dt - 0.02);
            }
            v.speed = v.speed.max(0.0);
            if v.speed < 0.02 { v.speed = 0.0; }
            // Smooth braking light.
            let want_brake = brakes[i];
            v.brake += (want_brake - v.brake) * clamp(dt * 7.0, 0.0, 1.0);
            let lane_idx = v.lane as usize;
            let lane_len = self.lanes[lane_idx].len;
            v.s = wrap_pos(v.s + v.speed * dt, lane_len);
            let (x, z, _, _, yaw) = self.lanes[lane_idx].sample(v.s);
            // Small lateral weave for two-wheelers, baked in lane data by JS; keep lane center.
            v.x = x;
            v.z = z;
            v.yaw = yaw;
        }
    }

    fn update_peds(&mut self, dt: f32, player_x: f32, player_z: f32, driving: bool) {
        let time = self.time;
        let n = self.peds.len();
        if n == 0 { return; }
        // Move the pedestrian vector out so the grid + other peds can be read while one is updated.
        let mut peds = std::mem::take(&mut self.peds);
        let mut avoid_x = 0.0f32;
        let mut avoid_z = 0.0f32;
        let mut avoid_count = 0u32;
        let mut veh_push_x = 0.0f32;
        let mut veh_push_z = 0.0f32;

        for i in 0..n {
            avoid_x = 0.0; avoid_z = 0.0; avoid_count = 0;
            veh_push_x = 0.0; veh_push_z = 0.0;

            let (path_idx, kind_phase_add) = {
                let p = &peds[i];
                if p.path < 0 {
                    (p.path, 0.0f32)
                } else {
                    let path = &self.ped_paths[p.path as usize];
                    let add = if path.closed { p.speed } else { p.speed };
                    (p.path, add)
                }
            };

            let mut x;
            let mut z;
            let mut yaw;
            let mut phase;
            let mut idle_yaw;
            let mut move_mode: i8; // 1 walking, 0 idle
            if path_idx < 0 {
                let p = &mut peds[i];
                p.phase += dt * 1.2;
                idle_yaw = p.idle_yaw;
                p.yaw = idle_yaw + (time * 0.45 + p.wander).sin() * 0.12;
                continue;
            } else {
                let pi = path_idx as usize;
                // 1) Advance position along the path.
                let (s_new, dir_new, moving_flag) = {
                    let p = &peds[i];
                    let path = &self.ped_paths[pi];
                    if path.closed {
                        (wrap_pos(p.s + p.speed * dt, path.len), p.dir, true)
                    } else {
                        let mut s = p.s + p.dir * p.speed * dt;
                        let mut dir = p.dir;
                        if s > path.len - 0.4 { s = path.len - 0.4; dir = -1.0; }
                        else if s < 0.4 { s = 0.4; dir = 1.0; }
                        (s, dir, true)
                    }
                };
                // 2) Sample base point and build the candidate position.
                let (bx, bz, tx, tz, base_yaw) = self.ped_paths[pi].sample(s_new);
                let (lateral, wander, speed, phase_old) = {
                    let p = &peds[i];
                    (p.lateral, p.wander, p.speed, p.phase)
                };
                let _ = kind_phase_add;
                let side = lateral + (time * 0.37 + wander).sin() * 0.22;
                x = bx + tz * side;
                z = bz + (-tx) * side;
                yaw = if dir_new >= 0.0 { base_yaw } else { base_yaw + std::f32::consts::PI };
                phase = phase_old + dt * (4.3 + speed * 1.6);
                move_mode = if moving_flag { 1 } else { 0 };
                idle_yaw = yaw;

                // 3) Local pedestrian avoidance via the spatial hash (read-only view of peds).
                let ped_slice: &[Ped] = &peds;
                self.ped_grid.for_each_in_radius(x, z, 1.35, |j| {
                    if j == i || j >= ped_slice.len() { return; }
                    let other = &ped_slice[j];
                    let dx = x - other.x;
                    let dz = z - other.z;
                    let d2 = dx * dx + dz * dz;
                    if d2 > 0.0004 && d2 < 1.32 * 1.32 {
                        let d = d2.sqrt();
                        let w = (1.32 - d) / 1.32;
                        avoid_x += (dx / d) * w;
                        avoid_z += (dz / d) * w;
                        avoid_count += 1;
                    }
                });
                if avoid_count > 0 {
                    x += avoid_x / avoid_count as f32 * 0.75;
                    z += avoid_z / avoid_count as f32 * 0.75;
                }
                // 4) Step aside for slow/stationary vehicles.
                let vehicles: &[Vehicle] = &self.vehicles;
                self.veh_grid.for_each_in_radius(x, z, 3.2, |j| {
                    if j >= vehicles.len() { return; }
                    let v = &vehicles[j];
                    if v.speed < 3.2 {
                        let dx = x - v.x;
                        let dz = z - v.z;
                        let d2 = dx * dx + dz * dz;
                        if d2 > 0.001 && d2 < 10.24 {
                            let d = d2.sqrt();
                            let w = (3.2 - d) / 3.2;
                            veh_push_x += (dx / d) * w * 0.9;
                            veh_push_z += (dz / d) * w * 0.9;
                        }
                    }
                });
                x += veh_push_x;
                z += veh_push_z;
                // 5) Never walk through the player.
                let pdx = x - player_x;
                let pdz = z - player_z;
                let pd2 = pdx * pdx + pdz * pdz;
                let min_r = if driving { 2.6 } else { 0.85 };
                if pd2 > 0.0004 && pd2 < min_r * min_r {
                    let d = pd2.sqrt();
                    let w = (min_r - d) / min_r;
                    x += (pdx / d) * w * 0.9;
                    z += (pdz / d) * w * 0.9;
                }
                let p = &mut peds[i];
                p.s = s_new;
                p.dir = dir_new;
                p.phase = phase;
                p.moving = move_mode == 1;
                p.x = x;
                p.z = z;
                p.yaw = yaw;
                let _ = idle_yaw;
            }
        }
        self.peds = peds;
    }

    fn rebuild_vehicle_grid(&mut self) {
        let pairs: Vec<(f32, f32)> = self.vehicles.iter().map(|v| (v.x, v.z)).collect();
        self.veh_pos = pairs;
        self.veh_grid.rebuild(&self.veh_pos);
    }

    fn rebuild_ped_grid(&mut self) {
        let pairs: Vec<(f32, f32)> = self.peds.iter().map(|p| (p.x, p.z)).collect();
        self.ped_pos = pairs;
        self.ped_grid.rebuild(&self.ped_pos);
    }

    // -----------------------------------------------------------------------
    // State accessors (packed Float32Arrays for zero-allocation-ish rendering)
    // -----------------------------------------------------------------------
    pub fn vehicle_states(&self) -> Vec<f32> {
        let mut out = Vec::with_capacity(self.vehicles.len() * VEH_STRIDE);
        for v in &self.vehicles {
            out.push(v.kind as f32);
            out.push(v.x);
            out.push(v.z);
            out.push(v.yaw);
            out.push(v.speed);
            out.push(v.color as f32);
            out.push(v.plate_district as f32);
            out.push(v.plate_letters as f32);
            out.push(v.plate_number as f32);
            out.push(v.brake);
        }
        out
    }

    pub fn vehicle_stride(&self) -> usize { VEH_STRIDE }

    pub fn ped_states(&self) -> Vec<f32> {
        let mut out = Vec::with_capacity(self.peds.len() * PED_STRIDE);
        for p in &self.peds {
            out.push(p.kind as f32);
            out.push(p.variant as f32);
            out.push(p.x);
            out.push(p.z);
            out.push(p.yaw);
            out.push(p.phase);
            out.push(if p.moving { 1.0 } else { 0.0 });
            out.push(p.speed);
        }
        out
    }

    pub fn ped_stride(&self) -> usize { PED_STRIDE }

    pub fn stats(&self) -> Vec<f32> {
        vec![
            self.vehicles.len() as f32,
            self.peds.len() as f32,
            self.lanes.len() as f32,
            self.colliders.len() as f32,
            self.chunks.len() as f32,
            self.time,
            (self.veh_grid.cols * self.veh_grid.rows) as f32,
        ]
    }

    /// Nearest ambient traffic vehicle to a point, via the spatial hash grid.
    /// Returns [vehicleIndex, distance] or [-1, -1].
    pub fn nearest_vehicle(&self, x: f32, z: f32, radius: f32) -> Vec<f32> {
        let mut best = -1i32;
        let mut best_d2 = radius * radius;
        self.veh_grid.for_each_in_radius(x, z, radius, |j| {
            if j >= self.veh_pos.len() { return; }
            let p = self.veh_pos[j];
            let d2 = (p.0 - x).powi(2) + (p.1 - z).powi(2);
            if d2 <= best_d2 { best_d2 = d2; best = j as i32; }
        });
        vec![best as f32, if best >= 0 { best_d2.sqrt() } else { -1.0 }]
    }

    pub fn nearest_ped(&self, x: f32, z: f32, radius: f32) -> Vec<f32> {
        let mut best = -1i32;
        let mut best_d2 = radius * radius;
        self.ped_grid.for_each_in_radius(x, z, radius, |j| {
            if j >= self.ped_pos.len() { return; }
            let p = self.ped_pos[j];
            let d2 = (p.0 - x).powi(2) + (p.1 - z).powi(2);
            if d2 <= best_d2 { best_d2 = d2; best = j as i32; }
        });
        vec![best as f32, if best >= 0 { best_d2.sqrt() } else { -1.0 }]
    }

    /// All vehicles within `radius` (packed [index, distance, ...]) for audio / near effects.
    pub fn vehicles_in_radius(&self, x: f32, z: f32, radius: f32) -> Vec<f32> {
        let mut out = Vec::new();
        let r2 = radius * radius;
        self.veh_grid.for_each_in_radius(x, z, radius, |j| {
            if j >= self.veh_pos.len() { return; }
            let p = self.veh_pos[j];
            let d2 = (p.0 - x).powi(2) + (p.1 - z).powi(2);
            if d2 <= r2 { out.push(j as f32); out.push(d2.sqrt()); }
        });
        out
    }

    // -----------------------------------------------------------------------
    // Circle vs. OBB collision resolution + bounds clamp
    // -----------------------------------------------------------------------
    /// Resolves a circle against all static oriented-box colliders and playable bounds.
    /// Returns [x, z, hit(0|1)].
    pub fn resolve_circle(&mut self, x: f32, z: f32, radius: f32, apply_bounds: bool) -> Vec<f32> {
        if !self.collider_grid.built { self.rebuild_collider_grid(); }
        let mut px = x;
        let mut pz = z;
        let mut hit = 0.0f32;
        // Gather nearby colliders using a generous radius to account for multi-pass pushes.
        let mut nearby: Vec<u32> = Vec::new();
        let reach = radius + 2.5;
        let grid = &self.collider_grid;
        let (cx0, cz0) = grid.coord(px - reach, pz - reach);
        let (cx1, cz1) = grid.coord(px + reach, pz + reach);
        for cz in cz0.max(0)..=cz1.min(grid.rows - 1) {
            for cx in cx0.max(0)..=cx1.min(grid.cols - 1) {
                for &ci in &grid.cells[(cz * grid.cols + cx) as usize] {
                    nearby.push(ci);
                }
            }
        }
        nearby.sort_unstable();
        nearby.dedup();
        for _pass in 0..3 {
            let mut any = false;
            for &ci in &nearby {
                let c = &self.colliders[ci as usize];
                if (px - c.x).abs() > c.bound_r + reach + 2.0 || (pz - c.z).abs() > c.bound_r + reach + 2.0 {
                    continue;
                }
                let dx = px - c.x;
                let dz = pz - c.z;
                // World → OBB local (inverse of rotation.y = rot).
                let lx = dx * c.cos - dz * c.sin;
                let lz = dx * c.sin + dz * c.cos;
                let qx = clamp(lx, -c.hx, c.hx);
                let qz = clamp(lz, -c.hz, c.hz);
                let mut ox = lx - qx;
                let mut oz = lz - qz;
                let d2 = ox * ox + oz * oz;
                if d2 >= radius * radius - 0.00001 {
                    // Outside and far enough. Edge case: exactly touching counts as no push needed.
                    if d2 > radius * radius { continue; }
                    if d2 > 0.0 { continue; }
                }
                if d2 > 1e-8 {
                    // Outside the box but overlapping: push along closest-point normal.
                    let d = d2.sqrt();
                    let push = radius - d + 0.001;
                    ox = (ox / d) * push;
                    oz = (oz / d) * push;
                } else {
                    // Center is inside (or exactly on) the expanded box: exit through nearest face.
                    let pen_x = c.hx - lx.abs() + radius;
                    let pen_z = c.hz - lz.abs() + radius;
                    if pen_x < pen_z {
                        ox = if lx >= 0.0 { pen_x + 0.001 } else { -(pen_x + 0.001) };
                        oz = 0.0;
                    } else {
                        oz = if lz >= 0.0 { pen_z + 0.001 } else { -(pen_z + 0.001) };
                        ox = 0.0;
                    }
                }
                // Local → world push.
                px += ox * c.cos + oz * c.sin;
                pz += -ox * c.sin + oz * c.cos;
                any = true;
                hit = 1.0;
            }
            if !any { break; }
        }
        if apply_bounds && self.bounds_set {
            let (min_x, min_z, max_x, max_z) = self.bounds;
            let nx = clamp(px, min_x + radius, max_x - radius);
            let nz = clamp(pz, min_z + radius, max_z - radius);
            if (nx - px).abs() > 0.0001 || (nz - pz).abs() > 0.0001 {
                px = nx;
                pz = nz;
                hit = 1.0;
            }
        }
        vec![px, pz, hit]
    }

    fn rebuild_collider_grid(&mut self) {
        let bounds = if self.bounds_set { self.bounds } else { (-4500.0, -3500.0, 4500.0, 3500.0) };
        self.collider_grid.rebuild(&self.colliders, bounds);
    }

    // -----------------------------------------------------------------------
    // Chunk streaming & 3-tier LOD priority decisions
    // -----------------------------------------------------------------------
    pub fn add_chunk(&mut self, x: f32, z: f32, half: f32) -> u32 {
        self.chunks.push(Chunk { x, z, half });
        (self.chunks.len() - 1) as u32
    }

    pub fn chunk_count(&self) -> u32 { self.chunks.len() as u32 }

    /// Returns packed [chunkIndex, lod, priority, distance] sorted near-first.
    /// LOD 0 = near (full micro-details), 1 = mid, 2 = far silhouette.
    /// Chunks outside `far` or clearly behind the viewer are omitted (culled).
    pub fn chunk_lods(&self, view_x: f32, view_z: f32, dir_x: f32, dir_z: f32, near: f32, mid: f32, far: f32) -> Vec<f32> {
        let dl = (dir_x * dir_x + dir_z * dir_z).sqrt();
        let (dxn, dzn) = if dl > 1e-5 { (dir_x / dl, dir_z / dl) } else { (0.0, 1.0) };
        let mut rows: Vec<(f32, f32, u32, f32, f32)> = Vec::with_capacity(self.chunks.len());
        for (i, c) in self.chunks.iter().enumerate() {
            let dx = c.x - view_x;
            let dz = c.z - view_z;
            let center_d = (dx * dx + dz * dz).sqrt();
            let d = (center_d - c.half * 0.62).max(0.0);
            if d > far + c.half * 0.2 { continue; }
            let align = if center_d > 0.01 { (dx * dxn + dz * dzn) / center_d } else { 1.0 };
            let behind = align < -0.22;
            // Cull clearly-behind chunks beyond the near ring.
            if d > near * 1.05 && behind { continue; }
            let lod: u32 = if d <= near {
                0
            } else if d <= mid {
                1
            } else {
                2
            };
            let priority = d * (1.0 - 0.18 * align.max(0.0));
            rows.push((lod as f32, priority, i as u32, lod as f32, d));
        }
        rows.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal).then(a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal)));
        let mut out = Vec::with_capacity(rows.len() * 4);
        for (_, priority, i, lod, d) in rows {
            out.push(i as f32);
            out.push(lod);
            out.push(priority);
            out.push(d);
        }
        out
    }
}

// ---------------------------------------------------------------------------
// Save codec — validation, CRC32, LZSS compression
// ---------------------------------------------------------------------------
const SAVE_MAGIC: &[u8; 4] = b"KIS1";
const SAVE_MAX_BYTES: usize = 65536;

fn crc32(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFF_FFFF;
    for &b in data {
        crc ^= b as u32;
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

fn lzss_compress(input: &[u8]) -> Vec<u8> {
    let mut out: Vec<u8> = Vec::with_capacity(input.len() + input.len() / 8 + 8);
    let mut i = 0usize;
    while i < input.len() {
        let flag_pos = out.len();
        out.push(0u8);
        let mut flags = 0u8;
        for bit in 0..8 {
            if i >= input.len() { break; }
            let win_start = i.saturating_sub(4095);
            let max_len = (input.len() - i).min(18);
            let mut best_len = 0usize;
            let mut best_off = 0usize;
            if max_len >= 3 {
                for j in (win_start..i).rev() {
                    if input[j] != input[i] { continue; }
                    let mut l = 1usize;
                    while l < max_len && input[j + l] == input[i + l] { l += 1; }
                    if l > best_len {
                        best_len = l;
                        best_off = i - j;
                        if l == 18 { break; }
                    }
                }
            }
            if best_len >= 3 && best_off >= 1 && best_off <= 4095 {
                flags |= 1u8 << bit;
                let token: u16 = (((best_off as u16) & 0x0FFF) << 4) | (((best_len - 3) as u16) & 0x000F);
                out.extend_from_slice(&token.to_le_bytes());
                i += best_len;
            } else {
                out.push(input[i]);
                i += 1;
            }
        }
        out[flag_pos] = flags;
    }
    out
}

fn lzss_decompress(comp: &[u8], expected_len: usize) -> Option<Vec<u8>> {
    if expected_len > SAVE_MAX_BYTES { return None; }
    let mut out: Vec<u8> = Vec::with_capacity(expected_len);
    let mut pos = 0usize;
    while pos < comp.len() && out.len() < expected_len {
        let flags = comp[pos];
        pos += 1;
        for bit in 0..8 {
            if out.len() >= expected_len { break; }
            if flags & (1u8 << bit) != 0 {
                if pos + 1 >= comp.len() { return None; }
                let token = u16::from_le_bytes([comp[pos], comp[pos + 1]]);
                pos += 2;
                let off = ((token >> 4) & 0x0FFF) as usize;
                let len = ((token & 0x000F) as usize) + 3;
                if off == 0 || off > out.len() { return None; }
                for _ in 0..len {
                    if out.len() >= expected_len { break; }
                    let b = out[out.len() - off];
                    out.push(b);
                }
            } else {
                if pos >= comp.len() { return None; }
                out.push(comp[pos]);
                pos += 1;
            }
        }
    }
    if out.len() == expected_len { Some(out) } else { None }
}

/// Generic LZSS compression for browser storage experiments.
#[wasm_bindgen]
pub fn compress_bytes(data: &[u8]) -> Vec<u8> {
    let body = lzss_compress(data);
    let mut out = Vec::with_capacity(4 + body.len());
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    out
}

/// Decompresses output from `compress_bytes`.
#[wasm_bindgen]
pub fn decompress_bytes(data: &[u8]) -> Vec<u8> {
    if data.len() < 5 { return Vec::new(); }
    let expected = u32::from_le_bytes([data[0], data[1], data[2], data[3]]) as usize;
    lzss_decompress(&data[4..], expected).unwrap_or_default()
}

#[wasm_bindgen]
pub fn crc32_bytes(data: &[u8]) -> u32 {
    crc32(data)
}

/// Pack a compact save state. `meta` is a fixed schema of 18+ little-endian f32 values
/// (see src/wasm/simCore.ts). Output: "KIS1" + u32 orig_len + LZSS(payload + CRC32).
#[wasm_bindgen]
pub fn encode_save(meta: &[f32]) -> Vec<u8> {
    if meta.is_empty() || meta.len() > 512 { return Vec::new(); }
    let mut payload = Vec::with_capacity(meta.len() * 4 + 4);
    for v in meta {
        payload.extend_from_slice(&v.to_le_bytes());
    }
    // Sanitize non-finite values before hashing so corrupt JS state never persists.
    let mut clean = Vec::with_capacity(payload.len());
    for chunk in payload.chunks_exact(4) {
        let v = f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
        let v = if v.is_finite() { v } else { 0.0 };
        clean.extend_from_slice(&v.to_le_bytes());
    }
    let sum = crc32(&clean);
    clean.extend_from_slice(&sum.to_le_bytes());
    let body = lzss_compress(&clean);
    let mut out = Vec::with_capacity(8 + body.len());
    out.extend_from_slice(SAVE_MAGIC);
    out.extend_from_slice(&(clean.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    out
}

/// Validates + decompresses an `encode_save` blob. Returns meta values, or an empty
/// array when the magic, checksum or payload is corrupt.
#[wasm_bindgen]
pub fn decode_save(data: &[u8]) -> Vec<f32> {
    if data.len() < 9 || &data[0..4] != SAVE_MAGIC { return Vec::new(); }
    let expected = u32::from_le_bytes([data[4], data[5], data[6], data[7]]) as usize;
    if expected < 8 || expected > SAVE_MAX_BYTES { return Vec::new(); }
    let payload = match lzss_decompress(&data[8..], expected) {
        Some(p) => p,
        None => return Vec::new(),
    };
    if payload.len() < 8 || payload.len() % 4 != 0 { return Vec::new(); }
    let body_len = payload.len() - 4;
    let stored_sum = u32::from_le_bytes([
        payload[body_len], payload[body_len + 1], payload[body_len + 2], payload[body_len + 3],
    ]);
    if crc32(&payload[..body_len]) != stored_sum { return Vec::new(); }
    let mut out = Vec::with_capacity(body_len / 4);
    for chunk in payload[..body_len].chunks_exact(4) {
        out.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
    }
    out
}

#[wasm_bindgen]
pub fn core_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

// ---------------------------------------------------------------------------
// Deterministic value-noise FBM (used for terrain, riverbank and shoulder
// elevation displacement on the JS/geometry side; mirrored by the TS fallback)
// ---------------------------------------------------------------------------
#[inline]
fn hash2(ix: i32, iz: i32, seed: u32) -> f32 {
    let mut h = (ix as u32)
        .wrapping_mul(374_761_393)
        ^ (iz as u32).wrapping_mul(668_265_263)
        ^ seed.wrapping_mul(2_246_822_519);
    h = (h ^ (h >> 13)).wrapping_mul(1_274_126_177);
    h ^= h >> 16;
    (h & 0x00FF_FFFF) as f32 / 16_777_216.0
}

fn value_noise(x: f32, z: f32, seed: u32) -> f32 {
    let ix = x.floor();
    let iz = z.floor();
    let fx = x - ix;
    let fz = z - iz;
    let ux = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0);
    let uz = fz * fz * fz * (fz * (fz * 6.0 - 15.0) + 10.0);
    let (xi, zi) = (ix as i32, iz as i32);
    let a = hash2(xi, zi, seed);
    let b = hash2(xi + 1, zi, seed);
    let c = hash2(xi, zi + 1, seed);
    let d = hash2(xi + 1, zi + 1, seed);
    let ab = a + (b - a) * ux;
    let cd = c + (d - c) * ux;
    (ab + (cd - ab) * uz) * 2.0 - 1.0
}

/// Fractal Brownian motion in [-1, 1]. `octaves` is clamped to 1..=6.
#[wasm_bindgen]
pub fn fbm(x: f32, z: f32, octaves: u32, seed: u32) -> f32 {
    let oct = octaves.clamp(1, 6);
    let mut amp = 1.0f32;
    let mut freq = 1.0f32;
    let mut sum = 0.0f32;
    let mut norm = 0.0f32;
    for i in 0..oct {
        sum += value_noise(x * freq, z * freq, seed.wrapping_add(i.wrapping_mul(1013))) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.03;
    }
    (sum / norm).clamp(-1.0, 1.0)
}

/// Elevation offset in metres for a feature kind:
/// 0 = city ground, 1 = Ganga riverbank/floodplain, 2 = Gandhi Maidan lawn,
/// 3 = unpaved roadside shoulder, 4 = road surface undulation.
#[wasm_bindgen]
pub fn terrain_elevation(x: f32, z: f32, kind: u32) -> f32 {
    match kind {
        1 => {
            // Broad + fine riverbank dunes (0 .. 0.9 m), always non-negative.
            (fbm(x * 0.013, z * 0.013, 4, 71) * 0.55 + 0.55) * 0.75
                + (fbm(x * 0.09, z * 0.09, 2, 72) * 0.5 + 0.5) * 0.18
        }
        2 => fbm(x * 0.035, z * 0.035, 3, 91) * 0.16,
        3 => (fbm(x * 0.11, z * 0.11, 3, 33) * 0.5 + 0.5) * 0.14,
        4 => fbm(x * 0.06, z * 0.06, 2, 17) * 0.035,
        _ => fbm(x * 0.02, z * 0.02, 3, 11) * 0.06,
    }
}

// ---------------------------------------------------------------------------
// Native tests (cargo test) — verify codec & simulation invariants without a browser
// ---------------------------------------------------------------------------
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lzss_roundtrip() {
        let data = b"BR-01-XX-1234 BR-01-XX-1234 BR-01-XX-1234 hello patna hello patna".to_vec();
        let comp = compress_bytes(&data);
        let out = decompress_bytes(&comp);
        assert_eq!(data, out);
    }

    #[test]
    fn save_roundtrip_and_corruption() {
        let mut meta: Vec<f32> = (0..18).map(|i| i as f32 * 1.5).collect();
        meta[1] = 0.0;
        let blob = encode_save(&meta);
        assert!(!blob.is_empty());
        assert_eq!(&blob[0..4], SAVE_MAGIC);
        let decoded = decode_save(&blob);
        assert_eq!(decoded, meta);
        let mut bad = blob.clone();
        let n = bad.len();
        bad[n - 1] ^= 0xFF;
        assert!(decode_save(&bad).is_empty());
        assert!(decode_save(b"nope").is_empty());
    }

    #[test]
    fn circle_obb_resolution() {
        let mut sim = Simulation::new(1);
        sim.set_bounds(-100.0, -100.0, 100.0, 100.0);
        sim.add_collider(0.0, 0.0, 2.0, 2.0, 0.0); // box [-2,2] x [-2,2]
        // Circle approaching from +x at x=2.3 with radius 0.5 → should be pushed to x=2.5.
        let r = sim.resolve_circle(2.3, 0.0, 0.5, true);
        assert!(r[2] > 0.5);
        assert!((r[0] - 2.5).abs() < 0.02);
        // Inside the box gets pushed out through nearest face.
        let r2 = sim.resolve_circle(1.8, 0.0, 0.5, true);
        assert!((r2[0] - 2.5).abs() < 0.05);
        // Bounds clamp.
        let r3 = sim.resolve_circle(-200.0, 0.0, 0.5, true);
        assert!(r3[0] >= -99.6);
    }

    #[test]
    fn traffic_and_peds_spawn_and_move() {
        let mut sim = Simulation::new(42);
        sim.set_bounds(-200.0, -200.0, 200.0, 200.0);
        sim.add_lane(vec![0.0, 0.0, 180.0, 0.0, 180.0, 40.0, 0.0, 40.0], 10.0, LANE_ALL | LANE_BUS, true);
        sim.add_ped_path(vec![1.0, 1.0, 170.0, 1.0], 1, false);
        sim.add_idle_spot(5.0, 5.0, 0.0, 0);
        sim.spawn_traffic(12, 7);
        sim.spawn_pedestrians(10, 8);
        let vs = sim.vehicle_states();
        assert_eq!(vs.len(), 12 * VEH_STRIDE);
        let ps = sim.ped_states();
        assert_eq!(ps.len(), 10 * PED_STRIDE);
        let before = vs[1]; // first vehicle x
        for _ in 0..30 { sim.update(0.033, 9.0, 9.0, 0.0, false); }
        let after = sim.vehicle_states();
        assert!(after[1] != before || after[2] != vs[2]);
        // Nearest query via grid returns something sane.
        let near = sim.nearest_vehicle(after[1], after[2], 50.0);
        assert!(near[0] >= 0.0);
        assert!(near[1] >= 0.0);
    }

    #[test]
    fn fbm_is_deterministic_and_bounded() {
        let a = fbm(12.3, -4.5, 4, 7);
        let b = fbm(12.3, -4.5, 4, 7);
        assert_eq!(a, b);
        assert!(a >= -1.0 && a <= 1.0 && a.abs() > 0.0001);
        let rb = terrain_elevation(100.0, -1500.0, 1);
        assert!(rb >= 0.0 && rb <= 1.2);
        assert!(terrain_elevation(5.0, 5.0, 4).abs() < 0.05);
    }

    #[test]
    fn chunk_lods_prioritise_near_and_cull_behind() {
        let mut sim = Simulation::new(3);
        sim.add_chunk(0.0, 0.0, 60.0);
        sim.add_chunk(150.0, 0.0, 60.0);
        sim.add_chunk(600.0, 0.0, 60.0);
        sim.add_chunk(-600.0, 0.0, 60.0); // behind viewer, far → culled
        let lods = sim.chunk_lods(0.0, 0.0, 1.0, 0.0, 120.0, 320.0, 700.0);
        assert_eq!(lods.len() % 4, 0);
        // near chunk (index 0) first, LOD 0
        assert_eq!(lods[0], 0.0);
        assert_eq!(lods[1], 0.0);
        let mut seen_far = false;
        let mut seen_behind = false;
        for row in lods.chunks_exact(4) {
            if row[0] == 2.0 { seen_far = true; assert_eq!(row[1], 2.0); }
            if row[0] == 3.0 { seen_behind = true; }
        }
        assert!(seen_far);
        assert!(!seen_behind);
    }
}
