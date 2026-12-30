import { brandMark, icon, mushroomSvg, pieceArt, vegSvg, wrapOverlayInner } from "./ui/art.js";
import { APP_VERSION_LABEL } from "./version.js";

const glyphs = {
  julienne: () => pieceArt({ kind: "veg", veg: 2, special: "julienne", axis: "col" }),
  burst: () => pieceArt({ kind: "veg", veg: 4, special: "burst" }),
  bottle: () => pieceArt({ kind: "bottle", special: "bottle" }),
  fish: () => pieceArt({ kind: "veg", veg: 1, special: "fish" }),
  dressing: () => `${vegSvg(0)}<span class="dressing-sheen"></span>`,
  wrap: () => wrapOverlayInner(),
  mushroom: () => mushroomSvg(),
};

for (const element of document.querySelectorAll("[data-glyph]")) {
  const render = glyphs[element.dataset.glyph];
  if (render) element.innerHTML = render();
}

const brandHost = document.querySelector("[data-brand-mark]");
if (brandHost) brandHost.outerHTML = brandMark();

const version = document.querySelector("[data-version]");
if (version) version.textContent = APP_VERSION_LABEL;

// The Levels link returns to the chapter the player came from.
const from = new URLSearchParams(window.location.search).get("from");
const levelsLink = document.querySelector("#help-levels");
if (levelsLink) {
  if (from === "hex") levelsLink.href = "./hex.html";
  levelsLink.insertAdjacentHTML("afterbegin", icon("arrowLeft"));
}
