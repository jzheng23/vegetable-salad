/**
 * Original inline SVG artwork. Everything is drawn locally so the game has no
 * external image, font, or icon dependencies.
 */

const shadow = (opacity = 0.13) =>
  `<ellipse cx="50" cy="87" rx="28" ry="5.5" fill="#1e3d2f" opacity="${opacity}"/>`;

function tomatoInner() {
  return `
    ${shadow()}
    <path d="M50 25C34 14 13 24 14 47 14 67 31 86 50 86 69 86 86 67 86 47 86 24 66 14 50 25Z" fill="#E95542"/>
    <path d="M20 49C21 66 33 79 47 82 30 80 18 66 18 49Z" fill="#C83E31" opacity=".72"/>
    <path d="M61 28C75 29 81 41 80 54" fill="none" stroke="#FF9A84" stroke-width="5" stroke-linecap="round" opacity=".9"/>
    <path d="M50 34C43 22 34 18 24 20 32 26 37 32 39 38 34 34 25 32 19 35 30 41 39 43 46 40Z" fill="#4C8247"/>
    <path d="M50 34C57 22 66 18 76 20 68 26 63 32 61 38 66 34 75 32 81 35 70 41 61 43 54 40Z" fill="#3E723E"/>
    <path d="M47 35 50 16 53 35Z" fill="#639B57"/>
    <circle cx="50" cy="35" r="4.2" fill="#356538"/>
  `;
}

function cucumberInner() {
  return `
    <g transform="rotate(-33 50 50)">
      <ellipse cx="50" cy="54" rx="43" ry="32" fill="#1e3d2f" opacity=".14"/>
      <ellipse cx="50" cy="50" rx="43" ry="32" fill="#2C7A4E"/>
      <ellipse cx="50" cy="50" rx="38" ry="27" fill="#73B16B"/>
      <ellipse cx="50" cy="50" rx="31" ry="21" fill="#DDECAE"/>
      <ellipse cx="50" cy="50" rx="10" ry="7" fill="#F0F7D3"/>
      <g fill="#A3C876">
        <ellipse cx="68" cy="50" rx="3.2" ry="2.2"/>
        <ellipse cx="59" cy="59" rx="3.2" ry="2.2" transform="rotate(-55 59 59)"/>
        <ellipse cx="41" cy="59" rx="3.2" ry="2.2" transform="rotate(55 41 59)"/>
        <ellipse cx="32" cy="50" rx="3.2" ry="2.2"/>
        <ellipse cx="41" cy="41" rx="3.2" ry="2.2" transform="rotate(-55 41 41)"/>
        <ellipse cx="59" cy="41" rx="3.2" ry="2.2" transform="rotate(55 59 41)"/>
      </g>
      <path d="M15 43C20 29 34 22 49 22" fill="none" stroke="#9ACD88" stroke-width="4" stroke-linecap="round" opacity=".85"/>
    </g>
  `;
}

function carrotInner() {
  return `
    <g transform="rotate(-38 50 50)">
      <path d="M50 36C43 26 35 21 27 22 31 31 38 37 47 40Z" fill="#4A8646"/>
      <path d="M50 36C49 24 51 15 56 10 61 19 59 29 54 38Z" fill="#5C9A52"/>
      <path d="M52 36C59 26 67 23 75 25 70 33 63 38 55 40Z" fill="#427B40"/>
      <path d="M50 33C65 33 70 46 65 60L54.5 88Q50 96 45.5 88L35 60C30 46 35 33 50 33Z" fill="#EF8A2D"/>
      <path d="M59 44C63 52 62 61 59 70L52.5 89Q58 87 60 82L65 60C68 51 66 44 59 44Z" fill="#D66D1F" opacity=".58"/>
      <g fill="none" stroke="#FFB45D" stroke-width="3" stroke-linecap="round">
        <path d="M40 52Q44 64 46 72"/>
        <path d="M49 49Q50 63 50 77"/>
        <path d="M57 52Q55 61 53 68"/>
      </g>
    </g>
  `;
}

