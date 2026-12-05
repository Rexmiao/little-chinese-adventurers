// Original, self-contained illustrations for Chinese Adventure.
// All geometry is drawn here; no fonts, external images, or branded characters.
let serial = 0;
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const ellipse = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect = (x, y, w, h, radius, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, color = '#354557', width = 3) => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
const eyes = (x, y, gap = 30, r = 4.4) => circle(x, y, r, '#304052') + circle(x + gap, y, r, '#304052') + circle(x - 1.2, y - 1.5, r * .28, '#fff') + circle(x + gap - 1.2, y - 1.5, r * .28, '#fff');
const cheeks = (x, y, gap = 52) => ellipse(x, y, 8, 4.5, '#f6a5a3', 'opacity=".72"') + ellipse(x + gap, y, 8, 4.5, '#f6a5a3', 'opacity=".72"');
const smile = (x, y, w = 18) => line(`M${x} ${y} Q${x + w / 2} ${y + 10} ${x + w} ${y}`, '#354557', 3);
const face = (x = 104, y = 101, gap = 30) => eyes(x, y, gap) + cheeks(x - 10, y + 12, gap + 20) + smile(x + gap / 2 - 8, y + 12, 16);
const shine = (d, width = 7) => line(d, '#fff', width).replace('/>', ' opacity=".4"/>');
const ground = (rx = 71) => ellipse(120, 181, rx, 9, '#41536d', 'opacity=".10"') + ellipse(120, 180, rx * .68, 4, '#41536d', 'opacity=".05"');
const palette = {
  dino: '#79c889', trex: '#f4b45f', robot: '#88badc', rocket: '#f38477',
  sheep: '#faf5e8', cow: '#fff8eb', pig: '#f4b0b9', chicken: '#fff1b6', cat: '#efb976',
  dog: '#cc9a74', rabbit: '#f8eee7', panda: '#fff9ee', lion: '#f7c766', elephant: '#acb6d8',
  giraffe: '#f3cd75', water: '#81cde1', apple: '#ef827a', carrot: '#f2aa5d', leaf: '#8bc88a',
  house: '#f4be8a', tree: '#83bf91', sun: '#f8d474', moon: '#f7e3a1', star: '#f8d478',
  planet: '#baa3d9', bridge: '#d4ae8b', 'red-block': '#ee9085', 'blue-block': '#81b8db',
  'yellow-block': '#edcb72', 'green-block': '#8bc396'
};
function tone(color, amount) {
  if (!/^#[\da-f]{6}$/i.test(color)) return color;
  const channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  return '#' + channels.map(c => Math.round(amount > 0 ? c + (255 - c) * amount : c * (1 + amount)).toString(16).padStart(2, '0')).join('');
}

/** Return a complete transparent SVG. size is the pixel width (height keeps its ratio). */
export function art(name, opts = {}) {
  const id = `ca-art-${++serial}`;
  const color = esc(opts.color || palette[name] || '#9bc8ae');
  const size = Number.isFinite(Number(opts.size)) && Number(opts.size) > 0 ? Number(opts.size) : 240;
  const g = `url(#${id}-body)`;
  const defs = `<defs><linearGradient id="${id}-body" x1="0" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="${tone(color, .14)}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${tone(color, -.09)}"/></linearGradient><linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c3eaf2"/><stop offset="1" stop-color="#7eb7d1"/></linearGradient><linearGradient id="${id}-fire" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f7bf71"/><stop offset="1" stop-color="#f9e9ab"/></linearGradient></defs>`;
  let s = '';
  if (name.endsWith('-block')) {
    s = ground(78) + path('M39 86 153 61 202 88 88 115Z', color) + path('M39 86 88 115 88 174 39 145Z', color) + path('M88 115 202 88 202 146 88 174Z', color);
    s += path('M39 86 88 115 88 174 39 145Z', '#fff', 'opacity=".14"') + path('M88 115 202 88 202 146 88 174Z', '#25384b', 'opacity=".11"');
    for (const [x, y] of [[73, 83], [120, 73], [110, 103], [157, 93]]) {
      s += rect(x - 15, y - 13, 30, 14, 7, color) + ellipse(x, y - 12, 15, 6.5, color) + ellipse(x, y - 13, 12, 4.7, '#fff', 'opacity=".27"');
    }
    s += line('M97 123 188 101', '#fff', 3).replace('/>', ' opacity=".22"/>');
  } else if (name === 'dino') {
    s = ground(86) + path('M66 136Q39 140 20 124Q16 122 17 128Q25 154 63 157Z', color);
    s += rect(74, 143, 24, 36, 11, '#6ab57b') + rect(130, 143, 24, 36, 11, '#6ab57b');
    s += path('M55 136Q51 103 86 98Q111 91 135 113Q145 119 146 102L144 65Q140 39 164 31Q185 23 199 40Q207 48 200 60Q193 72 172 70L177 120Q183 147 160 158Q144 166 112 159Q75 170 59 151Z', g);
    s += ellipse(109, 139, 36, 20, '#c8e3a6') + rect(65, 148, 24, 32, 10, color) + rect(140, 148, 23, 32, 10, color);
    s += ellipse(67, 108, 7, 5, '#5eaa75', 'transform="rotate(-29 67 108)"') + ellipse(91, 103, 6, 4.5, '#5eaa75') + ellipse(115, 108, 6, 4, '#5eaa75', 'transform="rotate(25 115 108)"');
    s += eyes(166, 47, 23, 3.5) + cheeks(161, 58, 31) + smile(174, 58, 13) + circle(199, 51, 1.6, '#4c8c62');
    s += shine('M153 64Q150 41 167 37', 5) + shine('M63 129Q65 112 79 109', 6);
    s += line('M69 173V177M77 174V178M145 173V177M153 174V178', '#5c9c6b', 2);
  } else if (name === 'trex') {
    s = ground(79) + path('M90 132Q58 145 30 123Q26 122 28 128Q38 160 85 162Z', color) + rect(94, 145, 26, 34, 10, '#d99651');
    s += path('M88 143Q77 110 107 90L110 65Q110 34 143 31Q178 27 195 48Q207 63 199 83Q192 99 165 98L151 129Q163 164 133 169Q101 177 88 143Z', g);
    s += path('M111 109Q131 102 145 112L142 149Q138 164 120 162Q101 158 107 135Z', '#ffe5ae') + rect(121, 149, 28, 32, 11, color);
    s += path('M117 113Q106 108 101 119L107 126Q116 123 123 124Z', color) + path('M151 107Q158 106 160 115L155 120 147 117Z', color);
    s += eyes(145, 62, 33, 4.2) + cheeks(136, 76, 48) + smile(154, 80, 24) + path('M162 84 168 85 165 92Z', '#fff9ea');
    s += shine('M121 58Q123 40 144 39', 6) + circle(93, 134, 5, '#e3a057') + circle(100, 146, 4, '#e3a057');
  } else if (name === 'robot') {
    s = ground(68) + rect(82, 151, 26, 27, 9, '#aec5d5') + rect(132, 151, 26, 27, 9, '#aec5d5');
    s += rect(74, 167, 40, 13, 6, color) + rect(127, 167, 40, 13, 6, color);
    s += line('M76 112Q49 112 44 135M165 112Q191 104 191 83', '#aac0cf', 12) + circle(44, 139, 12, '#f7efdf') + circle(192, 79, 12, '#f7efdf');
    s += rect(78, 101, 86, 62, 20, '#f6f1e5') + rect(88, 114, 66, 37, 10, color) + rect(102, 151, 36, 4, 2, '#d5ddda');
    s += line('M121 35V22', '#92b2c6', 7) + circle(121, 18, 9, '#f3b678') + circle(118, 15, 2.5, '#ffe9bd');
    s += rect(60, 55, 15, 36, 6, color) + rect(166, 55, 15, 36, 6, color) + rect(71, 34, 99, 75, 24, '#fff8e9');
    s += rect(82, 48, 77, 45, 16, `url(#${id}-glass)`) + eyes(103, 67, 35, 5) + smile(112, 78, 17) + ellipse(93, 81, 6, 3, '#e8b7af') + ellipse(148, 81, 6, 3, '#e8b7af');
    s += shine('M89 60Q91 53 102 54', 4) + circle(101, 130, 5, '#fff4d3') + circle(119, 130, 5, '#fff4d3') + circle(138, 130, 5, '#f4a68a');
    s += line('M103 94H139', '#d9ddd4', 2) + circle(81, 99, 2, '#c7d3cc') + circle(160, 99, 2, '#c7d3cc');
  } else if (name === 'rocket') {
    s = ellipse(120, 185, 52, 6, '#5f6f8a', 'opacity=".08"') + path('M104 141Q94 166 120 192Q147 165 136 141Z', `url(#${id}-fire)`) + path('M111 148Q109 163 121 177Q132 162 128 148Z', '#fff5c9');
    s += path('M89 97Q59 114 64 155L93 142 102 116Z', color) + path('M151 97Q182 115 176 155L146 142 138 116Z', color);
    s += path('M87 106Q84 61 120 20Q157 61 153 106L146 145H95Z', '#fff5e5');
    s += path('M99 49Q109 30 120 20Q133 34 142 50Q121 61 99 49Z', color) + path('M94 130H148L145 146H97Z', color);
    s += circle(120, 88, 25, '#e2a889') + circle(120, 88, 20, `url(#${id}-glass)`) + path('M105 88Q105 73 120 73', 'none', 'stroke="#e9fbfb" stroke-width="5" stroke-linecap="round"');
    s += eyes(113, 89, 15, 2.5) + smile(115, 98, 11) + ellipse(94, 117, 3, 9, '#fff', 'opacity=".7"') + circle(120, 136, 3, '#fff0d3');
    s += circle(105, 69, 2, '#fff8e9') + circle(139, 89, 2, '#fff8e9') + circle(118, 109, 2, '#fff8e9');
  } else if (['cat', 'dog', 'pig', 'panda', 'rabbit', 'lion'].includes(name)) {
    s = ground(60);
    if (name === 'cat') s += path('M157 153Q190 163 184 128Q179 116 170 125', 'none', `stroke="${color}" stroke-width="15" stroke-linecap="round"`);
    if (name === 'dog') s += path('M161 145Q187 132 177 118', 'none', `stroke="${color}" stroke-width="16" stroke-linecap="round"`);
    if (name === 'pig') s += line('M165 143Q187 129 181 145Q172 154 171 142', color, 6);
    s += ellipse(120, 144, 42, 34, g) + ellipse(120, 147, 25, 23, name === 'panda' ? '#eee5d3' : '#fff7e6');
    s += ellipse(91, 173, 19, 9, name === 'panda' ? '#53616c' : color) + ellipse(149, 173, 19, 9, name === 'panda' ? '#53616c' : color);
    if (name === 'rabbit') s += ellipse(97, 43, 14, 37, color, 'transform="rotate(-13 97 43)"') + ellipse(143, 42, 14, 37, color, 'transform="rotate(12 143 42)"') + ellipse(97, 42, 6, 25, '#edbdbe', 'transform="rotate(-13 97 42)"') + ellipse(143, 41, 6, 25, '#edbdbe', 'transform="rotate(12 143 41)"');
    if (name === 'cat' || name === 'pig') s += path('M76 91 78 46 111 69Z', color) + path('M133 69 164 47 169 94Z', color) + path('M83 75 84 57 99 73Z', '#f3b9aa') + path('M145 73 158 59 159 77Z', '#f3b9aa');
    if (name === 'panda') s += circle(81, 66, 20, '#53616c') + circle(159, 66, 20, '#53616c');
    if (name === 'lion') {
      s += circle(120, 97, 60, '#cf935a');
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; s += circle(120 + Math.sin(a) * 47, 97 + Math.cos(a) * 47, 18, '#dba267'); }
      s += circle(81, 69, 14, color) + circle(159, 69, 14, color);
    }
    s += ellipse(120, 98, 48, 43, g);
    if (name === 'dog') s += ellipse(78, 90, 16, 33, '#a87758', 'transform="rotate(14 78 90)"') + ellipse(163, 90, 16, 33, '#a87758', 'transform="rotate(-14 163 90)"') + ellipse(139, 87, 16, 20, '#e9c49d');
    if (name === 'panda') s += ellipse(101, 96, 12, 16, '#53616c', 'transform="rotate(20 101 96)"') + ellipse(139, 96, 12, 16, '#53616c', 'transform="rotate(-20 139 96)"') + circle(102, 95, 4, '#fffaf1') + circle(138, 95, 4, '#fffaf1');
    else s += eyes(101, 95, 38, 4.1);
    s += cheeks(87, 110, 66);
    if (name === 'pig') s += ellipse(120, 115, 22, 14, '#e897a5') + ellipse(112, 114, 3, 4, '#bc7186') + ellipse(129, 114, 3, 4, '#bc7186') + smile(111, 132, 18);
    else s += ellipse(120, 115, 22, 14, name === 'panda' ? '#fff8e9' : '#fff0d9') + path('M114 110Q120 107 126 110Q124 117 120 117Q116 116 114 110Z', name === 'rabbit' ? '#db939f' : '#5c524e') + line('M120 117V121M120 121Q113 128 108 121M120 121Q127 128 132 121', '#665a56', 2);
    if (name === 'cat') s += line('M83 110 66 106M83 116 66 118M157 110 174 106M157 116 174 118', '#aa7f5d', 2) + path('M112 58 117 77 121 59 126 77 131 59', 'none', 'stroke="#ca914f" stroke-width="4" stroke-linecap="round"');
    s += ellipse(83, 145, 10, 17, name === 'panda' ? '#53616c' : color, 'transform="rotate(-20 83 145)"') + ellipse(157, 145, 10, 17, name === 'panda' ? '#53616c' : color, 'transform="rotate(20 157 145)"');
  } else if (name === 'sheep') {
    s = ground(72) + rect(78, 145, 16, 32, 7, '#9b8c85') + rect(140, 145, 16, 32, 7, '#9b8c85');
    s += ellipse(116, 124, 60, 36, '#e9e3d7');
    for (const [x, y, r] of [[70, 118, 22], [84, 96, 23], [112, 91, 25], [140, 101, 25], [160, 122, 22], [141, 143, 23], [108, 146, 26], [79, 141, 22]]) s += circle(x, y, r, color);
    s += ellipse(75, 95, 18, 9, '#b1a092', 'transform="rotate(20 75 95)"') + ellipse(165, 95, 18, 9, '#b1a092', 'transform="rotate(-20 165 95)"') + ellipse(120, 107, 36, 34, '#c4ad96');
    s += circle(99, 78, 14, color) + circle(119, 73, 17, color) + circle(140, 79, 14, color) + face(107, 103, 26);
  } else if (name === 'cow') {
    s = ground(72) + rect(78, 142, 19, 33, 7, color) + rect(144, 142, 19, 33, 7, color) + rect(77, 165, 21, 12, 4, '#627078') + rect(143, 165, 21, 12, 4, '#627078') + ellipse(119, 134, 52, 33, g);
    s += ellipse(91, 131, 17, 21, '#617079', 'transform="rotate(-20 91 131)"') + ellipse(147, 146, 12, 13, '#617079');
    s += path('M84 69Q75 50 88 42L98 66Z', '#d6bb8d') + path('M141 65 152 42Q165 50 157 70Z', '#d6bb8d') + ellipse(72, 83, 21, 12, color, 'transform="rotate(20 72 83)"') + ellipse(169, 83, 21, 12, color, 'transform="rotate(-20 169 83)"');
    s += ellipse(120, 99, 46, 40, color) + ellipse(143, 83, 18, 21, '#617079', 'transform="rotate(-20 143 83)"') + eyes(102, 96, 36, 4) + ellipse(120, 121, 32, 20, '#edb8ab') + ellipse(107, 118, 3, 5, '#ba8a83') + ellipse(134, 118, 3, 5, '#ba8a83') + smile(112, 128, 16);
  } else if (name === 'chicken') {
    s = ground(52) + line('M106 153V177M97 179 106 176 115 180M135 154V177M126 180 135 176 144 179', '#d79b5c', 5);
    s += path('M81 137Q51 121 59 93Q79 93 88 112Z', color) + ellipse(122, 121, 45, 43, g) + circle(130, 79, 34, color);
    s += ellipse(116, 48, 9, 14, '#ea8f82', 'transform="rotate(-24 116 48)"') + ellipse(132, 43, 9, 14, '#ea8f82') + ellipse(146, 49, 9, 13, '#ea8f82', 'transform="rotate(24 146 49)"');
    s += path('M126 96 137 106 148 96 137 89Z', '#e8a354') + eyes(117, 79, 29, 3.8) + cheeks(109, 90, 44) + ellipse(107, 126, 18, 27, '#e8cf8d', 'transform="rotate(-30 107 126)"');
  } else if (name === 'elephant') {
    s = ground(75) + ellipse(116, 135, 55, 34, g) + rect(74, 144, 22, 34, 9, color) + rect(141, 145, 23, 33, 9, color) + ellipse(76, 89, 29, 35, '#99a6cc') + ellipse(164, 89, 29, 35, '#99a6cc') + ellipse(76, 89, 18, 23, '#c6b5cd') + ellipse(164, 89, 18, 23, '#c6b5cd') + ellipse(120, 88, 43, 42, g);
    s += eyes(102, 85, 36, 4.2) + cheeks(91, 100, 58) + path('M107 106V139Q104 163 126 163Q143 161 142 147', 'none', `stroke="${color}" stroke-width="22" stroke-linecap="round"`) + line('M112 133H125M112 142H125', '#95a1c2', 2.5) + shine('M88 76Q93 57 108 57', 5);
  } else if (name === 'giraffe') {
    s = ground(66) + ellipse(106, 137, 44, 29, g) + rect(75, 150, 16, 29, 6, color) + rect(126, 150, 16, 29, 6, color) + path('M121 139 124 66 149 64 155 140Z', color);
    s += ellipse(138, 57, 36, 24, g) + ellipse(108, 47, 17, 8, color, 'transform="rotate(25 108 47)"') + ellipse(165, 44, 17, 8, color, 'transform="rotate(-25 165 44)"') + line('M125 38 122 23M147 36 151 21', '#b58c5a', 6) + circle(121, 20, 6, '#bc945f') + circle(152, 18, 6, '#bc945f');
    s += eyes(128, 54, 23, 3.5) + ellipse(145, 69, 22, 11, '#f7deb2') + smile(139, 69, 12) + ellipse(86, 130, 10, 8, '#c69459') + ellipse(109, 150, 8, 9, '#c69459') + ellipse(137, 108, 9, 10, '#c69459') + ellipse(139, 84, 7, 7, '#c69459');
  } else if (name === 'water') {
    s = ground(47) + path('M120 24Q105 53 79 89Q50 135 83 162Q120 192 157 162Q190 135 160 89Q136 54 120 24Z', g) + shine('M91 101Q73 128 87 143', 8) + face(103, 130, 34);
  } else if (name === 'apple') {
    s = ground(62) + line('M121 64Q116 42 130 27', '#9e7958', 9) + path('M127 46Q138 14 170 30Q159 55 127 46Z', '#8ebd78') + path('M120 68Q92 47 70 70Q43 97 67 143Q86 183 120 163Q154 183 173 143Q197 97 171 70Q149 48 120 68Z', g) + shine('M81 80Q67 88 69 110', 8) + face(102, 115, 36);
  } else if (name === 'carrot') {
    s = ground(44) + path('M107 61Q84 37 91 20Q112 23 120 52Q117 16 136 15Q148 35 128 59Q148 29 164 43Q159 66 132 72Z', '#83b980') + path('M95 64Q117 51 143 67Q157 76 148 101L111 172Q107 181 102 171L86 98Q80 77 95 64Z', g) + line('M91 92 108 97M129 114 142 111M99 131 111 134', '#d68e4e', 4) + eyes(105, 79, 22, 3.2) + smile(111, 88, 12) + shine('M96 73Q89 80 93 91', 5);
  } else if (name === 'leaf') {
    s = ground(56) + path('M61 152Q40 75 103 49Q145 31 182 30Q184 89 161 126Q123 175 61 152Z', g) + line('M61 156Q100 105 164 48', '#5f9b6f', 5) + line('M98 117 90 86M122 93 144 98M139 75 137 54', '#68a377', 3) + shine('M64 127Q60 77 101 61', 6);
  } else if (name === 'house') {
    s = ground(82) + rect(59, 81, 123, 94, 12, g) + path('M36 87 111 30Q120 23 129 30L204 87Q210 96 200 102L120 47 42 102Q29 98 36 87Z', '#e99986') + rect(105, 120, 34, 55, 14, '#b18d76') + circle(130, 148, 3, '#f4d68c') + rect(74, 111, 24, 27, 6, '#a5d6de') + rect(146, 111, 24, 27, 6, '#a5d6de') + line('M86 112V137M75 124H97M158 112V137M147 124H169', '#fff2d8', 3) + rect(156, 39, 17, 27, 3, '#d9907e') + path('M103 83Q120 66 137 83L137 98H103Z', '#ffe6b8') + circle(120, 86, 5, '#f5c985');
  } else if (name === 'tree') {
    s = ground(62) + path('M106 173 109 100 131 100 136 173Z', '#ba9979') + line('M119 136 100 114M122 122 142 100', '#a88769', 6) + circle(84, 96, 37, '#72ad83') + circle(149, 96, 37, '#72ad83') + circle(119, 66, 47, g) + ellipse(106, 45, 23, 9, '#b9dca8', 'transform="rotate(-26 106 45)"') + circle(79, 99, 7, '#94c999') + circle(150, 80, 7, '#94c999');
  } else if (name === 'sun') {
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; s += line(`M${120 + Math.sin(a) * 66} ${99 + Math.cos(a) * 66} ${120 + Math.sin(a) * 79} ${99 + Math.cos(a) * 79}`, color, 8); }
    s += circle(120, 99, 51, g) + shine('M85 79Q93 59 114 60', 6) + face(103, 96, 34);
  } else if (name === 'moon') {
    s = path('M156 30Q110 28 88 62Q63 103 92 143Q124 184 171 159Q181 153 184 145Q140 149 118 112Q91 68 156 30Z', g) + circle(91, 109, 8, '#e8ce93', 'opacity=".65"') + circle(116, 145, 6, '#e8ce93', 'opacity=".65"') + line('M131 143Q137 149 143 143', '#7b745f', 3) + circle(172, 65, 4, '#f2d99c') + circle(189, 96, 3, '#f2d99c');
  } else if (name === 'star') {
    s = ground(66) + path('M120 25Q125 23 129 35L147 73 190 79Q204 81 193 93L162 124 169 166Q170 179 158 173L120 153 82 173Q69 179 71 165L78 124 47 93Q37 81 51 79L93 73 112 35Q116 25 120 25Z', g) + eyes(103, 107, 34, 4) + cheeks(91, 120, 58) + smile(111, 123, 18) + shine('M105 71 119 42', 6);
  } else if (name === 'planet') {
    s = circle(120, 99, 57, g) + path('M72 69Q111 93 168 70M66 101Q117 127 175 103M81 136Q119 153 156 132', 'none', 'stroke="#dfcae9" stroke-width="12" opacity=".65"') + ellipse(120, 106, 99, 24, 'none', 'stroke="#e8cba4" stroke-width="13" transform="rotate(-22 120 106)"') + path('M68 76Q105 34 151 53Q184 74 176 105Q148 106 120 100Q93 93 68 76Z', color) + eyes(108, 79, 28, 3.5) + smile(115, 92, 16) + circle(94, 62, 9, '#fff', 'opacity=".18"');
  } else if (name === 'bridge') {
    s = ground(87) + path('M27 126Q119 55 213 126V171H178V135Q120 94 62 135V171H27Z', g) + path('M26 121Q119 49 214 121', 'none', 'stroke="#e7c9a3" stroke-width="12" stroke-linecap="round"') + line('M44 119V96M76 99V76M111 89V64M146 93V68M181 108V83M203 122V99', '#b28f70', 6) + path('M30 98Q120 31 209 99', 'none', 'stroke="#c7a481" stroke-width="7" stroke-linecap="round"') + line('M32 173H61M179 173H210', '#b28f70', 5);
  } else {
    s = circle(120, 100, 55, g) + face();
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" width="${size}" height="${size * 5 / 6}" role="img" aria-label="${esc(name)}">${defs}<g stroke-linecap="round" stroke-linejoin="round">${s}</g></svg>`;
}

