import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export class OfficeRoster {
  constructor(preset, file, primaryAgents) {
    this.file = file;
    this.desks = preset.desks;
    this.designs = preset.designs;
    this.initial = [...primaryAgents, ...preset.staff];
    this.hires = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  }

  get people() {
    return [...this.initial, ...this.hires];
  }

  get emptyDesks() {
    const occupied = new Set(this.people.map((person) => person.desk));
    return this.desks.filter((desk) => !occupied.has(desk.id));
  }

  get assignable() {
    return this.people.filter((person) => person.focus);
  }

  assign(requests, appearances) {
    const assignments = [];
    const added = [];
    const reserved = new Set();
    const taken = new Set(this.people.map((person) => appearances?.[person.id]?.design || person.design));
    const desks = this.emptyDesks;
    const existing = this.assignable;
    const normalizedArea = (area) => area?.toLocaleLowerCase('tr');
    const matching = (request) => existing.find((person) => person.id === request.staffId)
      || existing.find((person) => person.area && normalizedArea(person.area) === normalizedArea(request.area));
    const ordered = [...requests.filter(matching), ...requests.filter((request) => !matching(request))];
    for (const request of ordered) {
      const person = matching(request);
      if (request.staffId && !person) continue;
      if (person) {
        if (reserved.has(person.id)) continue;
        reserved.add(person.id);
        assignments.push({ ...person, task: request.task, write: request.write === true, status: 'queued' });
        continue;
      }

      const desk = desks.shift();
      if (!desk) continue;
      const available = this.designs.filter((candidate) => !taken.has(candidate.id) && !candidate.reserved);
      const design = available.length ? available[randomInt(available.length)] : undefined;
      if (design) taken.add(design.id);
      const hire = {
        id: randomUUID(), name: request.name, focus: request.name,
        desk: desk.id, design: design?.id, area: request.area || '', room: desk.room, color: '#e8bf78',
      };
      added.push(hire);
      assignments.push({ ...hire, task: request.task, write: request.write === true, status: 'queued' });
    }
    if (added.length) {
      const next = [...this.hires, ...added];
      writeFileSync(this.file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
      renameSync(this.file + '.tmp', this.file);
      this.hires = next;
    }
    return { assignments, added };
  }
}
