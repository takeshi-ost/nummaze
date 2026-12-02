import { DIRECTIONS, type Maze, type Position, type GameState } from './types';
import { findPath, indexOf, inside } from './pathfinding';
import { hashSeed, seededRandom } from './random';
import { collinear, ensureSolvable, type SolvableGame } from './solvability';
export function generateMaze(width: number, height: number, random: () => number): Maze {
  if (!Number.isInteger(width)||!Number.isInteger(height)||width<3||height<3) throw new Error('Maze dimensions must be integers >= 3');
  const maze: Maze={width,height,cells:Array.from({length:width*height},()=>({walls:{n:true,e:true,s:true,w:true}}))};
  const start={x:0,y:0}, stack=[start], seen=new Set([0]);
  while(stack.length) {
    const p=stack[stack.length-1];
    const options=DIRECTIONS.filter(d=>{const q={x:p.x+d.dx,y:p.y+d.dy};return inside(maze,q)&&!seen.has(indexOf(maze,q));});
    if (!options.length) {stack.pop();continue;}
    const d=options[Math.floor(random()*options.length)],q={x:p.x+d.dx,y:p.y+d.dy};
    maze.cells[indexOf(maze,p)].walls[d.key]=false; maze.cells[indexOf(maze,q)].walls[d.opposite]=false;
    seen.add(indexOf(maze,q));stack.push(q);
  }
  // Open a guaranteed number of additional internal edges, creating cycles.
  const closed: {p:Position;d:typeof DIRECTIONS[number]}[]=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(const d of DIRECTIONS.filter(d=>d.key==='e'||d.key==='s')) {
    const p={x,y},q={x:x+d.dx,y:y+d.dy};if(inside(maze,q)&&maze.cells[indexOf(maze,p)].walls[d.key])closed.push({p,d});
  }
  const loops=Math.max(1,Math.floor(width*height*.12));
  for(let i=0;i<loops&&closed.length;i++) {
    const {p,d}=closed.splice(Math.floor(random()*closed.length),1)[0],q={x:p.x+d.dx,y:p.y+d.dy};
    maze.cells[indexOf(maze,p)].walls[d.key]=false;maze.cells[indexOf(maze,q)].walls[d.opposite]=false;
  }
  return maze;
}
export function createGame(seed='nummaze',floor=1,width=7,height=9): GameState {
  return createGameWithSolution(seed, floor, width, height).state;
}
/** Includes a verified sequence of tap destinations for validation/tools. */
export function createGameWithSolution(seed='nummaze',floor=1,width=7,height=9): SolvableGame {
  const random=seededRandom(`${seed}:${floor}`), maze=generateMaze(width,height,random),start={x:0,y:0};
  const spots:Position[]=[];for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(x||y)spots.push({x,y});
  spots.sort((a,b)=>findPath(maze,start,b).length-findPath(maze,start,a).length);
  const door=spots.shift()!;
  // Exclude horizontal, vertical and diagonal straight-line goal layouts.
  const keyCandidates=spots.filter(p=>!collinear(start,p,door));
  const key=keyCandidates[Math.floor(keyCandidates.length*.35)];
  spots.splice(spots.indexOf(key),1);
  for(let i=spots.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]];}
  const items=(['add','multiply','combo'] as const).map((kind,i)=>({id:`item-${i}`,kind,position:spots.shift()!}));
  const enemies=(['patrol','wander','chase'] as const).map((pattern,i)=>{
    const position=spots.shift()!, target=spots[Math.floor(random()*spots.length)]??start;
    const outward=[position,...findPath(maze,position,target)];
    return {id:`enemy-${i}`,position,value:[10,20,35][i]+(floor-1)*5,pattern,cursor:0,route:[...outward,...outward.slice(1,-1).reverse()]};
  });
  return ensureSolvable({maze,seed,floor,turn:0,rng:hashSeed(`${seed}:${floor}:ai`),player:{position:start,value:50},enemies,items,keys:[key],collectedKeys:0,requiredKeys:1,door,path:[],status:'idle',events:['目的地をタップして、経路を確認。']});
}
