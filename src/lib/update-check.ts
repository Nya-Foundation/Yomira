import { updateStatus } from "./api";
import type { UpdateStatus } from "./types";

export const UPDATE_QUERY_KEY = ["update-status"] as const;

const KEY = "exviewer.update-check";
const NOTIFIED_KEY = "exviewer.update-notified";
const DAY_MS = 24 * 60 * 60 * 1000;

interface Remembered {
  at: number;
  latest: UpdateStatus["latest"];
}

function remembered(): Remembered {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Remembered | null;
    if (stored && typeof stored.at === "number") return stored;
  } catch {
    /* unreadable: treat as never checked */
  }
  return { at: 0, latest: null };
}

/** Record the answer of a lookup, so the next day's start does not repeat it. */
export function rememberUpdateStatus(status: UpdateStatus) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), latest: status.latest } satisfies Remembered));
  } catch {
    /* storage unavailable: the lookup simply repeats next start */
  }
}

/**
 * The status to show without being asked. GitHub is contacted at most once a
 * day and only when `enabled`; otherwise the last answer is reused. A lookup
 * that fails is not an error here: the build's own version is still reported.
 */
export async function automaticUpdateStatus(enabled: boolean): Promise<UpdateStatus> {
  const last = remembered();
  if (enabled && Date.now() - last.at > DAY_MS) {
    try {
      const status = await updateStatus(true);
      rememberUpdateStatus(status);
      return status;
    } catch {
      /* offline or GitHub unreachable */
    }
  }
  const status = await updateStatus(false);
  const known = last.latest && last.latest.version !== status.current ? last.latest : null;
  return { ...status, latest: known };
}

/** True the first time a version is seen, so its notice is shown once. */
export function firstNoticeOf(version: string): boolean {
  try {
    if (localStorage.getItem(NOTIFIED_KEY) === version) return false;
    localStorage.setItem(NOTIFIED_KEY, version);
  } catch {
    /* storage unavailable: the notice repeats next start */
  }
  return true;
}
