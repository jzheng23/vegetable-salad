import { icon, mushroomSvg, pieceArt, vegSvg, wrapOverlayInner } from "./art.js";

const HELP_ICON = `<svg class="icon" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="20" cy="20" r="14.5"/><path d="M15.4 15.7a5.1 5.1 0 1 1 7.6 4.4c-1.6.9-2.6 2-2.6 3.7"/><path d="M20.4 28.4v.2"/></svg>`;

const GLYPHS = {
  julienne: () => pieceArt({ kind: "veg", veg: 2, special: "julienne", axis: "col" }),
  burst: () => pieceArt({ kind: "veg", veg: 4, special: "burst" }),
  bottle: () => pieceArt({ kind: "bottle", special: "bottle" }),
  fish: () => pieceArt({ kind: "veg", veg: 1, special: "fish" }),
  dressing: () => `${vegSvg(0)}<span class="dressing-sheen"></span>`,
  wrap: () => wrapOverlayInner(),
  mushroom: () => mushroomSvg(),
};

const SECTIONS = [
  {
    id: "specials",
    title: "Specials",
    pieces: [
      { glyph: "julienne", tone: "is-gold", name: "Julienne", text: "Four in a line. Clears the whole line." },
      { glyph: "burst", tone: "is-gold", name: "Crouton Burst", text: "Cross two runs of three. Clears the area around it." },
      { glyph: "bottle", name: "Dressing Bottle", text: "Five in a line. Swap it with a vegetable to clear that color." },
      { glyph: "fish", tone: "is-green", name: "Snap Pea", tag: "Square only", text: "Four in a 2×2. Swap it beside a vegetable to eat a helpful target." },
    ],
  },
  {
    id: "obstacles",
    title: "Obstacles",
    pieces: [
      { glyph: "dressing", name: "Dressing", text: "Match or blast the vegetable on top to peel one layer." },
      { glyph: "wrap", name: "Lettuce Wrap", text: "Match or blast beside it to peel one layer." },
      { glyph: "mushroom", name: "Mushroom", text: "Can’t be swapped. Clear below it to drop and collect it." },
    ],
  },
];

const COMBOS = [
  { pair: "Julienne + Julienne", glyphs: ["julienne", "julienne"], text: "Clears the full row and column through both." },
  { pair: "Burst + Burst", glyphs: ["burst", "burst"], text: "Clears a 5×5 area around the second Burst." },
  { pair: "Julienne + Burst", glyphs: ["julienne", "burst"], text: "Clears a 3-wide cross through the Burst." },
  { pair: "Bottle + Bottle", glyphs: ["bottle", "bottle"], text: "Clears every piece on the board." },
  { pair: "Bottle + Julienne", glyphs: ["bottle", "julienne"], text: "Turns every piece of that color into Julienne, then clears them." },
  { pair: "Bottle + Burst", glyphs: ["bottle", "burst"], text: "Turns every piece of that color into Crouton Burst, then clears them." },
];

function pieceMarkup(piece) {
  return `<li class="help-piece">
    <span class="help-glyph ${piece.tone ?? ""}" data-glyph="${piece.glyph}" aria-hidden="true">${GLYPHS[piece.glyph]?.() ?? ""}</span>
    <div class="help-piece-copy">
      <h4>${piece.name}${piece.tag ? ` <span class="help-tag">${piece.tag}</span>` : ""}</h4>
      <p>${piece.text}</p>
    </div>
  </li>`;
}

function sectionMarkup(section) {
  return `<section class="help-section" aria-labelledby="help-${section.id}">
    <h3 id="help-${section.id}">${section.title}</h3>
    <ul class="help-piece-grid">${section.pieces.map(pieceMarkup).join("")}</ul>
  </section>`;
}

export function helpButtonMarkup() {
  return `<button class="help-btn" type="button" data-action="open-help" aria-label="How to play" aria-haspopup="dialog" title="How to play">${HELP_ICON}<span>Help</span></button>`;
}

function helpOverlayMarkup() {
  const combos = COMBOS.map(
    (combo) => `<li class="help-combo">
      <span class="help-combo-icons" aria-hidden="true">${combo.glyphs
        .map((glyph) => `<span class="help-glyph help-glyph-small" data-glyph="${glyph}">${GLYPHS[glyph]?.() ?? ""}</span>`)
        .join('<span class="help-combo-plus">+</span>')}</span>
      <span class="help-combo-copy"><strong>${combo.pair}</strong><span>${combo.text}</span></span>
    </li>`,
  ).join("");
  return `<div class="help-card">
    <header class="help-head">
      <h2 id="help-title">Help</h2>
      <button class="icon-btn help-close" type="button" data-action="close-help" aria-label="Close Help" title="Close Help">${icon("close")}</button>
    </header>
    ${SECTIONS.map(sectionMarkup).join("")}
    <section class="help-section help-combos-section" aria-labelledby="help-combinations">
      <h3 id="help-combinations">Combinations</h3>
      <ul class="help-combos">${combos}</ul>
    </section>
    <footer class="help-foot">
      <button class="btn btn-primary" type="button" data-action="close-help">Close</button>
    </footer>
  </div>`;
}

let activeHelp = null;

export function openHelpOverlay(root) {
  if (!root || activeHelp?.overlay.isConnected) return false;
  if (root.querySelector(".result-overlay, .reminder-overlay, .settings-overlay")) return false;
  const shell = root.querySelector(".play-shell, .home-shell");
  if (!shell) return false;
  const trigger = document.querySelector(".help-btn");
  const overlay = document.createElement("div");
  overlay.className = "help-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "help-title");
  overlay.innerHTML = helpOverlayMarkup();

  const close = () => closeHelpOverlay(root);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || event.target.closest('[data-action="close-help"]')) {
      event.stopPropagation();
      close();
    }
  });
  shell.append(overlay);
  for (const child of shell.children) {
    if (child !== overlay) child.inert = true;
  }
  activeHelp = { root, shell, overlay, trigger };
  requestAnimationFrame(() => {
    if (!overlay.isConnected) return;
    overlay.classList.add("is-visible");
    overlay.querySelector(".help-close")?.focus({ preventScroll: true });
  });
  return true;
}

export function closeHelpOverlay(root = null) {
  const current = activeHelp;
  if (!current || (root && current.root !== root)) return false;
  activeHelp = null;
  const { shell, overlay, trigger } = current;
  overlay.remove();
  if (shell?.isConnected) {
    for (const child of shell.children) child.inert = false;
  }
  const target = trigger?.isConnected ? trigger : document.querySelector(".help-btn");
  target?.focus({ preventScroll: true });
  return true;
}

document.addEventListener(
  "keydown",
  (event) => {
    const current = activeHelp;
    if (!current || !current.overlay.isConnected) return;
    const { root, overlay } = current;
    // A break reminder or another dialog can appear above Help; let that dialog own input.
    if (root.querySelector(".result-overlay, .reminder-overlay, .settings-overlay")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeHelpOverlay(root);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...overlay.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter(
      (element) => element.getClientRects().length > 0,
    );
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !overlay.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !overlay.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  },
  true,
);
