// 比賽機器人碰撞分離（純函式，可自動模擬驗證）：
// 圓形碰撞體（半徑 0.72，車身約 1.2×1.2）互推不重疊，
// 並與場地牆壁、Hub/Tower 等圓形障礙一起迭代求解，推擠時沿切線滑開不穿透。
export interface Collidable { x: number; z: number; movable: boolean }
export interface CircleObstacle { x: number; z: number; r: number }

export const ROBOT_RADIUS = 0.72;

export function resolveRobotCollisions(
  bots: Collidable[],
  obstacles: CircleObstacle[],
  bounds: { halfW: number; halfD: number },
  iterations = 16,
): void {
  const minDist = ROBOT_RADIUS * 2;
  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    // 機器人互相分離（只算水平面，爬塔中的車 movable=false 不被推）
    for (let i = 0; i < bots.length; i++) {
      for (let j = i + 1; j < bots.length; j++) {
        const a = bots[i], b = bots[j];
        if (!a.movable && !b.movable) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= minDist) continue;
        if (d < 0.0001) { dx = 1; dz = 0; d = 1; } // 完全重疊：任意方向分開
        const overlap = minDist - d;
        const ux = dx / d, uz = dz / d;
        // 依各自可移動空間加權：貼牆/貼障礙的一方少退、另一方多退，避免擠壓不收斂
        const freedom = (bot: Collidable, dirx: number, dirz: number) => {
          let f = 1;
          if (dirx < -0.01) f = Math.min(f, Math.max(0.05, (bot.x - (-bounds.halfW + ROBOT_RADIUS)) / overlap));
          if (dirx > 0.01) f = Math.min(f, Math.max(0.05, ((bounds.halfW - ROBOT_RADIUS) - bot.x) / overlap));
          if (dirz < -0.01) f = Math.min(f, Math.max(0.05, (bot.z - (-bounds.halfD + ROBOT_RADIUS)) / overlap));
          if (dirz > 0.01) f = Math.min(f, Math.max(0.05, ((bounds.halfD - ROBOT_RADIUS) - bot.z) / overlap));
          for (const o of obstacles) {
            const od = Math.hypot(bot.x - o.x, bot.z - o.z);
            if (od < o.r + overlap) {
              const toward = ((o.x - bot.x) * dirx + (o.z - bot.z) * dirz) / (od || 1);
              if (toward > 0.3) f = Math.min(f, Math.max(0.05, (od - o.r + overlap * 0.5) / overlap));
            }
          }
          return f;
        };
        const fa = a.movable ? freedom(a, -ux, -uz) : 0;
        const fb = b.movable ? freedom(b, ux, uz) : 0;
        const wa = fa + fb > 0 ? fa / (fa + fb) : 0;
        const wb = fa + fb > 0 ? fb / (fa + fb) : 0;
        a.x -= ux * overlap * wa; a.z -= uz * overlap * wa;
        b.x += ux * overlap * wb; b.z += uz * overlap * wb;
        moved = true;
      }
    }
    // 牆壁與障礙（Hub/Tower/支柱）：推回合法區，沿切線滑開
    for (const bot of bots) {
      if (!bot.movable) continue;
      for (const o of obstacles) {
        const dx = bot.x - o.x, dz = bot.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d >= o.r) continue;
        if (d < 0.0001) { bot.x = o.x + o.r; }
        else { bot.x = o.x + (dx / d) * o.r; bot.z = o.z + (dz / d) * o.r; }
        moved = true;
      }
      const cx = Math.max(-bounds.halfW + ROBOT_RADIUS, Math.min(bounds.halfW - ROBOT_RADIUS, bot.x));
      const cz = Math.max(-bounds.halfD + ROBOT_RADIUS, Math.min(bounds.halfD - ROBOT_RADIUS, bot.z));
      if (cx !== bot.x || cz !== bot.z) { bot.x = cx; bot.z = cz; moved = true; }
    }
    if (!moved) break;
  }
}