function placed(name, x, y, scale = 1, opts = {}) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${art(name, opts)}</g>`;
}
function cloud(x, y, scale = 1, opacity = .8) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="#fff" opacity="${opacity}">${ellipse(42, 26, 44, 15, '#fff')}${circle(23, 17, 16, '#fff')}${circle(47, 7, 23, '#fff')}${circle(69, 20, 18, '#fff')}</g>`;
}
function sprout(x, y, scale = 1, color = '#79a97a') {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${line('M0 20V0', color, 3)}${ellipse(-7, 7, 10, 5, color, 'transform="rotate(30 -7 7)"')}${ellipse(7, 0, 10, 5, color, 'transform="rotate(-30 7 0)"')}</g>`;
}

/** A complete, layered landscape; every embedded illustration has unique paint ids. */
export function scene(theme = 'dino') {
  const id = `ca-scene-${++serial}`;
  const isSpace = theme === 'space';
  const sky = isSpace ? ['#273451', '#525d84'] : theme === 'farm' ? ['#e1f0e8', '#fff3d8'] : theme === 'blocks' ? ['#f8e8dc', '#fff5df'] : ['#dbeeea', '#f6f3dc'];
  let s = `<defs><linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>${rect(0, 0, 960, 440, 0, `url(#${id}-sky)`)} `;
  if (isSpace) {
    s += ellipse(486, 107, 365, 104, '#7384ae', 'opacity=".1" transform="rotate(-14 486 107)"');
    for (let i = 0; i < 36; i++) {
      const x = 27 + (i * 163) % 906, y = 18 + (i * 79) % 250;
      s += circle(x, y, i % 4 === 0 ? 2.6 : 1.6, '#fff2c9', `opacity="${i % 3 === 0 ? '.85' : '.45'}"`);
    }
    s += placed('planet', 649, 10, .82) + placed('moon', 43, 22, .68) + placed('star', 738, 162, .24) + placed('star', 319, 46, .25);
    s += path('M0 326Q135 252 289 301Q448 344 617 293Q812 245 960 320V440H0Z', '#8e91b3') + path('M0 367Q155 320 346 369Q565 413 764 352Q875 326 960 352V440H0Z', '#b3abc6');
    s += ellipse(164, 362, 65, 14, '#8986a8', 'opacity=".6"') + ellipse(769, 385, 92, 17, '#9990b2') + ellipse(465, 414, 42, 8, '#9990b2');
    s += path('M331 440Q378 368 443 339Q498 314 522 269', 'none', 'stroke="#dbd0d7" stroke-width="44" opacity=".55"');
    s += placed('rocket', 352, 70, 1.55) + placed('robot', 640, 234, .91) + placed('star', 164, 242, .6);
    s += line('M713 275V201', '#ddd7df', 4) + path('M713 200 758 210 713 227Z', '#eab88c');
    s += circle(101, 405, 7, '#c5bad1') + circle(842, 336, 4, '#c5bad1') + ellipse(874, 420, 20, 8, '#9990b2');
  } else if (theme === 'blocks') {
    s += circle(805, 84, 44, '#f5d49b') + cloud(88, 57, 1.2, .72) + cloud(589, 77, .85, .65);
    s += path('M0 279Q207 200 393 277Q588 331 960 232V440H0Z', '#e8d9bd') + path('M0 327Q240 260 464 332Q695 398 960 304V440H0Z', '#d8ddc2');
    s += path('M-50 427Q146 291 398 338Q611 378 1010 329', 'none', 'stroke="#f8edda" stroke-width="78"');
    s += placed('blue-block', 63, 224, .96) + placed('yellow-block', 84, 155, .96) + placed('red-block', 105, 86, .96);
    s += placed('green-block', 691, 258, 1.03) + placed('blue-block', 713, 182, 1.03) + placed('yellow-block', 735, 106, 1.03);
    s += placed('robot', 336, 164, 1.36) + placed('red-block', 551, 315, .49) + placed('green-block', 270, 322, .45);
    s += sprout(34, 380, 1.4) + sprout(886, 402, 1.3) + circle(643, 107, 5, '#e7c697') + path('M615 164 620 151 625 164 638 169 625 174 620 187 615 174 602 169Z', '#e9ba8e');
  } else if (theme === 'farm') {
    s += circle(801, 74, 42, '#f4d68b') + cloud(115, 56, 1.45) + cloud(582, 73, .95);
    s += path('M0 252Q182 177 363 246Q523 305 726 221Q865 178 960 221V440H0Z', '#bdd6a6') + path('M0 315Q224 224 456 315Q718 385 960 278V440H0Z', '#a6c395');
    s += rect(65, 182, 166, 117, 8, '#d99b83') + path('M40 186 146 109 253 186Z', '#b47765') + rect(115, 218, 66, 82, 7, '#f8e5c1') + rect(126, 232, 44, 68, 4, '#a27765') + line('M128 237 168 295M169 237 128 295', '#e5c8a1', 5) + circle(147, 176, 17, '#f6e2ba') + circle(147, 176, 11, '#a9c8c6');
    s += path('M0 365Q275 270 537 383Q714 459 960 367V440H0Z', '#e8dbad');
    for (let i = 0; i < 6; i++) s += rect(582 + i * 57, 241, 10, 69, 4, '#f7e9cb');
    s += rect(573, 255, 312, 8, 3, '#f7e9cb') + rect(573, 285, 312, 8, 3, '#f7e9cb');
    s += placed('cow', 257, 195, 1.05) + placed('sheep', 534, 230, .84) + placed('pig', 707, 264, .75) + placed('chicken', 78, 294, .65) + placed('tree', 787, 77, .9);
    s += sprout(467, 402, 1.3) + sprout(35, 411, 1.2) + sprout(902, 351, 1.2);
    for (const [x, y] of [[475, 319], [688, 411], [214, 406]]) s += circle(x, y, 4, '#f9edba') + circle(x + 5, y - 5, 4, '#f9edba') + circle(x + 10, y, 4, '#f9edba') + circle(x + 5, y + 5, 4, '#f9edba') + circle(x + 5, y, 3, '#e4b76b');
  } else {
    s += circle(802, 72, 42, '#f2d698') + cloud(84, 55, 1.35) + cloud(549, 78, 1.05);
    s += path('M0 242 115 118Q126 108 138 120L256 252 383 157Q396 145 409 159L537 272 705 128Q717 115 731 130L899 270 960 224V440H0Z', '#b4d0bc');
    s += path('M0 291Q182 203 373 281Q561 352 751 262Q883 206 960 254V440H0Z', '#a7c6a2') + path('M0 348Q202 261 404 335Q642 425 960 300V440H0Z', '#c0d29d');
    s += path('M97 440Q216 345 413 362Q628 386 788 285', 'none', 'stroke="#ede3b9" stroke-width="65"') + path('M100 440Q218 347 413 364Q625 388 788 285', 'none', 'stroke="#f8edce" stroke-width="42"');
    s += placed('tree', 5, 154, .9) + placed('tree', 756, 123, 1.0) + placed('trex', 614, 202, .88) + placed('dino', 245, 134, 1.5);
    s += sprout(91, 394, 1.8) + sprout(743, 410, 1.7) + sprout(882, 358, 1.25) + sprout(210, 324, .9);
    s += ellipse(182, 389, 16, 8, '#b9bf9d') + ellipse(854, 407, 22, 9, '#b4bea0') + ellipse(554, 427, 12, 5, '#b4bea0');
    s += path('M157 251Q145 225 164 222Q181 227 167 249Q188 233 193 249Q190 264 168 254Z', '#e9b8a0') + line('M166 246 168 258', '#a89676', 2);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 440" width="960" height="440" role="img" aria-label="${esc(theme)} landscape">${s}</svg>`;
}
