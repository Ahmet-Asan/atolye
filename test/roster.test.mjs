import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { OfficeRoster } from '../server/roster.mjs';

const staff = [
  { id: 'testing', name: 'Test Uzmanı', area: 'test', focus: 'Widget testi', desk: '1', design: 'tester' },
  { id: 'writer', name: 'Yazar', passive: true, design: 'writer' },
];
const preset = {
  staff,
  desks: ['1', '2', '3'].map((id) => ({ id, room: 'Atölye' })),
  designs: [
    { id: 'manager', reserved: true },
    ...['tester', 'writer', 'tech', 'mechanic'].map((id) => ({ id })),
  ],
};
const request = (name, fields = {}) => ({ name, task: 'Projeyi oku ve not al', ...fields });

test('mevcut uzman önce atanır, yeni uzman boş masaya yerleşir ve kayıt kalıcıdır', (context) => {
  const folder = mkdtempSync(join(tmpdir(), 'atolye-roster-'));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'office.json');
  const roster = new OfficeRoster(preset, file, []);
  assert.equal(roster.emptyDesks.length, 2);
  const { assignments, added } = roster.assign([
    request('Erişilebilirlik Uzmanı'),
    request('Yeni test uzmanı', { area: 'TEST' }),
    request('Yazar', { staffId: 'writer' }),
  ], {});
  assert.deepEqual(assignments.map(({ name }) => name), ['Test Uzmanı', 'Erişilebilirlik Uzmanı']);
  assert.equal(added[0].desk, '2');
  assert.ok(['tech', 'mechanic'].includes(added[0].design));
  assert.deepEqual(new OfficeRoster(preset, file, []).hires, added);
});

test('kapasite dolunca yeni koltuk açılmaz ve mevcut ajan atanabilir', (context) => {
  const folder = mkdtempSync(join(tmpdir(), 'atolye-roster-'));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  const roster = new OfficeRoster(preset, join(folder, 'office.json'), []);
  const { added } = roster.assign([request('Bir'), request('İki'), request('Üç')], {});
  assert.deepEqual(added.map(({ desk }) => desk), ['2', '3']);
  assert.equal(new Set(added.map(({ design }) => design)).size, 2);
  const next = roster.assign([request('Dört'), request('Test', { staffId: 'testing' })], {});
  assert.deepEqual(next.added, []);
  assert.deepEqual(next.assignments.map(({ id }) => id), ['testing']);
});
