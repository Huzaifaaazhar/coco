/**
 * Lightweight character physics for a hand-built world: axis-aligned boxes
 * (walls, floors, platforms) and ramps (stairs, bridges). Deterministic and
 * free of external dependencies, so it is easy to test and to tune.
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Collider {
  min: Vec3;
  max: Vec3;
  /** Ramps rise along `axis` toward `dir` (+1: toward max, -1: toward min). Walkable, never block. */
  ramp?: { axis: "x" | "z"; dir: 1 | -1 };
  enabled: boolean;
  /** Excluded from the camera's spring-arm test (small props, railings). */
  noCamera?: boolean;
  tag?: string;
}

export class CollisionWorld {
  colliders: Collider[] = [];

  box(min: [number, number, number], max: [number, number, number], opts: Partial<Collider> = {}): Collider {
    const c: Collider = {
      min: { x: Math.min(min[0], max[0]), y: Math.min(min[1], max[1]), z: Math.min(min[2], max[2]) },
      max: { x: Math.max(min[0], max[0]), y: Math.max(min[1], max[1]), z: Math.max(min[2], max[2]) },
      enabled: true,
      ...opts,
    };
    this.colliders.push(c);
    return c;
  }

  /** Box from centre + size (the way most props are placed). */
  boxAt(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, opts: Partial<Collider> = {}): Collider {
    return this.box([cx - sx / 2, cy - sy / 2, cz - sz / 2], [cx + sx / 2, cy + sy / 2, cz + sz / 2], opts);
  }

  ramp(min: [number, number, number], max: [number, number, number], axis: "x" | "z", dir: 1 | -1, opts: Partial<Collider> = {}): Collider {
    return this.box(min, max, { ramp: { axis, dir }, noCamera: true, ...opts });
  }

  /** Top surface height of a collider at (x, z), or null when outside its footprint. */
  static topAt(c: Collider, x: number, z: number): number | null {
    if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) return null;
    if (!c.ramp) return c.max.y;
    const { axis, dir } = c.ramp;
    const lo = axis === "x" ? c.min.x : c.min.z;
    const hi = axis === "x" ? c.max.x : c.max.z;
    const p = axis === "x" ? x : z;
    let t = (p - lo) / Math.max(1e-6, hi - lo);
    if (dir < 0) t = 1 - t;
    return c.min.y + (c.max.y - c.min.y) * t;
  }

  /**
   * Highest walkable surface under a character standing at (x, z) whose top is
   * at most `maxTop`. Samples the centre plus a small ring so a character can
   * stand on a ledge's edge. Returns -Infinity over the void.
   */
  groundHeight(x: number, z: number, radius: number, maxTop: number): number {
    let best = -Infinity;
    const r = radius * 0.55;
    const pts: [number, number][] = [
      [x, z],
      [x + r, z],
      [x - r, z],
      [x, z + r],
      [x, z - r],
    ];
    for (const c of this.colliders) {
      if (!c.enabled) continue;
      for (const [px, pz] of pts) {
        const top = CollisionWorld.topAt(c, px, pz);
        if (top !== null && top <= maxTop && top > best) best = top;
      }
    }
    return best;
  }

  /** Push a vertical cylinder out of every blocking box (2 passes). */
  resolve(pos: Vec3, radius: number, height: number, step: number): boolean {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (!c.enabled || c.ramp) continue;
        if (c.max.y <= pos.y + step || c.min.y >= pos.y + height) continue;
        const nx = Math.max(c.min.x, Math.min(pos.x, c.max.x));
        const nz = Math.max(c.min.z, Math.min(pos.z, c.max.z));
        const dx = pos.x - nx;
        const dz = pos.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        hit = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          pos.x = nx + (dx / d) * radius;
          pos.z = nz + (dz / d) * radius;
        } else {
          // centre inside the box: leave by the nearest face
          const exits = [
            [pos.x - c.min.x + radius, -1, 0],
            [c.max.x - pos.x + radius, 1, 0],
            [pos.z - c.min.z + radius, 0, -1],
            [c.max.z - pos.z + radius, 0, 1],
          ];
          exits.sort((a, b) => a[0] - b[0]);
          const [dist, ex, ez] = exits[0];
          pos.x += ex * dist;
          pos.z += ez * dist;
        }
      }
    }
    return hit;
  }

  /** Distance along a ray to the first camera-blocking box (or maxDist). */
  raycast(o: Vec3, d: Vec3, maxDist: number): number {
    let best = maxDist;
    for (const c of this.colliders) {
      if (!c.enabled || c.noCamera || c.ramp) continue;
      let tmin = 0;
      let tmax = best;
      let ok = true;
      for (const axis of ["x", "y", "z"] as const) {
        const od = d[axis];
        const oo = o[axis];
        if (Math.abs(od) < 1e-8) {
          if (oo < c.min[axis] || oo > c.max[axis]) {
            ok = false;
            break;
          }
        } else {
          let t1 = (c.min[axis] - oo) / od;
          let t2 = (c.max[axis] - oo) / od;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            ok = false;
            break;
          }
        }
      }
      if (ok && tmin > 0 && tmin < best) best = tmin;
    }
    return best;
  }
}
