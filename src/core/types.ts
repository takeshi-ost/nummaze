export type Position = { x: number; y: number };
export type Direction = 'n' | 'e' | 's' | 'w';
export type Cell = { walls: Record<Direction, boolean> };
export type Maze = { width: number; height: number; cells: Cell[] };
export type ItemKind = 'add' | 'multiply' | 'combo';
export type Item = { id: string; position: Position; kind: ItemKind };
export type Enemy = { id: string; position: Position; value: number; pattern: 'patrol' | 'wander' | 'chase'; previous?: Position; cursor: number; route: Position[] };
export type Status = 'idle' | 'moving' | 'cleared' | 'failed';
export type GameState = {
  maze: Maze; seed: string; floor: number; turn: number; rng: number;
  player: { position: Position; value: number }; enemies: Enemy[]; items: Item[];
  keys: Position[]; collectedKeys: number; requiredKeys: number; door: Position;
  path: Position[]; status: Status; events: string[];
};
export const same = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
export const DIRECTIONS: { key: Direction; opposite: Direction; dx: number; dy: number }[] = [
  {key:'n',opposite:'s',dx:0,dy:-1}, {key:'e',opposite:'w',dx:1,dy:0},
  {key:'s',opposite:'n',dx:0,dy:1}, {key:'w',opposite:'e',dx:-1,dy:0},
];
