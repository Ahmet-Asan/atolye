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

test('görev sandalye geçişlerini, tamamlanan rapor ise Yönetici ziyaretini başlatır', () => {
  const busy = new Set(['test']);
  const agent = stepOffice(positions(), team, busy, {}, 200).get('test');
  assert.deepEqual(agent.route.map((entry) => entry.pose), ['chair-pull', 'sitting-down', 'chair-slide']);
  const completedAt = agent.route.at(-1).end;
  const reported = stepOffice(new Map([['test', agent]]), [{ ...team[0], reportId: 'report-1' }], new Set(), {}, completedAt).get('test');
  assert.equal(reported.route[0].pose, 'standing-up');
  assert.ok(reported.route.some((entry) => entry.pose === 'reporting'));
  assert.equal(reported.lastReport, 'report-1');
  const next = stepOffice(new Map([['test', reported]]), [{ ...team[0], reportId: 'report-1' }], new Set(), {}, completedAt + 100).get('test');
  assert.equal(next.route, reported.route);
});

test('şehir molasında fincan alınır ve balkonda kahve içilir', () => {
  const state = stepOffice(positions(), team, new Set(), { city: true }, 4000, () => .99).get('test');
  const coffee = state.route.find((entry) => entry.pose === 'coffee-drink');
  assert.equal(currentPosition(state, coffee.at + 50).floor, 'city');
  assert.ok(state.route.some((entry) => entry.pose === 'coffee-pickup'));
  assert.ok(state.route.some((entry) => entry.prop === 'coffee'));
  assert.deepEqual(currentPosition(state, state.route.at(-1).end).point, team[0].position);
});

test('etkileşimli şehir noktasına verilen mola emri gerçek görev sırasında bekler', () => {
  const requests = new Map([['test', { id: 'visit', floor: 'square', target: 'fountain' }]]);
  const active = stepOffice(positions(), team, new Set(['test']), { square: true }, 30, () => .4, requests);
  assert.ok(requests.has('test'));
  const next = stepOffice(active, team, new Set(), { square: true }, 2000, () => .4, requests).get('test');
  assert.equal(requests.size, 0);
  assert.ok(next.route.some(({ floor, pose }) => floor === 'square' && pose === 'visiting'));
});
