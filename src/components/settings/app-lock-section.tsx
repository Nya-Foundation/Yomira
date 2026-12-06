import { useEffect, useState } from "react";
import { removePin, setPin } from "../../lib/api";
import { MAX_PIN, MIN_PIN, useAppLock } from "../../lib/app-lock";
import { biometricAvailable, biometricConfirm } from "../../lib/biometric";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/settings";
import { toast } from "../../stores/toast";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Input } from "../ui/input";
import { Select } from "../ui/select";
import { Switch } from "../ui/switch";
import { Row } from "./settings-row";

type Change = "set" | "change" | "remove";

const isPin = (value: string) => new RegExp(`^\\d{${MIN_PIN},${MAX_PIN}}$`).test(value);

function PinField({ label, value, onChange, autoFocus }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-small text-muted-foreground">{label}</span>
      <Input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={MAX_PIN}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        className="w-full font-mono tracking-widest"
      />
    </label>
  );
}

function PinDialog({ change, onClose }: { change: Change; onClose: () => void }) {
  const t = useT();
  const setLength = useAppLock((s) => s.setLength);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const needsCurrent = change !== "set";
  const needsNew = change !== "remove";
  const ready = (!needsCurrent || isPin(current)) && (!needsNew || (isPin(next) && again.length > 0));

  const submit = async () => {
    if (needsNew && next !== again) return setError(t("lock.mismatch"));
    setBusy(true);
    try {
      const attempt = needsNew ? await setPin(current, next) : await removePin(current);
      if (!attempt.ok) {
        setCurrent("");
        return setError(attempt.retryAfterSecs > 0 ? t("lock.wait", { n: attempt.retryAfterSecs }) : t("lock.wrong"));
      }
      setLength(needsNew ? next.length : 0);
      toast.success(t(needsNew ? "lock.saved" : "lock.removed"));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose} title={t(`lock.dialog.${change}`)} className="max-w-sm">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void submit();
        }}
      >
        {needsCurrent && <PinField label={t("lock.current")} value={current} onChange={setCurrent} autoFocus />}
        {needsNew && (
          <>
            <PinField label={t("lock.new", { min: MIN_PIN, max: MAX_PIN })} value={next} onChange={setNext} autoFocus={!needsCurrent} />
            <PinField label={t("lock.again")} value={again} onChange={setAgain} />
          </>
        )}
        {error && <p role="alert" className="text-small text-danger">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={!ready || busy}>
            {t(needsNew ? "lock.save" : "lock.turnOff")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** PIN lock for the app, with fingerprint or face unlock where the device has it. */
export function AppLockSection() {
  const t = useT();
  const enabled = useAppLock((s) => s.length > 0);
  const lockAfter = useSettings((s) => s.settings.lockAfter);
  const lockBiometric = useSettings((s) => s.settings.lockBiometric);
  const update = useSettings((s) => s.update);
  const [change, setChange] = useState<Change | null>(null);
  const [biometric, setBiometric] = useState(false);

  useEffect(() => {
    void biometricAvailable().then(setBiometric);
  }, []);

  return (
    <section aria-label={t("lock.section")}>
      <Row label={t("lock.section")} hint={t("lock.hint")}>
        {enabled ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setChange("change")}>{t("lock.change")}</Button>
            <Button variant="outline" onClick={() => setChange("remove")}>{t("lock.turnOff")}</Button>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setChange("set")}>{t("lock.set")}</Button>
        )}
      </Row>
      {enabled && (
        <Row label={t("lock.after")} hint={t("lock.afterHint")}>
          <Select
            aria-label={t("lock.after")}
            value={lockAfter}
            onChange={(e) => update({ lockAfter: Number(e.target.value) })}
            className="w-40"
          >
            <option value={0}>{t("lock.afterNow")}</option>
            <option value={60}>{t("lock.afterMinutes", { n: 1 })}</option>
            <option value={300}>{t("lock.afterMinutes", { n: 5 })}</option>
          </Select>
        </Row>
      )}
      {enabled && biometric && (
        <Row inline label={t("lock.biometric")} hint={t("lock.biometricHint")}>
          <Switch
            checked={lockBiometric}
            aria-label={t("lock.biometric")}
            onCheckedChange={async (on) => {
              // Turning it on is confirmed with the sensor it is about to rely on.
              if (!on || (await biometricConfirm(t("lock.biometricReason"), t("common.cancel")))) {
                update({ lockBiometric: on });
              }
            }}
          />
        </Row>
      )}
      {change && <PinDialog change={change} onClose={() => setChange(null)} />}
    </section>
  );
}