function cabbageInner() {
  return `
    ${shadow()}
    <path d="M50 16C71 16 85 34 81 54 77 75 62 88 50 88 38 88 23 75 19 54 15 34 29 16 50 16Z" fill="#6F3D83"/>
    <path d="M50 22C65 23 76 38 73 54 70 69 59 81 50 81 41 81 30 69 27 54 24 38 35 23 50 22Z" fill="#8D51A3"/>
    <path d="M50 29C61 34 65 47 61 60 58 71 53 76 50 76 47 76 42 71 39 60 35 47 39 34 50 29Z" fill="#B476C4"/>
    <g fill="none" stroke="#ECD7F1" stroke-width="3.6" stroke-linecap="round" opacity=".82">
      <path d="M50 23C47 42 47 62 50 82"/>
      <path d="M36 38C42 45 45 53 45 62"/>
      <path d="M64 38C58 45 55 53 55 62"/>
    </g>
    <path d="M32 35C37 29 43 25 49 23" fill="none" stroke="#D6A6E3" stroke-width="4" stroke-linecap="round" opacity=".8"/>
  `;
}

function pepperInner() {
  return `
    ${shadow()}
    <path d="M50 28C38 23 20 26 17 44 14 59 24 79 36 83 42 85 46 78 50 78 54 78 58 85 64 83 76 79 86 59 83 44 80 26 62 23 50 28Z" fill="#F2BC2B"/>
    <path d="M28 44C27 58 33 72 42 79 35 77 27 66 24 53 22 47 24 42 28 44Z" fill="#DD9E16" opacity=".7"/>
    <path d="M70 37C79 42 82 52 79 63 78 68 75 72 72 75 77 64 77 50 70 37Z" fill="#D89B17" opacity=".62"/>
    <path d="M35 37C41 31 52 29 61 32" fill="none" stroke="#FFE780" stroke-width="5" stroke-linecap="round" opacity=".95"/>
    <path d="M50 30C49 21 51 15 56 11" fill="none" stroke="#3E713A" stroke-width="7" stroke-linecap="round"/>
    <path d="M52 21C58 15 65 13 72 15 67 22 61 26 54 26Z" fill="#4C8647"/>
  `;
}

function broccoliInner() {
  return `
    ${shadow(0.11)}
    <path d="M42 86C43 73 42 62 38 53L47 49C49 60 51 72 52 86Z" fill="#A8CB7D"/>
    <path d="M51 86C53 75 55 63 56 50L64 52C61 64 59 75 58 86Z" fill="#8CB964"/>
    <path d="M45 60C46 68 47 76 48 84" fill="none" stroke="#C6E0A2" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>
    <circle cx="50" cy="32" r="22" fill="#3F7D48"/>
    <circle cx="28" cy="37" r="14" fill="#4B8D52"/>
    <circle cx="72" cy="37" r="14" fill="#3A7140"/>
    <circle cx="38" cy="24" r="13" fill="#569B5C"/>
    <circle cx="63" cy="25" r="13" fill="#4B8E53"/>
    <circle cx="43" cy="44" r="11" fill="#48874E"/>
    <circle cx="57" cy="44" r="11" fill="#3D7945"/>
    <circle cx="50" cy="21" r="10" fill="#5EA762"/>
    <g fill="#77BB75">
      <circle cx="39" cy="27" r="2.4"/>
      <circle cx="55" cy="23" r="2.2"/>
      <circle cx="65" cy="35" r="2.4"/>
      <circle cx="31" cy="40" r="2"/>
      <circle cx="47" cy="38" r="2.2"/>
      <circle cx="59" cy="46" r="1.8"/>
    </g>
    <path d="M28 33C33 24 41 20 49 19" fill="none" stroke="#8FD08B" stroke-width="3.4" stroke-linecap="round" opacity=".82"/>
  `;
}

function mushroomInner() {
  return `
    <ellipse cx="50" cy="87" rx="25" ry="5" fill="#1e3d2f" opacity=".13"/>
    <path d="M38 52C38 65 36 77 39 82 43 88 57 88 61 82 64 77 62 65 62 52Z" fill="#F6E7CF"/>
    <path d="M52 58C53 68 52 78 49 84" fill="none" stroke="#E3CFB0" stroke-width="3" stroke-linecap="round"/>
    <path d="M17 52C17 29 34 17 50 17 66 17 83 29 83 52 83 57 80 60 75 60L25 60C20 60 17 57 17 52Z" fill="#A66A45"/>
    <path d="M22 55C22 35 36 24 48 22 36 30 30 42 30 56Z" fill="#855133" opacity=".65"/>
    <ellipse cx="35" cy="37" rx="5" ry="6" fill="#F8E9D4"/>
    <ellipse cx="56" cy="30" rx="5.5" ry="6.5" fill="#F8E9D4"/>
    <ellipse cx="69" cy="42" rx="4" ry="5" fill="#F8E9D4"/>
    <ellipse cx="48" cy="47" rx="4.5" ry="4" fill="#F8E9D4"/>
    <ellipse cx="25" cy="49" rx="3" ry="4" fill="#F8E9D4"/>
  `;
}

