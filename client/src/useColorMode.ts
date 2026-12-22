import { useCallback, useEffect, useState } from "react";
import {
  applyColorMode,
  loadSavedColorMode,
  resolveColorMode,
  saveColorMode,
  systemColorMode,
  type ColorMode,
} from "./colorMode";

export function useColorMode() {
  const [mode, setMode] = useState<ColorMode>(() => resolveColorMode());

  useEffect(() => {
    applyColorMode(mode);
  }, [mode]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (loadSavedColorMode()) return;
      setMode(systemColorMode());
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const toggle = useCallback(() => {
    setMode((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      saveColorMode(next);
      return next;
    });
  }, []);

  return { mode, toggle };
}
