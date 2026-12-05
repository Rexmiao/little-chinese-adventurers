// Each part fills one 200 × 95 construction slot. Stack 2, 1, 0 from top
// to bottom. Flat joining edges keep the finished object visually connected.
const HOUSE = [
  // Red foundation: embossed studs, masonry seams, and a welcoming doorstep.
  `<rect x="18" y="0" width="164" height="87" rx="12" fill="#dc6660"/>
   <path d="M18 0h164v17H18Z" fill="#e57569"/>
   <path d="M170 0h12v74q0 13-12 13Z" fill="#be514f"/>
   <path d="M20 27h150M20 49h150M20 71h150M72 28v20M128 50v20M51 50v20M130 28v20" fill="none" stroke="#c75450" stroke-width="3"/>
   <g fill="#bd5350"><ellipse cx="43" cy="14" rx="13" ry="6"/><ellipse cx="81" cy="14" rx="13" ry="6"/><ellipse cx="119" cy="14" rx="13" ry="6"/><ellipse cx="157" cy="14" rx="13" ry="6"/></g>
   <g fill="#f6a195"><ellipse cx="43" cy="10" rx="12" ry="5"/><ellipse cx="81" cy="10" rx="12" ry="5"/><ellipse cx="119" cy="10" rx="12" ry="5"/><ellipse cx="157" cy="10" rx="12" ry="5"/></g>
   <path d="M26 22v49q0 7 7 7" fill="none" stroke="#f09286" stroke-width="5" stroke-linecap="round"/>
   <rect x="67" y="64" width="66" height="14" rx="5" fill="#f7c7a0"/>
   <rect x="59" y="77" width="82" height="15" rx="6" fill="#ffe4bd"/>
   <path d="M65 80h70" stroke="#fff3d9" stroke-width="3" stroke-linecap="round"/>`,
  // Blue walls continue directly from the roof to the foundation.
  `<path d="M18 0h164v95H18Z" fill="#7db7db"/>
   <path d="M171 0h11v95h-11Z" fill="#629ac1"/>
   <path d="M23 3h142" stroke="#b9dff0" stroke-width="5" stroke-linecap="round"/>
   <path d="M79 95V48a21 21 0 0 1 42 0v47Z" fill="#fff1d6"/>
   <path d="M85 95V49a15 15 0 0 1 30 0v46Z" fill="#d9a478"/>
   <path d="M91 90V51a9 9 0 0 1 18 0v39Z" fill="#e8b98c"/>
   <circle cx="108" cy="70" r="3" fill="#fff2cf"/>
   <rect x="29" y="23" width="35" height="35" rx="9" fill="#fff1d6"/>
   <rect x="34" y="28" width="25" height="25" rx="5" fill="#4b839e"/>
   <path d="M46.5 29v23M35 40.5h23" stroke="#fff1d6" stroke-width="3"/>
   <path d="M36 31l8-1-8 9Z" fill="#a6d7e4"/>
   <rect x="136" y="23" width="35" height="35" rx="9" fill="#fff1d6"/>
   <rect x="141" y="28" width="25" height="25" rx="5" fill="#4b839e"/>
   <path d="M153.5 29v23M142 40.5h23" stroke="#fff1d6" stroke-width="3"/>
   <path d="M143 31l8-1-8 9Z" fill="#a6d7e4"/>
   <rect x="26" y="61" width="41" height="7" rx="3.5" fill="#568da9"/>
   <rect x="133" y="61" width="41" height="7" rx="3.5" fill="#568da9"/>
   <path d="M22 93h54m48 0h54" stroke="#659fc5" stroke-width="4"/>`,
  // Broad yellow roof with a rounded ridge, warm highlights and brick joints.
  `<rect x="145" y="18" width="19" height="44" rx="5" fill="#d96a60"/>
   <rect x="142" y="16" width="25" height="9" rx="4" fill="#ee9583"/>
   <path d="M7 84 90 10q10-9 20 0l83 74q10 11-4 11H11Q-3 95 7 84Z" fill="#efc256"/>
   <path d="m19 81 77-67q4-4 8 0l72 63" fill="none" stroke="#ffe5a0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
   <path d="M55 44h90M33 65h134M80 45v19m38-19v19m-59 2v17m41-17v17m42-17v17" fill="none" stroke="#dca845" stroke-width="2.5"/>
   <rect x="8" y="83" width="184" height="12" rx="5" fill="#e7b049"/>
   <path d="M16 86h168" stroke="#ffdb83" stroke-width="3" stroke-linecap="round"/>`,
];