function dressingBottleInner() {
  return `
    <ellipse cx="50" cy="92" rx="26" ry="5" fill="#1e3d2f" opacity=".13"/>
    <rect x="42" y="10" width="16" height="13" rx="3.5" fill="#BE8454"/>
    <path d="M43 14H57" stroke="#E1B382" stroke-width="2" stroke-linecap="round"/>
    <path d="M39 23H61V36C70 41 75 48 75 58V80C75 88 69 92 61 92H39C31 92 25 88 25 80V58C25 48 30 41 39 36Z" fill="#F3F8E9" stroke="#2F5C47" stroke-width="3.6" stroke-linejoin="round"/>
    <path d="M29 61C36 54 42 66 50 61 58 55 65 66 71 61V80C71 85 67 88 61 88H39C33 88 29 85 29 80Z" fill="#E9AA36"/>
    <path d="M33 66C39 61 44 68 51 64" fill="none" stroke="#FFE29C" stroke-width="4" stroke-linecap="round"/>
    <rect x="34" y="47" width="32" height="23" rx="6" fill="#FFF9EA" stroke="#2F5C47" stroke-width="2.5"/>
    <path d="M50 64C42 59 42 52 50 48 58 52 58 59 50 64Z" fill="#5B9553"/>
    <path d="M50 51V63" fill="none" stroke="#D8E9C0" stroke-width="2" stroke-linecap="round"/>
    <path d="M35 44C35 37 43 33 50 32" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity=".9"/>
  `;
}

const VEG_INNERS = [tomatoInner, cucumberInner, carrotInner, cabbageInner, pepperInner, broccoliInner];

function svg(inner, className = "veg-svg", extra = "") {
  return `<svg class="${className}" viewBox="0 0 100 100" aria-hidden="true" focusable="false" ${extra}>${inner}</svg>`;
}

export function vegSvg(veg) {
  return svg(VEG_INNERS[veg]?.() ?? tomatoInner(), "veg-svg");
}

export function mushroomSvg() {
  return svg(mushroomInner(), "veg-svg mushroom-svg");
}

export function bottleSvg() {
  return svg(dressingBottleInner(), "veg-svg bottle-svg");
}

function croutonsAround() {
  const cubes = [];
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI) / 4 + Math.PI / 8;
    const x = 50 + Math.cos(angle) * 38;
    const y = 50 + Math.sin(angle) * 38;
    const rotation = (angle * 180) / Math.PI + 18;
    cubes.push(`
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotation.toFixed(1)})">
        <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#E4A450" stroke="#A9672D" stroke-width="2.6"/>
        <rect x="-4" y="-4" width="5" height="4" rx="1" fill="#F9D48D" opacity=".9"/>
      </g>
    `);
  }
  return cubes.join("");
}

function julienneMarks(axis) {
  let arrow;
  if (axis === "row") {
    arrow = `<path d="M-8 0H8M4 -5L9 0 4 5M-4 -5L-9 0-4 5" />`;
  } else if (axis === "diag-down") {
    // The hex "\\" axis: running from upper-left down to lower-right.
    arrow = `<path d="M-6 -6L6 6M-6 -1L-6 -6 -1 -6M6 1L6 6 1 6" />`;
  } else if (axis === "diag-up") {
    // The hex "/" axis: running from lower-left up to upper-right.
    arrow = `<path d="M-6 6L6 -6M-6 1L-6 6 -1 6M6 -1L6 -6 1 -6" />`;
  } else {
    // Square columns and hex columns both clear straight up and down.
    arrow = `<path d="M0 -8V8M-5 -4L0 -9 5 -4M-5 4L0 9 5 4" />`;
  }
  return `
    <svg class="special-overlay julienne-marks" viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="#FFF8E4" stroke-width="5" stroke-linecap="round" opacity=".94">
        <path d="M8 33 33 8"/>
        <path d="M8 47 45 10"/>
        <path d="M12 58 52 18"/>
      </g>
      <circle cx="80" cy="81" r="15" fill="#234B38" stroke="#FFF8E4" stroke-width="3"/>
      <g transform="translate(80 81)" fill="none" stroke="#FFF8E4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${arrow}</g>
    </svg>
  `;
}

