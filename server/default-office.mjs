// Coordinates follow the studio artwork shipped with the public edition.
const seats = [
  ['Yönetim', [26, 37], [19, 28]],
  ['Planlama', [28, 63], [22, 58]],
  ['Geliştirme', [54, 34], [51, 25]],
  ['Geliştirme', [69, 40], [67, 29]],
  ['Test ve kalite', [66, 83], [63, 74]],
  ['Test ve kalite', [80, 89], [80, 78]],
  ['Planlama', [14, 76], [14, 68]],
  ['Planlama', [27, 82], [26, 75]],
  ['Geliştirme', [81, 43], [81, 34]],
  ['Geliştirme', [49, 49], [48, 39]],
  ['Geliştirme', [64, 55], [64, 45]],
  ['Geliştirme', [77, 59], [76, 50]],
];
export const defaultOffice = {
  desks: seats.map(([room, position, marker], index) => ({ id: String(index + 1), room, position, marker })),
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
  foreground: [
    { depth: 62, points: [[9, 40], [25, 39], [30, 42], [32, 51], [30, 56], [17, 60], [11, 61]] },
    { depth: 60, points: [[88, 44], [91, 42], [93, 45], [93, 58], [89, 58], [87, 56]] },
  ],
};

export const townSquare = {
  name: 'Meydan',
  image: '/square.webp',
  alt: 'Bir çeşmesi ve dinlenme bankı olan şehir meydanı',
  foreground: [
    { depth: 56, points: [[47, 45], [53, 38], [64, 38], [69, 44], [70, 49], [67, 53], [62, 55], [51, 54], [47, 50]] },
    { depth: 61, points: [[33, 54], [38, 51], [40, 52], [41, 58], [33, 62]] },
  ],
};
