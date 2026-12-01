import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createGameWithSolution } from '../src/core/mazeGenerator';
import { neighbors } from '../src/core/pathfinding';
import { ensureSolvable, findWinningPlan } from '../src/core/solvability';
import { startMove, step } from '../src/core/simulation';
import { same, type GameState, type Position } from '../src/core/types';

function replay(initial: GameState, plan: Position[]) {
  let state = initial;
  for (const target of plan) {
    const moving = startMove(state, target);
    assert.notEqual(moving, state, 'plan must use a legal tap destination');
    state = moving;
    while (state.status === 'moving') {
      assert.ok(neighbors(state.maze, state.player.position).some(p => same(p, state.path[0])));
      state = step(state);
      assert.notEqual(state.status, 'failed');
    }
  }
  assert.equal(state.status, 'cleared');
  assert.ok(state.player.value > 0);
  assert.equal(state.collectedKeys, state.requiredKeys);
  return state;
}

test('generated layouts have replayable wins across seeds, dimensions and high floors', () => {
  for (const [width, height] of [[3, 3], [7, 9], [9, 7]]) {
    for (const floor of [1, 5, 20, 1000]) {
      for (let i = 0; i < 30; i++) {
        const { state, solution } = createGameWithSolution(`solvable-${i}`, floor, width, height);
        const before = structuredClone(state);
        replay(state, solution);
        assert.deepEqual(state, before, 'verification must not advance the starting state');
        const occupied = [state.player.position, state.door, ...state.keys,
          ...state.items.map(item => item.position), ...state.enemies.map(enemy => enemy.position)];
        assert.equal(new Set(occupied.map(p => `${p.x},${p.y}`)).size, occupied.length);
      }
    }
  }
});

test('search includes power-up detours and leaves the input unchanged', () => {
  const original = createGame('search', 1, 3, 3);
  const state: GameState = { ...original,
    maze: { width: 3, height: 3, cells: Array.from({ length: 9 }, (_, i) => ({
      walls: { n: i < 3, e: i % 3 === 2, s: i >= 6, w: i % 3 === 0 },
    })) },
    player: { position: { x: 0, y: 0 }, value: 50 },
    keys: [{ x: 2, y: 0 }], door: { x: 2, y: 1 },
    items: [{ id: 'boost', kind: 'multiply', position: { x: 0, y: 1 } }],
    enemies: [{ id: 'guard', value: 60, pattern: 'patrol', position: { x: 1, y: 0 },
      route: [{ x: 1, y: 0 }], cursor: 0 }],
  };
  const before = structuredClone(state);
  assert.equal(findWinningPlan({ ...state, items: [] }), null);
  const plan = findWinningPlan(state);
  assert.ok(plan);
  assert.deepEqual(plan[0], { x: 0, y: 1 });
  replay(state, plan);
  assert.deepEqual(state, before);
  assert.equal(findWinningPlan(state, 0), null);
});

test('exhausted search uses a safe layout without weakening enemies or mutating the maze', () => {
  for (const [width, height] of [[3, 3], [7, 9]]) {
    const initial = createGame('fallback', 1000000, width, height);
    const before = structuredClone(initial);
    const { state, solution } = ensureSolvable(initial, 0);
    assert.deepEqual(state.enemies.map(e => [e.value, e.pattern]), initial.enemies.map(e => [e.value, e.pattern]));
    assert.equal(replay(state, solution).turn, width - 1);
    assert.deepEqual(initial, before);
    assert.deepEqual(ensureSolvable(initial, 0), { state, solution });
  }
});

test('generation and its winning plan are deterministic', () => {
  for (const floor of [1, 1000]) {
    assert.deepEqual(createGameWithSolution('repeat', floor), createGameWithSolution('repeat', floor));
  }
});