function burstMarks() {
  return `<svg class="special-overlay burst-marks" viewBox="0 0 100 100" aria-hidden="true">${croutonsAround()}</svg>`;
}

function snapPeaMarks() {
  return `
    <svg class="special-overlay fish-marks" viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="#FFF7E1" stroke-width="3" stroke-linecap="round" opacity=".9">
        <path d="M8 29c4-5 9-5 13-1"/>
        <path d="M6 20c3-4 7-5 11-2"/>
      </g>
      <path d="M15 70C26 86 72 89 89 65 73 73 35 76 20 61 16 62 14 65 15 70Z" fill="#4A8D4F" stroke="#2E633B" stroke-width="3" stroke-linejoin="round"/>
      <path d="M24 68C36 78 64 80 82 68" fill="none" stroke="#A6D889" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>
      <circle cx="33" cy="73" r="4.6" fill="#DDF0B0" stroke="#5A9855" stroke-width="1.8"/>
      <circle cx="47" cy="76" r="4.9" fill="#DDF0B0" stroke="#5A9855" stroke-width="1.8"/>
      <circle cx="61" cy="75" r="4.7" fill="#DDF0B0" stroke="#5A9855" stroke-width="1.8"/>
      <circle cx="74" cy="71" r="4.2" fill="#DDF0B0" stroke="#5A9855" stroke-width="1.8"/>
    </svg>
  `;
}

export function pieceArt(piece) {
  if (piece.kind === "mushroom") return mushroomSvg();
  if (piece.special === "bottle") return bottleSvg();
  const marks =
    piece.special === "julienne"
      ? julienneMarks(piece.axis)
      : piece.special === "burst"
        ? burstMarks()
        : piece.special === "fish"
          ? snapPeaMarks()
          : "";
  return `<span class="veg-wrap">${vegSvg(piece.veg)}</span>${marks}`;
}

export function pieceLabel(piece) {
  const names = ["Tomato", "Cucumber", "Carrot", "Red cabbage", "Yellow pepper", "Broccoli"];
  if (piece.kind === "mushroom") return "Mushroom";
  if (piece.special === "bottle") return "Dressing Bottle";
  const special =
    piece.special === "julienne"
      ? `Julienne, clears ${
          piece.axis === "row"
            ? "its row"
            : piece.axis === "col" || piece.axis === "column"
              ? "its column"
              : piece.axis === "diag-down"
                ? "its down-right diagonal"
                : "its up-right diagonal"
        }`
      : piece.special === "burst"
        ? "Crouton Burst"
        : piece.special === "fish"
          ? "Snap Pea, clears a helpful target"
          : "";
  return special ? `${names[piece.veg]}, ${special}` : names[piece.veg];
}

export function dressingOverlayInner() {
  return `
    <div class="dressing-sheen"></div>
    <span class="dressing-count" aria-hidden="true">2</span>
  `;
}

export function wrapOverlayInner() {
  return `
    <svg class="wrap-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <ellipse cx="50" cy="84" rx="30" ry="6" fill="#1e3d2f" opacity=".15"/>
      <path d="M18 46C22 32 36 23 52 24 68 25 80 34 84 47 88 63 72 77 48 78 27 79 14 65 18 46Z" fill="#4B8C4D"/>
      <path d="M22 50C29 39 43 32 56 33 40 39 31 49 28 65 22 62 20 57 22 50Z" fill="#79B267" opacity=".9"/>
      <path d="M55 28C69 32 79 40 82 50 73 46 63 45 50 48 45 51 40 55 37 61 36 45 43 33 55 28Z" fill="#8DC178" opacity=".88"/>
      <path d="M27 66C37 55 58 48 80 51" fill="none" stroke="#F4E5B7" stroke-width="6" stroke-linecap="round"/>
      <path d="M25 42C40 48 62 56 80 66" fill="none" stroke="#F4E5B7" stroke-width="6" stroke-linecap="round"/>
      <path d="M28 63C40 54 60 49 76 51" fill="none" stroke="#D6BE85" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
      <path d="M50 45C48 38 48 31 50 25" fill="none" stroke="#D8E9BB" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>
      <circle cx="50" cy="50" r="5.2" fill="#F6E6B8" stroke="#A68349" stroke-width="2"/>
    </svg>
    <span class="wrap-count" aria-hidden="true">2</span>
  `;
}

