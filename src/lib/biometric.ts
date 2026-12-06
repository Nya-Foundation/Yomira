import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./api";
import { duringOwnPrompt } from "./app-lock";

// The biometric plugin exists in the phone builds only.
const onPhone = () => isTauri() && /Android|iPhone|iPad/i.test(navigator.userAgent);

/** Whether the device has a fingerprint or face enrolled that the app may ask for. */
export async function biometricAvailable(): Promise<boolean> {
  if (!onPhone()) return false;
  try {
    return (await invoke<{ isAvailable: boolean }>("plugin:biometric|status")).isAvailable;
  } catch {
    return false;
  }
}

/** Show the system prompt; false when it is cancelled, fails or cannot be shown. */
export async function biometricConfirm(reason: string, cancelTitle: string): Promise<boolean> {
  try {
    await duringOwnPrompt(() =>
      invoke("plugin:biometric|authenticate", {
        reason,
        cancelTitle,
        allowDeviceCredential: false,
        confirmationRequired: false,
      }),
    );
    return true;
  } catch {
    return false;
  }
}
