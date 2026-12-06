import { useEffect } from "react";
import { create } from "zustand";
import { lockStatus } from "./api";
import { useSettings } from "./settings";

export const MIN_PIN = 4;
export const MAX_PIN = 8;

/**
 * The PIN's length, mirrored where the first paint can read it: the backend
 * answers over IPC, after the app has already drawn something.
 */
const REMEMBERED = "yomira.lock";

function remembered(): number {
  try {
    const length = Number(localStorage.getItem(REMEMBERED));
    return length >= MIN_PIN && length <= MAX_PIN ? length : 0;
  } catch {
    return 0;
  }
}

function remember(length: number) {
  try {
    if (length > 0) localStorage.setItem(REMEMBERED, String(length));
    else localStorage.removeItem(REMEMBERED);
  } catch {
    /* Without it the lock engages when the backend answers. */
  }
}

interface AppLock {
  /** Digits in the PIN; zero when the lock is off. */
  length: number;
  locked: boolean;
  /** A PIN was set, changed or removed in Settings. */
  setLength: (length: number) => void;
  /** The backend's answer at startup: a PIN the first paint did not know of locks now. */
  adopt: (length: number) => void;
  unlock: () => void;
}

export const useAppLock = create<AppLock>((set, get) => ({
  length: remembered(),
  locked: remembered() > 0,
  setLength: (length) => {
    remember(length);
    set(length > 0 ? { length } : { length, locked: false });
  },
  adopt: (length) => {
    remember(length);
    set({ length, locked: length > 0 && (get().locked || get().length === 0) });
  },
  unlock: () => set({ locked: false }),
}));

/** Ask the backend whether a PIN is set. An Android cold start can drop the first reply, so ask until one lands. */
export function syncAppLock() {
  let attempts = 0;
  let answered = false;
  const ask = () => {
    if (answered || attempts++ > 20) return;
    void lockStatus().then(
      (status) => {
        if (answered) return;
        answered = true;
        useAppLock.getState().adopt(status.length);
      },
      () => {},
    );
    setTimeout(ask, 250);
  };
  ask();
}

let graceUntil = 0;
let ownPrompt = false;

/** Run a system prompt the app itself opened: it takes the foreground, which is not leaving. */
export async function duringOwnPrompt<T>(run: () => Promise<T>): Promise<T> {
  ownPrompt = true;
  try {
    return await run();
  } finally {
    ownPrompt = false;
  }
}

/**
 * Lock when the app goes to the background. The lock engages at once, so
 * nothing shows on the way back, and is lifted again if the return is within
 * the time allowed in Settings.
 */
export function useLockOnLeave() {
  const lockAfter = useSettings((s) => s.settings.lockAfter);
  useEffect(() => {
    const onChange = () => {
      const { length, locked } = useAppLock.getState();
      if (document.hidden) {
        if (length === 0 || locked || ownPrompt) return;
        graceUntil = Date.now() + lockAfter * 1000;
        useAppLock.setState({ locked: true });
      } else {
        if (Date.now() < graceUntil) useAppLock.setState({ locked: false });
        graceUntil = 0;
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [lockAfter]);
}