export function brandMark() {
  return `
    <svg class="brand-svg" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="19" fill="#214B38"/>
      <path d="M9 23C12 29 21 31 31 24" fill="none" stroke="#FAF1DE" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M19 20C19 13 23 9 30 8 30 15 26 20 19 20Z" fill="#F2BE35"/>
      <path d="M18 21C16 16 17 11 21 8 23 13 22 18 18 21Z" fill="#79B26B"/>
      <circle cx="14" cy="18" r="2.1" fill="#E95B47"/>
    </svg>
  `;
}

export function icon(name, className = "") {
  const paths = {
    leaf: `<path d="M25 27C12 25 7 15 9 6c9-1 19 4 21 16" /><path d="M9 33c0-8 5-14 14-19" />`,
    soundOn: `<path d="M9 23H15L24 31V9L15 17H9Z"/><path d="M29 16c2.2 2.3 2.2 5.7 0 8"/><path d="M33 12c4.6 4.6 4.6 11.4 0 16"/>`,
    soundOff: `<path d="M9 23H15L24 31V9L15 17H9Z"/><path d="m30 18 8 8M38 18l-8 8"/>`,
    arrowLeft: `<path d="M24 8 12 20l12 12"/><path d="M12 20h21"/>`,
    check: `<path d="m10 21 7 7L32 13"/>`,
    lock: `<rect x="10" y="19" width="20" height="16" rx="4"/><path d="M15 19v-4a5 5 0 0 1 10 0v4"/>`,
    close: `<path d="m12 12 16 16M28 12 12 28"/>`,
    restart: `<path d="M12 17a10 10 0 1 1 1 10"/><path d="M8 8v10h10"/>`,
    arrowRight: `<path d="M16 8 28 20 16 32"/><path d="M28 20H7"/>`,
    moves: `<path d="M8 16h24M8 24h24"/><path d="m14 10-6 6 6 6M26 10l6 6-6 6"/>`,
    drop: `<path d="M20 5c5 7 10 12 10 18a10 10 0 0 1-20 0c0-6 5-11 10-18Z"/><path d="M15 24a5 5 0 0 0 5 5"/>`,
    score: `<path d="M7 29c2-9 8-14 17-14"/><path d="M14 33c1-7 6-11 13-11"/><path d="M20 22c0-7 4-12 12-14 0 8-4 13-12 14Z"/>`,
    mushroom: `<path d="M8 21C8 12 14 7 20 7s12 5 12 14c0 2-1 3-3 3H11c-2 0-3-1-3-3Z"/><path d="M15 24c0 4-1 7 1 9 2 2 6 2 8 0 2-2 1-5 1-9"/>`,
    levels: `<rect x="6" y="6" width="11" height="11" rx="3"/><rect x="23" y="6" width="11" height="11" rx="3"/><rect x="6" y="23" width="11" height="11" rx="3"/><rect x="23" y="23" width="11" height="11" rx="3"/>`,
    sparkle: `<path d="M20 6c1.5 7 5 10.5 12 12-7 1.5-10.5 5-12 12-1.5-7-5-10.5-12-12 7-1.5 10.5-5 12-12Z"/>`,
    clock: `<circle cx="20" cy="21" r="13"/><path d="M20 13v8l5 3"/>`,
    cup: `<path d="M8 16h20v7a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8Z"/><path d="M28 18h2a5 5 0 0 1 0 10h-2"/><path d="M12 7c0 2-2 2-2 4M19 6c0 2-2 2-2 4"/>`,
  };
  return `<svg class="icon ${className}" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? ""}</svg>`;
}

