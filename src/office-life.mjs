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
const city = { door: [91, 65], counter: [31, 60], plaza: [49, 72], balcony: [74, 50] };
const square = { door: [90, 65], plaza: [54, 71], bench: [33, 65] };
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

const poseAt = (floor, point, pose, duration) => ({ floor, point, pose, duration });
const walkTo = (floor, point) => ({ floor, point, pose: 'walking' });

function trip(home, exit, floor, index, start, random, target) {
  if (floor === 'square') {
    const route = officeRoute(exit, 'stairs');
    const bench = target === 'fountain' ? [59, 59] : [square.bench[0] + (index % 3) * 3, square.bench[1] + index % 2 * 2];
    return timeline({ floor: 'upper', point: home }, [
      ...onUpper(route), walkTo(floor, square.door), walkTo(floor, square.plaza), walkTo(floor, bench),
      poseAt(floor, bench, target === 'fountain' ? 'visiting' : 'square-rest', 6200), walkTo(floor, square.plaza), walkTo(floor, square.door),
      ...onUpper([...route].reverse()), ...onUpper([home]),
    ], start);
  }
  if (floor === 'city') {
    const route = officeRoute(exit, 'stairs');
    const balcony = [city.balcony[0] + (index % 3) * 3, city.balcony[1] + index % 2 * 2];
    return timeline({ floor: 'upper', point: home }, [
      ...onUpper(route), walkTo(floor, city.door), walkTo(floor, city.plaza),
      ...(target === 'balcony' ? [] : [walkTo(floor, city.counter),
        poseAt(floor, city.counter, 'coffee-pickup', 1500), walkTo(floor, city.plaza)]),
      { ...walkTo(floor, [70, 60]), prop: target === 'balcony' ? undefined : 'coffee' },
      { ...walkTo(floor, balcony), prop: target === 'balcony' ? undefined : 'coffee' },
      poseAt(floor, balcony, target === 'balcony' ? 'visiting' : 'coffee-drink', 4800),
      walkTo(floor, city.plaza), walkTo(floor, city.door), ...onUpper([...route].reverse()), ...onUpper([home]),
    ], start);
  }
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
  if (segment.changeFloor) return { floor: segment.floor, point: segment.point, pose: segment.pose, facing, prop: segment.prop };
  const f = Math.max(0, Math.min(1, (now - segment.at) / (segment.end - segment.at)));
  return {
    floor: segment.floor, pose: segment.pose, facing, prop: segment.prop,
    point: segment.from.point.map((value, index) => value + f * (segment.point[index] - value)),
  };
}

export function stepOffice(previous, people, working, rooms, now, random = Math.random, errands = new Map()) {
  const next = new Map();
  const floorCount = { board: 0, lower: 0, city: 0, square: 0 };
  const manager = people.find(({ id }) => id === 'manager');
  const meeting = manager ? [homeOf(manager, 0)[0] + 4, homeOf(manager, 0)[1] + 5] : hall.management.point;
  for (const [id, state] of previous) {
    if (working.has(id) || now >= (state.route.at(-1)?.end || 0)) continue;
    if (state.visit in floorCount) floorCount[state.visit]++;
  }

  people.forEach((person, index) => {
    const home = homeOf(person, index);
    const exit = homeExit(person);
    let state = previous.get(person.id) || { home, route: [], nextAt: now + 3200 + index * 1200, lastReport: person.reportId };
    const from = currentPosition(state, now);
    const routeHome = { city: [city.plaza, city.door], square: [square.plaza, square.door],
      ...Object.fromEntries(Object.entries(roomPaths).map(([floor, path]) => [floor, [path.approach, path.door]])) };
    const toUpper = from.floor === 'upper' ? [] : [
      ...routeHome[from.floor].map((point) => walkTo(from.floor, point)), ...onUpper([hall.stairs.point]),
    ];
    const origin = from.floor === 'upper'
      ? Object.entries(hall).sort(([, a], [, b]) =>
        Math.hypot(a.point[0] - from.point[0], a.point[1] - from.point[1]) -
        Math.hypot(b.point[0] - from.point[0], b.point[1] - from.point[1]))[0][0]
      : 'stairs';
    const seat = ['chair-pull', 'sitting-down', 'chair-slide'].map((pose, i) => poseAt('upper', home, pose, [520, 460, 420][i]));
    const moving = now < (state.route.at(-1)?.end || 0);
    const requested = errands.get(person.id);
    const freshReport = person.reportId && state.lastReport !== person.reportId;
    if (working.has(person.id)) {
      if (!state.returning) {
        const walk = moving ? [...toUpper, ...onUpper(officeRoute(origin, exit)), ...onUpper([home])] : [];
        state = { ...state, home, exit, route: timeline(from, [...walk, ...seat], now), returning: true };
      }
    } else if (freshReport) {
      const stand = state.returning && !moving ? [poseAt('upper', home, 'standing-up', 720)] : [];
      const route = timeline(from, [...stand, ...toUpper, ...onUpper(officeRoute(origin, 'management')),
        walkTo('upper', meeting), poseAt('upper', meeting, 'reporting', 2800),
        ...onUpper(officeRoute('management', exit)), walkTo('upper', home)], now);
      state = { home, exit, route, reporting: true, lastReport: person.reportId, nextAt: route.at(-1).end + 2400 };
    } else if (requested && !(state.reporting && moving) && state.lastErrand !== requested.id && rooms[requested.floor]) {
      const returnHome = [...toUpper, ...onUpper(officeRoute(origin, exit)), walkTo('upper', home)];
      const visit = trip(home, exit, requested.floor, index, now, random, requested.target);
      const localStart = visit.findIndex((entry) => entry.floor === from.floor);
      const route = timeline(from, localStart >= 0 && from.floor === requested.floor
        ? visit.slice(localStart + 1) : [...returnHome, ...visit], now);
      state = { ...state, home, exit, route, returning: false, reporting: false, visit: requested.floor,
        lastErrand: requested.id, nextAt: route.at(-1).end + 5500 };
      errands.delete(person.id);
    } else if (state.returning && !moving) {
      state = { ...state, returning: false, route: timeline(from, [poseAt('upper', home, 'standing-up', 720)], now),
        nextAt: now + 4500 + index * 700 };
    } else if (!moving && now >= state.nextAt) {
      const visits = ['upper', 'upper'];
      for (const floor of ['board', 'lower', 'square', 'city']) if (rooms[floor] && floorCount[floor] < 2) visits.push(floor);
      const floor = choices(visits, random);
      if (floor in floorCount) floorCount[floor]++;
      const route = person.passive && floor === 'upper' && random() < .5
        ? timeline(from, [poseAt('upper', home, 'writing', 4800)], now)
        : trip(home, exit, floor, index, now, random);
      state = { ...state, home, exit, route, visit: floor, nextAt: route.at(-1).end + 5500 + random() * 8500 };
    }
    next.set(person.id, state);
  });
  return next;
}
