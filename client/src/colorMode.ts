export type ColorMode = "light" | "dark";

const STORAGE_KEY = "blade-chess-color-mode";

export function loadSavedColorMode(): ColorMode | null {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "light" || saved === "dark" ? saved : null;
}

export function systemColorMode(): ColorMode {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveColorMode(): ColorMode {
  return loadSavedColorMode() ?? systemColorMode();
}

export function applyColorMode(mode: ColorMode) {
  document.documentElement.dataset.colorMode = mode;
  document.documentElement.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", mode === "dark" ? "#0f1419" : "#0f766e");
}

export function saveColorMode(mode: ColorMode) {
  localStorage.setItem(STORAGE_KEY, mode);
  applyColorMode(mode);
}
