// Coordinates follow the studio artwork shipped with the public edition.
const seats = [
  {"id": "1","room": "Yönetim","position": [23.7,35.6],"marker": [21.8,29.5],"surface": {"kind": "paper","points": [[14.6,21.6],[16.6,19.6],[25.1,21.8],[23.900000000000002,36.3],[14.6,34.3]],"depth": 34.6}},
  {"id": "2","room": "Planlama","position": [25.1,65.8],"marker": [24.8,59.1],"surface": {"kind": "paper","points": [[16.2,54.2],[18.2,52.2],[30.9,54.4],[29.7,67.4],[16.2,65.4]],"depth": 64.8}},
  {"id": "3","room": "Geliştirme","position": [51.4,31.1],"marker": [52.2,23.4],"surface": {"kind": "screen","points": [[48,25],[50,23],[58.3,25.2],[57.099999999999994,32.8],[48,30.799999999999997]],"depth": 30.1}},
  {"id": "4","room": "Geliştirme","position": [66.5,35],"marker": [66.8,26.7],"surface": {"kind": "screen","points": [[62.3,29],[64.3,27],[72.8,29.2],[71.6,36.7],[62.3,34.7]],"depth": 34}},
  {"id": "5","room": "Test ve kalite","position": [65.9,83.3],"marker": [65.9,72.8],"surface": {"kind": "screen","points": [[61.2,74.2],[63.2,72.2],[72.5,74.4],[71.3,85.4],[61.2,83.4]],"depth": 82.3}},
  {"id": "6","room": "Test ve kalite","position": [79.7,87.9],"marker": [79.4,77.4],"surface": {"kind": "screen","points": [[75,78.7],[77,76.7],[86.0,78.9],[84.8,89.6],[75,87.6]],"depth": 86.9}},
  {"id": "7","room": "Planlama","position": [14.2,76.3],"marker": [15.3,66.9],"surface": {"kind": "screen","points": [[10.5,66.4],[12.5,64.4],[20.4,66.60000000000001],[19.2,76.1],[10.5,74.1]],"depth": 75.3}},
  {"id": "8","room": "Planlama","position": [26.1,80.0],"marker": [27.7,70.6],"surface": {"kind": "screen","points": [[22.5,70.4],[24.5,68.4],[32.4,70.60000000000001],[31.2,79.2],[22.5,77.2]],"depth": 79.0}},
  {"id": "9","room": "Geliştirme","position": [79.4,39.6],"marker": [80.4,30.7],"surface": {"kind": "screen","points": [[75.5,33.5],[77.5,31.5],[86.3,33.7],[85.1,41.1],[75.5,39.1]],"depth": 38.6}},
  {"id": "10","room": "Geliştirme","position": [47.7,46.5],"marker": [48.4,36.5],"surface": {"kind": "screen","points": [[43.9,39.6],[45.9,37.6],[55.1,39.800000000000004],[53.9,46.9],[43.9,44.9]],"depth": 45.5}},
  {"id": "11","room": "Geliştirme","position": [61.8,50.3],"marker": [62.7,41.2],"surface": {"kind": "screen","points": [[58.2,43.4],[60.2,41.4],[68.9,43.6],[67.7,50.9],[58.2,48.9]],"depth": 49.3}},
  {"id": "12","room": "Geliştirme","position": [76.0,55.0],"marker": [77.4,45.8],"surface": {"kind": "screen","points": [[72.0,48.5],[74.0,46.5],[82.6,48.7],[81.39999999999999,55.7],[72.0,53.7]],"depth": 54.0}},
];
export const defaultOffice = {
  desks: seats,
  staff: [],
  designs: [
    ['Ada', '#535d76'],
    ['Toprak', '#845c43'],
    ['Mavi', '#486a88'],
    ['Ardıç', '#47695b'],
    ['Bakır', '#93654d'],
    ['Kömür', '#4f505a'],
    ['Menekşe', '#786089'],
    ['Fıstık', '#617445'],
    ['Kiremit', '#a05d51'],
    ['Kum', '#9a8156'],
    ['Deniz', '#407177'],
    ['Gece', '#404961'],
    ['Bordo', '#7b4252'],
    ['Turunç', '#a66b33'],
    ['Kurşun', '#657478'],
  ].map(([name, coat], index) => ({
    id: 'style-' + (index + 1), name, coat,
    motion: { stride: .44 + (index % 5) * .04, work: .47 + (index % 6) * .04, seat: 21 + index % 5, reach: 11 + index % 5 },
  })),
};
export const defaultSeats = {
  manager: { desk: '1', design: 'style-1', fixedName: true },
  developer: { desk: '3', design: 'style-2', area: 'geliştirme', focus: 'Uygulama geliştirme' },
  reviewer: { desk: '6', design: 'style-3', area: 'test', focus: 'Test ve kod inceleme' },
};
export const terrace = {
  name: 'Şehir terası',
  image: '/terrace.webp',
  alt: 'Şehre bakan geniş teras, kahve tezgâhı ve balkon',
  hotspots: [
    { id: 'coffee', label: 'Kahve tezgâhı', point: [25, 50] },
    { id: 'balcony', label: 'Balkon', point: [75, 49] },
  ],
  foreground: [
    { depth: 62, points: [[9, 40], [25, 39], [30, 42], [32, 51], [30, 56], [17, 60], [11, 61]] },
    { depth: 60, points: [[88, 44], [91, 42], [93, 45], [93, 58], [89, 58], [87, 56]] },
  ],
};

export const townSquare = {
  name: 'Meydan',
  image: '/square.webp',
  alt: 'Bir çeşmesi ve dinlenme bankı olan şehir meydanı',
  hotspots: [
    { id: 'bench', label: 'Meydan bankı', point: [36, 56] },
    { id: 'fountain', label: 'Çeşme', point: [58, 43] },
  ],
  foreground: [
    { depth: 56, points: [[47, 45], [53, 38], [64, 38], [69, 44], [70, 49], [67, 53], [62, 55], [51, 54], [47, 50]] },
    { depth: 61, points: [[33, 54], [38, 51], [40, 52], [41, 58], [33, 62]] },
  ],
};