function leafBlade(angle, length, width, fill) {
  return `
    <g transform="translate(320 310) rotate(${angle})">
      <path d="M0 16C-${width} -${length * 0.34} -${width * 0.86} -${length * 0.78} 0 -${length}C${width * 0.86} -${length * 0.78} ${width} -${length * 0.34} 0 16Z" fill="${fill}"/>
      <path d="M0 0L0 -${length - 20}" stroke="#D8E8C3" stroke-width="3" stroke-linecap="round" opacity=".3" fill="none"/>
    </g>
  `;
}

function leafyBack() {
  const leaves = [
    [-84, 188, 53, "#82AD70"],
    [-66, 224, 57, "#6C9D65"],
    [-46, 246, 59, "#5D945B"],
    [-25, 240, 56, "#77A66B"],
    [0, 246, 59, "#568D56"],
    [24, 242, 57, "#6E9F65"],
    [46, 248, 59, "#528B54"],
    [66, 224, 56, "#6B9D64"],
    [84, 188, 52, "#86B174"],
  ];
  const front = [
    [-70, 158, 43, "#558E56"],
    [-40, 182, 47, "#4C8251"],
    [-16, 170, 43, "#64975F"],
    [12, 176, 45, "#4C8350"],
    [38, 178, 46, "#62945E"],
    [68, 156, 42, "#558C55"],
  ];
  return [...leaves, ...front].map((args) => leafBlade(...args)).join("");
}

