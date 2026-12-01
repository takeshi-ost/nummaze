import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/mazeGenerator';
import { findPath, neighbors } from '../src/core/pathfinding';
import { applyItem, resolveBattle, startMove, step, stopMove } from '../src/core/simulation';
import { DIRECTIONS, same, type GameState } from '../src/core/types';
function fixture():GameState {
  const state=createGame('fixture',1,3,3);
  for(let y=0;y<3;y++)for(let x=0;x<3;x++)state.maze.cells[y*3+x].walls={n:y===0,e:x===2,s:y===2,w:x===0};
  return {...state,enemies:[],items:[],keys:[{x:2,y:1}],door:{x:2,y:2}};
}
test('100 seeds have reciprocal edge walls, closed borders, full reachability and cycles',()=>{
  for(let i=0;i<100;i++){
    const state=createGame(String(i)),m=state.maze;let edgeCount=0;
    for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){
      const p={x,y};assert.ok(same(p,{x:0,y:0})||findPath(m,{x:0,y:0},p).length);
      for(const d of DIRECTIONS){const q={x:x+d.dx,y:y+d.dy},wall=m.cells[y*m.width+x].walls[d.key];
        if(q.x<0||q.y<0||q.x>=m.width||q.y>=m.height)assert.equal(wall,true);
        else assert.equal(wall,m.cells[q.y*m.width+q.x].walls[d.opposite]);
      }edgeCount+=neighbors(m,p).length;
    }assert.ok(edgeCount/2>m.width*m.height-1);
    const occupied=[state.player.position,state.door,...state.keys,...state.items.map(x=>x.position),...state.enemies.map(x=>x.position)];
    assert.equal(new Set(occupied.map(p=>`${p.x},${p.y}`)).size,occupied.length);
  }
});
test('same seed reproduces board and enemy trajectories',()=>{
  const a=createGame('replay'),b=createGame('replay');assert.deepEqual(a,b);
  const destination=a.keys[0];let x=startMove(a,destination),y=startMove(b,destination);
  for(let i=0;i<30;i++){x=step(x);y=step(y);assert.deepEqual(x,y);}
});
test('BFS respects walls and rejects invalid coordinates',()=>{
  const s=fixture();s.maze.cells[0].walls.e=true;s.maze.cells[1].walls.w=true;
  assert.equal(findPath(s.maze,{x:0,y:0},{x:1,y:0}).length,3);
  assert.deepEqual(findPath(s.maze,{x:0,y:0},{x:-1,y:0}),[]);
});
test('idle and stopped simulations do not advance enemies or turns; stepping is immutable',()=>{
  const original=createGame('pause');assert.equal(step(original),original);
  const before=structuredClone(original);const moving=startMove(original,original.door),after=step(moving);
  assert.deepEqual(original,before);assert.equal(after.turn,1);assert.notDeepEqual(after.enemies,original.enemies);
  const stopped=stopMove(after);assert.equal(step(stopped),stopped);assert.equal(stopped.status,'idle');
});
test('battle subtracts original values simultaneously, including ties',()=>{
  assert.deepEqual(resolveBattle(50,10),{player:40,enemy:-40});assert.deepEqual(resolveBattle(10,50),{player:-40,enemy:40});assert.deepEqual(resolveBattle(50,50),{player:0,enemy:0});
});
test('all items use addition before multiplication',()=>{
  assert.equal(applyItem(50,'add'),60);assert.equal(applyItem(50,'multiply'),100);assert.equal(applyItem(50,'combo'),120);
});
function enemy(position={x:1,y:0},next={x:0,y:0},value=10){return {id:'e',position,value,pattern:'patrol' as const,cursor:0,route:[position,next]};}
test('swapping cells causes combat; winning continues walking',()=>{
  const s=fixture();s.enemies=[enemy()];const out=step(startMove(s,{x:2,y:0}));assert.equal(out.player.value,40);assert.equal(out.enemies.length,0);assert.equal(out.status,'moving');assert.equal(out.path.length,1);
});
test('same destination causes combat, lethal ties fail before collecting items',()=>{
  const s=fixture();s.enemies=[enemy({x:2,y:0},{x:1,y:0},50)];s.items=[{id:'rescue',position:{x:1,y:0},kind:'multiply'}];
  const out=step(startMove(s,{x:1,y:0}));assert.equal(out.status,'failed');assert.equal(out.player.value,0);assert.equal(out.items.length,1);assert.equal(out.enemies.length,0);assert.equal(out.path.length,0);
});
test('multiple enemy collisions resolve in stable order',()=>{
  const s=fixture();s.enemies=[enemy({x:2,y:0},{x:1,y:0},10),{...enemy({x:1,y:1},{x:1,y:0},20),id:'e2'}];
  assert.equal(step(startMove(s,{x:1,y:0})).player.value,20);
});
test('items apply on arrival and are consumed only once',()=>{
  const s=fixture();s.items=[{id:'combo',position:{x:1,y:0},kind:'combo'}];
  const out=step(startMove(s,{x:1,y:0}));assert.equal(out.player.value,120);assert.equal(out.items.length,0);
});
test('locked door is passable but cannot clear; key then door clears',()=>{
  let s=fixture();s.keys=[{x:1,y:1}];for(let n=0;n<4;n++)s=step(n===0?startMove(s,s.door):s);assert.equal(s.status,'idle');
  s=step(step(startMove(s,{x:1,y:1})));assert.equal(s.collectedKeys,1);assert.equal(s.keys.length,0);
  s=step(step(startMove(s,s.door)));assert.equal(s.status,'cleared');assert.equal(step(s),s);
});
test('terminal states cannot start movement',()=>{const s={...fixture(),status:'failed' as const};assert.equal(startMove(s,{x:1,y:0}),s);});
