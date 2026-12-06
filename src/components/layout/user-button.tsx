import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { User } from "lucide-react";
import { checkSignIn } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { Tooltip } from "../ui/tooltip";

/** Account link: an avatar in the rail, or a labeled row when given `rowClassName`. */
export function UserButton({ rowClassName, onClick }: { rowClassName?: string; onClick?: () => void }) {
  const t = useT();
  const { data: signedIn } = useQuery({
    queryKey: ["signin"],
    queryFn: checkSignIn,
  });
  const label = signedIn ? t("account.signedIn") : t("account.signIn");

  if (rowClassName) {
    return (
      <Link to="/signin" onClick={onClick} className={rowClassName}>
        <User size={20} />
        <span className="max-w-full truncate px-1">{label}</span>
      </Link>
    );
  }
  return (
    <Tooltip content={label} side="right">
      <Link
        to="/signin"
        aria-label={t("account.aria")}
        className="tap-44 flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-2 text-muted-foreground transition-colors duration-150 hover:text-foreground"
      >
        {signedIn ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-caption font-semibold text-accent">
            U
          </span>
        ) : (
          <User size={16} />
        )}
      </Link>
    </Tooltip>
  );
}
