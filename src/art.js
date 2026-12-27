const paths = {
  board: 'M3 4h18v16H3zM3 10h18M9 10v10M7 2v4M17 2v4',
  people:
    'M15 20v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m7-7a3.5 3.5 0 0 1 0 7m2 4q4 1 4 6',
  log: 'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v6l3 2',
  undo: 'M4 10h11a6 6 0 0 1 0 12M9 5l-5 5 5 5',
  redo: 'M20 10H9a6 6 0 0 0 0 12M15 5l5 5-5 5',
  file: 'M3 5h7l2 3h9v12H3zM3 11h18',
  edit: 'm4 16 13-13 4 4L8 20l-5 1zM14 6l4 4',
  plus: 'M5 12h14M12 5v14',
  absent: 'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m7-2H22',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  check: 'm4 13 5 5L21 6',
  close: 'm6 6 12 12M6 18 18 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  alert: 'M12 3 2 21h20zM12 10v4m0 3v.2',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  print: 'M6 8V3h12v5M6 17H2V9h20v8h-4M6 14h12v7H6zM18 11.5h.2',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0m-2 5 7 7',
  sprout: 'M12 21v-8C11 6 17 3 22 3c0 7-3 11-10 11C11 8 7 7 2 7c0 6 4 9 10 9',
  chevron: 'm9 6 6 6-6 6',
  room: 'M4 20V9l8-6 8 6v11H4ZM9 20v-7h6v7',
  flag: 'M5 22V4m0 1C10-1 15 9 21 3v10c-6 6-11-4-16 2',
  water: 'M2 7q3-3 6 0t6 0t7 0M2 12q3-3 6 0t6 0t7 0M2 17q3-3 6 0t6 0t7 0',
  tree: 'M12 22v-5m-8 0 5-7H6l6-8 6 8h-3l5 7Z',
};
export const icon = (name) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

export const mark = `<svg width="38" height="40" aria-hidden="true" viewBox="0 0 38 40" fill="#145c47">
  <path d="M9 39Q12 21 26 9" stroke="#145c47" fill="none" stroke-width="2.3"/>
  <path d="M22 13Q22 1 35 1Q34 12 22 13M17 20Q7 12 14 3Q21 8 17 20M12 29Q1 25 3 13Q13 16 12 29M17 20Q25 10 36 16Q29 25 17 20M12 29Q19 21 31 26Q24 35 12 29"/>
  <circle cx="5" cy="6" r="3.4" fill="#e87744"/></svg>`;

// A small original cut-paper landscape. Repeated awnings and trees share geometry.
function tent(x, y, k, dark, light) {
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M3 45V18h64v27" fill="#ffe9b8" stroke="#173e35" stroke-width="2.5"/>
    <path d="M42 45V21h24v24M11 39V25h22v14" fill="#2d6551"/>
    <path d="M0 17 12 0h46l12 17v4q-6 6-14 0-7 6-14 0-7 6-14 0-7 6-14 0-7 6-14 0Z" fill="${dark}"/>
    <path d="M14 21v-4L21 0h9l-2 17v4q-7 6-14 0M42 21v-4L40 0h9l7 17v4q-7 6-14 0" fill="${light}"/>
    <path d="M0 17h70v3H0Z" fill="#173e35" opacity=".13"/>
    <path d="M6 37h33v8H6z" fill="${dark}"/>
    <circle cx="15" cy="34" r="4" fill="#f3c655"/><circle cx="23" cy="34" r="4" fill="#ef7446"/>
  </g>`;
}
export const landscape = `<svg viewBox="0 0 346 109" aria-hidden="true" class="landscape" preserveAspectRatio="xMidYMid slice">
  <path fill="#d9eee6" d="M0 0h346v109H0z"/>
  <circle fill="#f7bd55" cx="254" cy="34" r="23"/>
  <path d="M0 34Q58 16 136 59T270 41Q316 23 346 29V109H0" fill="#9fcbac"/>
  <path d="M0 68Q125 36 221 58T346 41V109H0" fill="#6ca486"/>
  <path d="M0 91Q138 60 346 77V109H0" fill="#c9d887"/>
  <g fill="#28674d">${[
    [-2, 11],
    [17, 32],
    [39, 26],
    [211, 40],
    [290, 22],
    [322, 5],
    [343, 19],
  ]
    .map(([x, y]) => `<path d="M0 0q-31 49-5 52v18h10V52Q31 52 0 0" transform="translate(${x} ${y})"/>`)
    .join('')}</g>
  <path d="M-10 2Q80 58 196 -7" fill="none" stroke="#164638" stroke-width="1.5"/>
  ${['#d95f39', '#fffcdb', '#19654f', '#dfa42c', '#d95f39', '#fffcdb', '#19654f', '#dfa42c', '#d95f39'].map((c, i) => `<path transform="translate(${11 + i * 19} ${27 - (i - 4) ** 2 * 1.04}) rotate(${(4 - i) * 6})" fill="${c}" d="M-6 0h12L0 11Z"/>`).join('')}
  ${tent(222, 50, 0.78, '#326c60', '#fff0c9')}${tent(54, 44, 0.97, '#d97447', '#ffe9c6')}${tent(130, 35, 1.24, '#e7a43b', '#fff2c9')}
  <path fill="#f5e5b4" d="M175 91Q222 86 245 109h-83q46-12 13-18"/>
  <path fill="#154e3e" d="M0 109V66q20 2 23 28 21-20 35 2 16-14 43 13m143 0q10-20 32-15 9-28 31-10 7-34 39-31v56"/>
  <path fill="none" stroke="#2e634e" stroke-width="1.6" d="M189 17q4-3 8 1 3-6 8-5m1 10q3-3 7 0 3-5 7-4"/>
</svg>`;
