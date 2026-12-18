import assert from 'node:assert/strict';
import test from 'node:test';
import { currentPosition, stepOffice } from '../src/office-life.mjs';

const team = [{ id: 'test', desk: '5', position: [66, 83] }];
const rooms = { board: true, lower: true };
const positions = () => stepOffice(new Map(), team, new Set(), rooms, 0);

test('boş ajan duvara gider, duraklar ve moladan sonra masasına döner', () => {
  const states = stepOffice(positions(), team, new Set(), rooms, 4000, () => 0.6);
  const agent = states.get('test');
  const pause = agent.route.find((segment) => segment.pose === 'mourning');
  assert.equal(currentPosition(agent, pause.at + 200).floor, 'board');
  assert.ok(agent.route.some((segment) => segment.pose === 'wall-touch'));
  assert.deepEqual(currentPosition(agent, agent.route.at(-1).end), { floor: 'upper', point: [66, 83], pose: 'resting' });
});

test('müzik dinleyen ajan görev alınca odadan masasına döner', () => {
  const states = stepOffice(positions(), team, new Set(), rooms, 4000, () => 0.95);
  const pause = states.get('test').route.find((segment) => segment.pose === 'listening');
  assert.equal(currentPosition(states.get('test'), pause.at + 200).floor, 'lower');
  const recalled = stepOffice(states, team, new Set(['test']), rooms, pause.at + 200).get('test');
  assert.equal(recalled.returning, true);
  assert.ok(recalled.route.some((segment) => segment.changeFloor && segment.floor === 'upper'));
  assert.deepEqual(currentPosition(recalled, recalled.route.at(-1).end), { floor: 'upper', point: [66, 83], pose: 'resting' });
});

test('duvarı ve salonu olmayan ofiste ajan üst katta dolaşır', () => {
  const states = stepOffice(positions(), team, new Set(), {}, 4000, () => 0.99);
  assert.ok(states.get('test').route.every(({ floor }) => floor === 'upper'));
});
