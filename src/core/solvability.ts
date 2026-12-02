import { findPath, indexOf } from './pathfinding';
import { startMove, step } from './simulation';
import { type GameState, type Position } from './types';

export type SolvableGame = { state: GameState; solution: Position[] };

export function collinear(a: Position, b: Position, c: Position): boolean {
  return (b.x - a.x) * (c.y - a.y) === (b.y - a.y) * (c.x - a.x);
}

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
  const aligned = state.keys.some(key => collinear(state.player.position, key, state.door));
  const solution = aligned ? null : findWinningPlan(state, maxSteps);
  if (solution) return { state, solution };

  // An L-shaped escape follows the top and right borders. Its only entrance
  // from the rest of the maze is the start: enemies must follow behind the
  // player and cannot intercept, regardless of their values or AI.
  const maze = { ...state.maze, cells: state.maze.cells.map(cell => ({ walls: { ...cell.walls } })) };
  function open(a: Position, b: Position) {
    const direction = b.x > a.x ? 'e' : b.x < a.x ? 'w' : b.y > a.y ? 's' : 'n';
    const opposite = { n: 's', e: 'w', s: 'n', w: 'e' } as const;
    maze.cells[indexOf(maze, a)].walls[direction] = false;
    maze.cells[indexOf(maze, b)].walls[opposite[direction]] = false;
  }
  for (let x = 0; x < maze.width - 1; x++) {
    open({ x, y: 0 }, { x: x + 1, y: 0 });
    if (x > 0) {
      maze.cells[x].walls.s = true;
      maze.cells[maze.width + x].walls.n = true;
    }
  }
  for (let y = 1; y < maze.height; y++) {
    open({ x: maze.width - 1, y: y - 1 }, { x: maze.width - 1, y });
    maze.cells[y * maze.width + maze.width - 2].walls.e = true;
    maze.cells[y * maze.width + maze.width - 1].walls.w = true;
  }
  open({ x: 0, y: 0 }, { x: 0, y: 1 });
  // Closing corridor side entrances may disconnect the remaining maze.
  // Reconnect its rectangular interior with a winding spanning path, keeping
  // its existing passages and a guaranteed cycle even on a 3x3 board.
  for (let y = 1; y < maze.height; y++) {
    for (let x = 0; x < maze.width - 2; x++) open({ x, y }, { x: x + 1, y });
    if (y < maze.height - 1) {
      const x = y % 2 ? maze.width - 2 : 0;
      open({ x, y }, { x, y: y + 1 });
    }
  }
  open({ x: 0, y: 1 }, { x: 0, y: 2 });
  open({ x: 1, y: 1 }, { x: 1, y: 2 });
  const key = { x: Math.floor((maze.width - 1) / 2), y: 0 }, door = { x: maze.width - 1, y: maze.height - 1 };
  const enemySpots = [{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }];
  const itemSpots = [{ x: 1, y: 1 }, { x: maze.width - 1, y: 0 }, { x: maze.width - 1, y: 1 }];
  const enemies = state.enemies.map((enemy, i) => {
    const position = enemySpots[i];
    const outward = [position, ...findPath(maze, position, door)];
    return { ...enemy, position, previous: undefined, cursor: 0,
      route: [...outward, ...outward.slice(1, -1).reverse()] };
  });
  const safe = { ...state, maze, door, keys: [key], enemies,
    items: state.items.map((item, i) => ({ ...item, position: itemSpots[i] })) };
  // Verify the constructive proof through the real simulation as well.
  const safeSolution = findWinningPlan(safe, maze.width + maze.height - 2);
  if (!safeSolution) throw new Error('Safe layout failed its clearability check');
  return { state: safe, solution: safeSolution };
}
