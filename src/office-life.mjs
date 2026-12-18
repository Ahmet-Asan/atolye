const hall = {
  center: { point: [44, 62], links: ['north', 'planning', 'lab', 'stairs'] },
  north: { point: [37, 47], links: ['center', 'management', 'development'] },
  management: { point: [31, 39], links: ['north'] },
  development: { point: [49, 55], links: ['north', 'devAisle'] },
  devAisle: { point: [62, 52], links: ['development', 'devEnd'] },
  devEnd: { point: [85, 52], links: ['devAisle'] },
  planning: { point: [34, 72], links: ['center', 'planAisle'] },
  planAisle: { point: [21, 77], links: ['planning'] },
  lab: { point: [55, 72], links: ['center', 'labAisle'] },
  labAisle: { point: [67, 87], links: ['lab', 'labEnd'] },
  labEnd: { point: [84, 89], links: ['labAisle'] },
  stairs: { point: [44, 83], links: ['center'] },
};
const deskExits = {
  '1': 'management', '2': 'planning', '3': 'development', '4': 'devAisle',
  '5': 'labAisle', '6': 'labEnd', '7': 'planAisle', '8': 'planning',
  '9': 'devEnd', '10': 'development', '11': 'devAisle', '12': 'devEnd',
};
const defaultSeats = { manager: [25, 37], developer: [61, 51], reviewer: [65, 87] };
const destinations = ['management', 'planAisle', 'devEnd', 'labAisle', 'stairs'];
const roomPaths = {
  board: { door: [84, 72], approach: [68, 65], destinations: [[45, 54], [51, 55], [57, 56]] },
  lower: { door: [88, 51], approach: [87, 80], destinations: [[83, 72], [84, 67], [85, 62]] },
};
const choices = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

export const homeOf = (agent, index) => agent.position || defaultSeats[agent.id] || [15 + (index % 3) * 6, 79];
const homeExit = (agent) => agent.passive ? 'center' : deskExits[agent.desk] || (
  { 'Yönetim': 'management', 'Geliştirme': 'devAisle', 'Test ve kalite': 'labAisle' }[agent.room] || 'planning'
);

export function officeRoute(from, to) {
  const visited = new Set([from]);
  const queue = [[from]];
  for (const path of queue) {
    const at = path.at(-1);
    if (at === to) return path.map((node) => hall[node].point);
    for (const next of hall[at].links) {
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push([...path, next]);
    }
  }
  return [];
}

function timeline(origin, steps, start) {
  let from = origin;
  let at = start;
  return steps.map((step) => {
    const changeFloor = from.floor !== step.floor;
    const distance = Math.hypot(step.point[0] - from.point[0], (step.point[1] - from.point[1]) * 0.6);
    const duration = step.duration ?? (changeFloor ? 350 : Math.max(350, distance * 45));
    const segment = { ...step, from, at, end: at + duration, changeFloor };
    at += duration;
    from = step;
    return segment;
  });
}

const onUpper = (points) => points.map((point) => ({ floor: 'upper', point, pose: 'walking' }));

function trip(home, exit, floor, index, start, random) {
  if (floor === 'upper') {
    const destination = choices(destinations.filter((node) => node !== exit), random);
    const route = officeRoute(exit, destination);
    return timeline({ floor, point: home }, [
      ...onUpper(route),
      { floor, point: route.at(-1), duration: 1600, pose: 'visiting' },
      ...onUpper([...route].reverse().slice(1)),
      ...onUpper([home]),
    ], start);
  }

  const path = roomPaths[floor];
  const destination = path.destinations[index % path.destinations.length];
  const route = officeRoute(exit, 'stairs');
  const pose = floor === 'board' ? 'mourning' : 'listening';
  return timeline({ floor: 'upper', point: home }, [
    ...onUpper(route),
    { floor, point: path.door, pose: 'walking' },
    { floor, point: path.approach, pose: 'walking' },
    { floor, point: destination, pose: 'walking' },
    { floor, point: destination, duration: floor === 'board' ? 4800 : 9000, pose },
    ...(floor === 'board' ? [{ floor, point: destination, duration: 850, pose: 'wall-touch' }] : []),
    { floor, point: path.approach, pose: 'walking' },
    { floor, point: path.door, pose: 'walking' },
    ...onUpper([...route].reverse()),
    ...onUpper([home]),
  ], start);
}

export function currentPosition(state, now) {
  const segment = state.route.find((entry) => now < entry.end);
  if (!segment) return { floor: 'upper', point: state.home, pose: 'resting' };
  const direction = segment.point[0] - segment.from.point[0];
  const facing = segment.pose === 'walking' && !segment.changeFloor && direction < -0.5 ? -1 : 1;
  if (segment.changeFloor) return { floor: segment.floor, point: segment.point, pose: segment.pose, facing };
  const f = Math.max(0, Math.min(1, (now - segment.at) / (segment.end - segment.at)));
  return {
    floor: segment.floor, pose: segment.pose, facing,
    point: segment.from.point.map((value, index) => value + f * (segment.point[index] - value)),
  };
}

export function stepOffice(previous, people, working, rooms, now, random = Math.random) {
  const next = new Map();
  const floorCount = { board: 0, lower: 0 };
  for (const [id, state] of previous) {
    if (working.has(id) || now >= (state.route.at(-1)?.end || 0)) continue;
    if (state.visit in floorCount) floorCount[state.visit]++;
  }

  people.forEach((person, index) => {
    const home = homeOf(person, index);
    const exit = homeExit(person);
    let state = previous.get(person.id) || { home, route: [], nextAt: now + 3200 + index * 1200 };
    const moving = now < (state.route.at(-1)?.end || 0);
    if (working.has(person.id)) {
      if (!state.returning && moving) {
        const from = currentPosition(state, now);
        const origin = from.floor === 'upper'
          ? onUpper(officeRoute(state.exit || exit, exit))
          : [
            { floor: from.floor, point: roomPaths[from.floor].approach, pose: 'walking' },
            { floor: from.floor, point: roomPaths[from.floor].door, pose: 'walking' },
            ...onUpper(officeRoute('stairs', exit)),
          ];
        state = { home, exit, route: timeline(from, [...origin, ...onUpper([home])], now), returning: true };
      } else if (!moving) {
        state = { home, exit, route: [], returning: true };
      }
    } else if (state.returning && !moving) {
      state = { home, exit, route: [], nextAt: now + 4500 + index * 1300 };
    } else if (!moving && now >= state.nextAt) {
      const visits = ['upper', 'upper'];
      for (const floor of ['board', 'lower']) if (rooms[floor] && floorCount[floor] < 2) visits.push(floor);
      const floor = choices(visits, random);
      if (floor in floorCount) floorCount[floor]++;
      const route = trip(home, exit, floor, index, now, random);
      state = { home, exit, route, visit: floor, nextAt: route.at(-1).end + 5500 + random() * 8500 };
    }
    next.set(person.id, state);
  });
  return next;
}