const ROCKET = [
  // Blue engine and small fins meet the capsule above without a gap.
  `<path d="M59 20Q38 27 29 67l-4 17q0 6 7 3l35-15Z" fill="#5f9fc9"/>
   <path d="M141 20q21 7 30 47l4 17q0 6-7 3l-35-15Z" fill="#5f9fc9"/>
   <path d="m37 72 17-35-5 39Z" fill="#9bcee4"/>
   <path d="m163 72-17-35 5 39Z" fill="#477ca8"/>
   <path d="M54 0h92v57q0 14-15 20H69Q54 71 54 57Z" fill="#72b1d6"/>
   <path d="M135 0h11v57q0 14-15 20h-7q11-9 11-22Z" fill="#518eb9"/>
   <path d="M61 4v44" stroke="#b2ddee" stroke-width="5" stroke-linecap="round"/>
   <rect x="60" y="59" width="80" height="16" rx="8" fill="#46779b"/>
   <rect x="70" y="71" width="60" height="12" rx="5" fill="#34566f"/>
   <path d="M81 82q-4 7-1 13 9-1 13-8 2 5 7 8 5-3 7-8 4 7 13 8 3-6-1-13Z" fill="#f3b459"/>
   <path d="M91 82q0 8 9 13 9-5 9-13Z" fill="#ffe29a"/>
   <path d="M76 64h48" stroke="#9ac5df" stroke-width="3" stroke-linecap="round"/>`,
  // Yellow cabin and its friendly face are visible through a round blue window.
  `<path d="M54 0h92v95H54Z" fill="#f1ca65"/>
   <path d="M135 0h11v95h-11Z" fill="#d9ad50"/>
   <path d="M61 5v68" stroke="#ffe5a0" stroke-width="5" stroke-linecap="round"/>
   <circle cx="100" cy="38" r="28" fill="#fff0c7"/>
   <circle cx="100" cy="38" r="23" fill="#75badb"/>
   <path d="M82 29q10-13 26-9" fill="none" stroke="#b9e3ee" stroke-width="4" stroke-linecap="round"/>
   <ellipse cx="91" cy="36" rx="2.8" ry="3.8" fill="#365570"/>
   <ellipse cx="109" cy="36" rx="2.8" ry="3.8" fill="#365570"/>
   <circle cx="90" cy="35" r=".9" fill="#fff"/><circle cx="108" cy="35" r=".9" fill="#fff"/>
   <path d="M94 46q6 6 12 0" fill="none" stroke="#365570" stroke-width="2.5" stroke-linecap="round"/>
   <ellipse cx="83" cy="43" rx="4" ry="2.5" fill="#e9b3aa"/><ellipse cx="117" cy="43" rx="4" ry="2.5" fill="#e9b3aa"/>
   <path d="M74 77h52" stroke="#dfb354" stroke-width="3" stroke-linecap="round"/>
   <rect x="89" y="74" width="22" height="12" rx="5" fill="#fff0c7"/>
   <circle cx="96" cy="80" r="2" fill="#83b79c"/><circle cx="104" cy="80" r="2" fill="#e58a72"/>
   <path d="M54 92h92" stroke="#dfb354" stroke-width="4"/>`,
  // Soft red nose tapers to a rounded tip, with a flat capsule-width join.
  `<path d="M54 95V79C54 47 79 14 94 5q6-5 12 0c15 9 40 42 40 74v16Z" fill="#e6796c"/>
   <path d="M104 5c17 15 31 44 31 72v18h11V79c0-32-25-65-40-74Z" fill="#ce5f5b"/>
   <path d="M67 72c1-22 17-47 29-58" fill="none" stroke="#f5b3a0" stroke-width="7" stroke-linecap="round"/>
   <path d="M57 82h86v13H57Z" fill="#d96a60"/>
   <path d="M63 85h72" stroke="#f39a86" stroke-width="3" stroke-linecap="round"/>
   <ellipse cx="100" cy="59" rx="10" ry="8" fill="#f0a28c"/>
   <path d="m100 53 1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5Z" fill="#ffdb91"/>`,
];

const LABELS = {
  house: ['红色积木底座', '蓝色墙壁和米白门窗', '黄色三角屋顶'],
  rocket: ['蓝色发动机和小鳍', '黄色船舱和圆窗笑脸', '红色圆润尖顶'],
};

export function constructionPiece(kind, part) {
  if ((kind !== 'house' && kind !== 'rocket') || !Number.isInteger(part) || part < 0 || part > 2) return '';
  const shapes = kind === 'house' ? HOUSE : ROCKET;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 95" width="200" height="95" role="img" aria-label="${LABELS[kind][part]}" focusable="false">${shapes[part]}</svg>`;
}
