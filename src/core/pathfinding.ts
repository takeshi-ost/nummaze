import { DIRECTIONS, same, type Maze, type Position } from './types';
export const indexOf = (maze: Maze, p: Position) => p.y * maze.width + p.x;
export const inside = (maze: Maze, p: Position) => Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x < maze.width && p.y < maze.height;
export function neighbors(maze: Maze, p: Position): Position[] {
  if (!inside(maze,p)) return [];
  return DIRECTIONS.flatMap(d => {
    const q = {x:p.x+d.dx,y:p.y+d.dy};
    return inside(maze,q) && !maze.cells[indexOf(maze,p)].walls[d.key] && !maze.cells[indexOf(maze,q)].walls[d.opposite] ? [q] : [];
  });
}
/** BFS: excludes the start, includes the destination. */
export function findPath(maze: Maze, start: Position, end: Position): Position[] {
  if (!inside(maze,start) || !inside(maze,end) || same(start,end)) return [];
  const queue = [start], parents = new Map<number, Position | null>([[indexOf(maze,start),null]]);
  for (let i=0;i<queue.length;i++) {
    const p=queue[i];
    for (const q of neighbors(maze,p)) {
      const id=indexOf(maze,q); if (parents.has(id)) continue;
      parents.set(id,p); queue.push(q);
      if (same(q,end)) {
        const path=[q]; let prev=parents.get(id);
        while (prev && !same(prev,start)) { path.push(prev); prev=parents.get(indexOf(maze,prev)); }
        return path.reverse();
      }
    }
  }
  return [];
}