export function saladBowlSvg() {
  return `
  <svg class="bowl-svg" viewBox="0 0 640 540" role="img" aria-label="A fresh bowl of salad with tomatoes, cucumber, carrot, cabbage, pepper, mushrooms, and croutons.">
    <defs>
      <linearGradient id="vs-bowl-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFF9EA"/>
        <stop offset="1" stop-color="#EAD8B8"/>
      </linearGradient>
      <linearGradient id="vs-blob-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#E9F0DD"/>
        <stop offset="1" stop-color="#DDE8D1"/>
      </linearGradient>
    </defs>
    <g class="bowl-backdrop">
      <path d="M76 288C22 164 136 38 310 62 448 10 606 122 580 264 642 398 468 528 302 510 148 538 22 424 76 288Z" fill="url(#vs-blob-grad)"/>
      <circle cx="554" cy="100" r="55" fill="#F3D5A4" opacity=".8"/>
      <circle cx="80" cy="104" r="22" fill="#E7BBA1" opacity=".65"/>
      <circle cx="588" cy="375" r="13" fill="#E7BBA1" opacity=".65"/>
      <circle cx="58" cy="358" r="9" fill="#F3D5A4" opacity=".9"/>
      <g fill="#9FB88E" opacity=".45">
        <circle cx="112" cy="60" r="2.5"/><circle cx="126" cy="60" r="2.5"/><circle cx="140" cy="60" r="2.5"/>
        <circle cx="112" cy="74" r="2.5"/><circle cx="126" cy="74" r="2.5"/><circle cx="140" cy="74" r="2.5"/>
        <circle cx="112" cy="88" r="2.5"/><circle cx="126" cy="88" r="2.5"/><circle cx="140" cy="88" r="2.5"/>
      </g>
    </g>

    <g transform="translate(58 52) scale(1.08)">
      <g class="float-bob float-b">
        <svg viewBox="0 0 100 100" width="90" height="90"><g transform="rotate(16 50 50)">${cucumberInner()}</g></svg>
      </g>
    </g>
    <g transform="translate(510 48) scale(0.88)">
      <g class="float-bob float-a">
        <svg viewBox="0 0 100 100" width="96" height="96"><g transform="rotate(-12 50 50)">${tomatoInner()}</g></svg>
      </g>
    </g>
    <g transform="translate(554 286) scale(0.9)">
      <g class="float-bob float-c">
        <svg viewBox="0 0 100 100" width="72" height="72">${pepperInner()}</svg>
      </g>
    </g>

    <ellipse cx="320" cy="496" rx="212" ry="24" fill="#1e3d2f" opacity=".14"/>
    <ellipse cx="320" cy="308" rx="216" ry="64" fill="#C9B58F"/>
    ${leafyBack()}

    <g transform="translate(198 224) scale(1.62) rotate(-7 50 50)">${tomatoInner()}</g>
    <g transform="translate(382 188) scale(1.42) rotate(7 50 50)">${cucumberInner()}</g>
    <g transform="translate(280 195) scale(1.55) rotate(-5 50 50)">${carrotInner()}</g>
    <g transform="translate(394 252) scale(1.28) rotate(12 50 50)">${pepperInner()}</g>
    <g transform="translate(226 278) scale(1.26) rotate(-8 50 50)">${cabbageInner()}</g>
    <g transform="translate(298 272) scale(1.22) rotate(4 50 50)">${mushroomInner()}</g>
    <g transform="translate(462 271) scale(0.92) rotate(20 50 50)">${tomatoInner()}</g>
    <g transform="translate(150 276) scale(0.9) rotate(-18 50 50)">${cucumberInner()}</g>
    <g transform="translate(346 305) scale(0.82) rotate(-12 50 50)">${mushroomInner()}</g>

    <g stroke="#A9672D" stroke-width="2.6">
      <g transform="translate(360 290) rotate(12)"><rect x="-9" y="-9" width="18" height="18" rx="4" fill="#E4A450"/><rect x="-5" y="-5" width="6" height="5" rx="1.5" fill="#F9D48D" stroke="none"/></g>
      <g transform="translate(452 300) rotate(-8)"><rect x="-8" y="-8" width="16" height="16" rx="4" fill="#E9AE5B"/><rect x="-4" y="-4" width="5" height="4" rx="1.5" fill="#FBE0A6" stroke="none"/></g>
      <g transform="translate(280 314) rotate(24)"><rect x="-8" y="-8" width="16" height="16" rx="4" fill="#D99A45"/><rect x="-4" y="-4" width="5" height="4" rx="1.5" fill="#F7D28A" stroke="none"/></g>
    </g>

    <g fill="none" stroke="#E7AF42" stroke-width="6" stroke-linecap="round" opacity=".9">
      <path d="M244 251C286 229 314 251 348 233"/>
      <path d="M324 288C354 268 378 289 408 270"/>
    </g>

    <path d="M250 484C280 498 358 500 390 484L378 508C344 520 296 520 262 508Z" fill="#D5BD97" stroke="#1e3d2f" stroke-width="5" stroke-linejoin="round"/>
    <path d="M108 300C112 403 198 486 320 486 442 486 528 403 532 300 525 355 434 390 320 390 206 390 115 355 108 300Z" fill="url(#vs-bowl-grad)" stroke="#1e3d2f" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M126 329C160 370 240 390 320 390 400 390 480 370 514 329" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".9"/>
    <g fill="none" stroke="#3D6D53" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".65">
      <path d="M320 452V410"/>
      <path d="M320 437C304 430 296 418 294 406 308 408 319 419 320 435Z"/>
      <path d="M320 425C336 419 345 408 348 396 334 398 322 408 320 423Z"/>
      <path d="M320 448C306 446 294 437 288 427 302 427 316 435 320 448Z"/>
      <path d="M320 448C334 446 347 438 354 427 340 427 325 435 320 448Z"/>
    </g>
    <g fill="#D7B071" opacity=".7">
      <circle cx="160" cy="386" r="4"/><circle cx="181" cy="408" r="3"/><circle cx="480" cy="386" r="4"/><circle cx="459" cy="408" r="3"/>
    </g>
    <g fill="none" stroke="#1e3d2f" stroke-width="4" stroke-linecap="round" opacity=".75">
      <path d="M190 131C174 114 160 103 143 94"/>
      <path d="M172 113C168 94 171 81 180 69"/>
      <path d="M168 110C183 97 198 91 211 89"/>
      <path d="M481 130C493 113 509 102 525 97"/>
      <path d="M498 112C500 94 493 80 484 70"/>
      <path d="M500 111C510 97 523 90 538 88"/>
    </g>
    <g fill="#6B9C61">
      <ellipse cx="151" cy="96" rx="13" ry="5.5" transform="rotate(33 151 96)"/>
      <ellipse cx="179" cy="77" rx="12" ry="5" transform="rotate(-57 179 77)"/>
      <ellipse cx="196" cy="92" rx="12" ry="5" transform="rotate(17 196 92)"/>
      <ellipse cx="516" cy="99" rx="13" ry="5.5" transform="rotate(-19 516 99)"/>
      <ellipse cx="491" cy="77" rx="12" ry="5" transform="rotate(55 491 77)"/>
      <ellipse cx="517" cy="88" rx="12" ry="5" transform="rotate(-29 517 88)"/>
    </g>
  </svg>
  `;
}
