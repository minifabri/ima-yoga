import { useSyncExternalStore } from "react";

// Scorciatoie della Home del gestionale. La scelta resta sul dispositivo: il
// telefono e l'iPad possono averne di diverse.
const STORAGE_KEY = "ima-yoga-scorciatoie";
const CHANGE_EVENT = "ima-yoga-scorciatoie-change";

export const DEFAULT_SHORTCUTS = ["new-class", "sequences", "pose-catalog", "events", "notices", "earnings"];
const DEFAULT_RAW = JSON.stringify(DEFAULT_SHORTCUTS);

let memory: string | null = null;

function read(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memory ?? DEFAULT_RAW;
  } catch {
    return memory ?? DEFAULT_RAW;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function saveShortcuts(keys: string[]) {
  memory = JSON.stringify(keys);
  try {
    localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    // Senza spazio locale la scelta vale fino alla chiusura della pagina.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useShortcuts(): string[] {
  const raw = useSyncExternalStore(subscribe, read, () => DEFAULT_RAW);
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) return value.filter((k): k is string => typeof k === "string");
  } catch {
    // valore rovinato: si torna alle predefinite
  }
  return DEFAULT_SHORTCUTS;
}
