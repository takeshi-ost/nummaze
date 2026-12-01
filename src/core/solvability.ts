import { findPath } from './pathfinding';
import { startMove, step } from './simulation';
import { type GameState, type Position } from './types';

export type SolvableGame = { state: GameState; solution: Position[] };

/** A plan contains tap destinations, replayed with the same rules as the UI.
 * null means no proof within this bounded waypoint search, not unsolvability.
 */
export function findWinningPlan(initial: GameState, maxSteps = 2000): Position[] | null {
  let remaining = maxSteps;
  function walk(state: GameState, destination: Position): GameState | null {
    let next = startMove(state, destination);
    if (next === state) return null;
    while (next.status === 'moving') {
      if (remaining-- <= 0) return null;
      next = step(next);
    }
    return next.status === 'failed' ? null : next;
  }
  function search(state: GameState): Position[] | null {
    if (state.status === 'cleared') return [];
    if (state.status !== 'idle' || remaining <= 0) return null;
    if (state.collectedKeys >= state.requiredKeys) {
      const end = walk(state, state.door);
      if (end?.status === 'cleared') return [state.door];
    }
    // Every successful leg consumes a key or item, so recursion is finite.
    const targets = [...state.keys, ...state.items.map(item => item.position)];
    for (const target of targets) {
      const next = walk(state, target);
      if (!next) continue;
      const tail = search(next);
      if (tail) return [target, ...tail];
    }
    return null;
  }
  return search(initial);
}

/** For fresh layouts from the generator (origin start, one key, three enemies
 * and three items). Keep the original whenever a win can be demonstrated.
 */
export function ensureSolvable(state: GameState, maxSteps = 2000): SolvableGame {
  const solution = findWinningPlan(state, maxSteps);
  if (solution) return { state, solution };

  // Construct an escape along the top row. At turn t the player is (t, 0).
  // Each enemy starts at (x, y) with y > x, so its Manhattan distance to
  // (t, 0) is > t: neither arrival nor swaps can hit the player. Enemy values
  // and AI remain unchanged, even on high floors.
  const maze = { ...state.maze, cells: state.maze.cells.map(cell => ({ walls: { ...cell.walls } })) };
  for (let x = 0; x < maze.width - 1; x++) {
    maze.cells[x].walls.e = false;
    maze.cells[x + 1].walls.w = false;
  }
  const key = { x: Math.floor((maze.width - 1) / 2), y: 0 }, door = { x: maze.width - 1, y: 0 };
  const enemySpots = [{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }];
  const itemSpots = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }];
  const enemies = state.enemies.map((enemy, i) => {
    const position = enemySpots[i];
    const outward = [position, ...findPath(maze, position, door)];
    return { ...enemy, position, previous: undefined, cursor: 0,
      route: [...outward, ...outward.slice(1, -1).reverse()] };
  });
  const safe = { ...state, maze, door, keys: [key], enemies,
    items: state.items.map((item, i) => ({ ...item, position: itemSpots[i] })) };
  // Verify the constructive proof through the real simulation as well.
  const safeSolution = findWinningPlan(safe, maze.width - 1);
  if (!safeSolution) throw new Error('Safe layout failed its clearability check');
  return { state: safe, solution: safeSolution };
}
