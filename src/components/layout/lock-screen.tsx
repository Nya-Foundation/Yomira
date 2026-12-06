import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Delete, Fingerprint } from "lucide-react";
import { lockStatus, verifyPin } from "../../lib/api";
import { MAX_PIN, useAppLock } from "../../lib/app-lock";
import { biometricAvailable, biometricConfirm } from "../../lib/biometric";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/settings";
import { cn } from "../../lib/utils";

// Keys are never `disabled`: a disabled button drops focus, and with it the
// keyboard. A press that cannot be taken is ignored instead.
const KEY = "tap-44 flex size-16 items-center justify-center rounded-full text-title transition-colors duration-150 aria-disabled:opacity-40";

/** Covers the app until the PIN, or a fingerprint or face, is given. */
export function LockScreen() {
  const locked = useAppLock((s) => s.locked);
  return locked ? createPortal(<LockDialog />, document.body) : null;
}

/**
 * A modal dialog, because that is what sits above every other dialog and
 * makes the rest of the page inert. It cannot be dismissed.
 */
function LockDialog() {
  const t = useT();
  const length = useAppLock((s) => s.length);
  const unlock = useAppLock((s) => s.unlock);
  const wantsBiometric = useSettings((s) => s.settings.lockBiometric);
  const ref = useRef<HTMLDialogElement>(null);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [biometric, setBiometric] = useState(false);

  // Before paint, so the app is never seen behind a dialog still to open.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // On the dialog, not its first key: digits are typed, not tabbed to.
    dialog?.focus();
    return () => dialog?.close();
  }, []);

  const waitFor = (secs: number) => {
    setNow(Date.now());
    setRetryAt(secs > 0 ? Date.now() + secs * 1000 : 0);
  };

  useEffect(() => {
    void lockStatus().then((status) => waitFor(status.retryAfterSecs), () => {});
  }, []);

  const waiting = Math.max(0, Math.ceil((retryAt - now) / 1000));
  useEffect(() => {
    if (retryAt <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);

  const submit = useCallback(async (entered: string) => {
    setBusy(true);
    try {
      const attempt = await verifyPin(entered);
      if (attempt.ok) return unlock();
      setWrong(true);
      setPin("");
      waitFor(attempt.retryAfterSecs);
    } catch {
      setPin("");
    } finally {
      setBusy(false);
    }
  }, [unlock]);

  const blocked = busy || waiting > 0;
  const press = (digit: string) => {
    if (blocked || pin.length >= MAX_PIN) return;
    const next = pin + digit;
    setWrong(false);
    setPin(next);
    if (next.length === length) void submit(next);
  };
  const erase = () => {
    if (!blocked) setPin(pin.slice(0, -1));
  };

  // Typed digits count wherever focus is, and no key reaches the page
  // underneath. Tab, Enter and Space keep their default action on the keys.
  const keys = useRef({ press, erase });
  keys.current = { press, erase };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (/^\d$/.test(event.key)) keys.current.press(event.key);
      else if (event.key === "Backspace") keys.current.erase();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const askBiometric = useCallback(async () => {
    if (await biometricConfirm(t("lock.biometricReason"), t("lock.usePin"))) unlock();
  }, [t, unlock]);

  // Offered once per lock, when the app is in view: the prompt itself takes
  // the foreground, and asking again on the way back would never end.
  const asked = useRef(false);
  useEffect(() => {
    if (!wantsBiometric) return;
    let alive = true;
    const offer = () => {
      if (!alive || asked.current || document.hidden) return;
      asked.current = true;
      void askBiometric();
    };
    void biometricAvailable().then((available) => {
      if (!alive || !available) return;
      setBiometric(true);
      offer();
    });
    document.addEventListener("visibilitychange", offer);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", offer);
    };
  }, [wantsBiometric, askBiometric]);

  const message = waiting > 0
    ? t("lock.wait", { n: waiting })
    : wrong ? t("lock.wrong") : t("lock.enter");

  return (
    <dialog
      ref={ref}
      aria-label={t("lock.title")}
      tabIndex={-1}
      className="app-modal m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-background p-0 outline-none"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="flex h-full flex-col items-center justify-center gap-6 px-6 py-[max(1.5rem,env(safe-area-inset-top))]">
        <img src="/yomira.svg" alt="" className="size-12" />
        <div className="text-center">
          <h1 className="text-title font-semibold tracking-tight">{t("lock.title")}</h1>
          <p role="status" className={cn("mt-1 text-base", wrong || waiting > 0 ? "text-danger" : "text-muted-foreground")}>
            {message}
          </p>
        </div>
        <div role="img" aria-label={t("lock.entered", { n: pin.length, total: length })} className="flex h-4 items-center gap-3">
          {Array.from({ length: Math.max(length, pin.length) }, (_, i) => (
            <span
              key={i}
              className={cn("size-3 rounded-full border", i < pin.length ? "border-accent bg-accent" : "border-border-strong")}
            />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-x-5 gap-y-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button key={digit} aria-disabled={blocked} onClick={() => press(digit)} className={cn(KEY, "bg-surface-2 hover:bg-overlay")}>
              {digit}
            </button>
          ))}
          {biometric ? (
            <button onClick={() => void askBiometric()} aria-label={t("lock.biometric")} className={cn(KEY, "text-accent hover:bg-surface-2")}>
              <Fingerprint size={28} />
            </button>
          ) : <span />}
          <button aria-disabled={blocked} onClick={() => press("0")} className={cn(KEY, "bg-surface-2 hover:bg-overlay")}>0</button>
          <button aria-disabled={blocked || pin.length === 0} onClick={erase} aria-label={t("lock.erase")} className={cn(KEY, "text-muted-foreground hover:bg-surface-2")}>
            <Delete size={24} />
          </button>
        </div>
      </div>
    </dialog>
  );
}
