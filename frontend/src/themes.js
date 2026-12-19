export const THEMES = [
  {
    id: "indie",
    name: "Indie Dev",
    tagline: "Game jam & itch.io studio",
    mode: "dark",
    grid: "dots",
    swatches: ["#1a191f", "#fa5c5c", "#50fa7b", "#ffb86c"],
  },
  {
    id: "blueprint",
    name: "Blueprint",
    tagline: "Dark nodes on drafting blue",
    mode: "dark",
    grid: "lines",
    swatches: ["#0b3370", "#ffffff", "#070e1a", "#7dd3fc"],
  },
  {
    id: "cyber",
    name: "Cyberpunk",
    tagline: "Shiny neon synth terminal",
    mode: "dark",
    grid: "cross",
    swatches: ["#060712", "#00f0ff", "#ff2a9d", "#b8ff2c"],
  },
  {
    id: "mocha",
    name: "Mocha Velvet",
    tagline: "Cozy midnight lavender",
    mode: "dark",
    grid: "dots",
    swatches: ["#1e1e2e", "#cba6f7", "#a6e3a1", "#89b4fa"],
  },
];

export function getSavedTheme() {
  const saved = localStorage.getItem("sceneplot_theme");
  return THEMES.some((t) => t.id === saved) ? saved : "indie";
}

export function applyTheme(themeId) {
  document.documentElement.setAttribute("data-theme", themeId);
  localStorage.setItem("sceneplot_theme", themeId);
}