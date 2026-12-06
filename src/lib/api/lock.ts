import { invokeOrThrow, isTauri, loadMock } from "./transport";

export interface LockStatus {
  /** Digits in the PIN; zero when no PIN is set. */
  length: number;
  /** Seconds until another attempt is accepted. */
  retryAfterSecs: number;
}

/** Outcome of presenting a PIN. */
export interface LockAttempt {
  ok: boolean;
  retryAfterSecs: number;
}

export async function lockStatus(): Promise<LockStatus> {
  if (!isTauri()) return (await loadMock()).mock.lockStatus();
  return invokeOrThrow("app_lock_status");
}

export async function verifyPin(pin: string): Promise<LockAttempt> {
  if (!isTauri()) return (await loadMock()).mock.verifyPin(pin);
  return invokeOrThrow("app_lock_verify", { pin });
}

/** Set the PIN, or change it given the one in use. */
export async function setPin(current: string, pin: string): Promise<LockAttempt> {
  if (!isTauri()) return (await loadMock()).mock.setPin(current, pin);
  return invokeOrThrow("app_lock_set_pin", { current, pin });
}

export async function removePin(pin: string): Promise<LockAttempt> {
  if (!isTauri()) return (await loadMock()).mock.removePin(pin);
  return invokeOrThrow("app_lock_disable", { pin });
}
