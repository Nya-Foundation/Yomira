import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Loader2, LogOut } from "lucide-react";
import { checkSignIn, getBalance, normalizeError, signInWithCookies, signInWithWebview } from "../lib/api";
import { dropLists } from "../lib/infinite-grid";
import { useSignOut } from "../lib/use-sign-out";
import { toast } from "../stores/toast";
import { useT } from "../lib/i18n";
import { Button, GhostLink } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Separator } from "../components/ui/separator";

export function SignInPage() {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [webviewLoading, setWebviewLoading] = useState(false);
  const [cookieLoading, setCookieLoading] = useState(false);
  const [cookies, setCookies] = useState("");
  const [cookieError, setCookieError] = useState<string | null>(null);
  const { data: signedIn } = useQuery({ queryKey: ["signin"], queryFn: checkSignIn });
  const [switching, setSwitching] = useState(false);
  const signOut = useSignOut();

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: ["signin"] });
    dropLists(queryClient);
    toast.success(t("signin.signedIn"), t("signin.welcome"));
    void navigate("/");
  };

  const onWebview = async () => {
    setWebviewLoading(true);
    try {
      await signInWithWebview();
      done();
    } catch (e) {
      const err = normalizeError(e);
      // User closed the sign-in window, not an error worth surfacing.
      if (err.kind !== "cancelled") {
        toast.error(t("signin.failed"), err.message);
      }
    } finally {
      setWebviewLoading(false);
    }
  };

  const onCookies = async () => {
    setCookieLoading(true);
    setCookieError(null);
    // Common paste typo: "ipb_pass_hash-<value>" with a hyphen instead of "=".
    if (/(?:^|;\s*)ipb_pass_hash-/.test(cookies.trim())) {
      setCookieLoading(false);
      setCookieError(t("signin.cookieError"));
      return;
    }
    try {
      await signInWithCookies(cookies);
      done();
    } catch (e) {
      const err = normalizeError(e);
      setCookieError(err.kind === "notSignedIn" ? t("signin.rejected") : err.message);
    } finally {
      setCookieLoading(false);
    }
  };

  if (signedIn && !switching) {
    return (
      <div className="flex h-full overflow-y-auto p-4 sm:p-6">
        <div className="m-auto w-full max-w-sm shrink-0 rounded-lg border border-border bg-surface p-6">
          <h2 className="text-title font-semibold tracking-tight">{t("signin.signedInTitle")}</h2>
          <p className="mt-1 text-small leading-5 text-muted-foreground">{t("signin.signedInDesc")}</p>
          <AccountBalance />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <GhostLink to="/">{t("favorites.browse")}</GhostLink>
            <Button variant="outline" size="sm" onClick={() => signOut.mutate()} disabled={signOut.isPending} className="gap-1.5">
              <LogOut size={16} /> {t("common.signOut")}
            </Button>
          </div>
          <button
            onClick={() => setSwitching(true)}
            className="tap-44 mt-4 text-caption text-faint-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            {t("signin.switch")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-y-auto p-4 sm:p-6">
      <div className="m-auto w-full max-w-sm shrink-0 rounded-lg border border-border bg-surface p-6">
        <h2 className="text-title font-semibold tracking-tight">{t("signin.title")}</h2>
        <p className="mt-1 text-small leading-5 text-muted-foreground">
          {t("signin.subtitle")}
        </p>

        <Button className="mt-5 w-full gap-2" onClick={() => void onWebview()} disabled={webviewLoading || cookieLoading}>
          {webviewLoading ? <Loader2 size={16} className="animate-spin" /> : <Globe size={16} />}
          {webviewLoading ? t("signin.webviewWaiting") : t("signin.webview")}
        </Button>

        <div className="my-5 flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-caption text-faint-foreground">{t("signin.orCookies")}</span>
          <Separator className="flex-1" />
        </div>

        <Textarea
          value={cookies}
          onChange={(e) => setCookies(e.target.value)}
          placeholder="ipb_member_id=1234567; ipb_pass_hash=abcdef0123...; igneous=..."
          aria-label={t("signin.cookiesAria")}
          className="font-mono text-small"
          rows={4}
        />
        <Button
          variant="subtle"
          className="mt-3 w-full"
          onClick={() => void onCookies()}
          disabled={cookieLoading || webviewLoading || !cookies.trim()}
        >
          {cookieLoading && <Loader2 size={16} className="animate-spin" />}
          {t("signin.submit")}
        </Button>
        {cookieError && (
          <p role="alert" className="mt-2 rounded-md border border-danger/25 bg-danger/5 px-3 py-2 text-caption leading-5 text-danger">
            {cookieError}
          </p>
        )}

        <p className="mt-4 text-caption leading-5 text-faint-foreground">
          {t("signin.helpA")}
          <code className="font-mono">ipb_member_id</code>
          {t("signin.helpAnd")}
          <code className="font-mono">ipb_pass_hash</code>
          {t("signin.helpEnd")}
        </p>
      </div>
    </div>
  );
}

/** GP comes from the GP exchange, which states it in thousands. */
function AccountBalance() {
  const t = useT();
  const { data } = useQuery({ queryKey: ["balance"], queryFn: getBalance, staleTime: 300_000 });
  if (!data) return null;
  const stats = [
    { label: t("signin.gp"), value: data.kgp > 0 ? t("signin.kgp", { n: data.kgp.toLocaleString() }) : "< 1 k" },
    { label: t("signin.credits"), value: data.credits.toLocaleString() },
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt className="text-caption text-faint-foreground">{stat.label}</dt>
          <dd className="text-emphasis font-semibold tabular-nums">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}
