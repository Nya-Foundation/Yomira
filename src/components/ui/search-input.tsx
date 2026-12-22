import { Search, X } from "lucide-react";
import type { InputHTMLAttributes } from "react";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { Input } from "./input";

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
}

/** A text filter with its icon and a clear button. */
export function SearchInput({ value, onValueChange, label, className, ...input }: SearchInputProps) {
  const t = useT();
  return (
    <div className={cn("relative", className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint-foreground" />
      <Input
        role="searchbox"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        className="px-9 pointer-coarse:pr-12"
        {...input}
      />
      {value && (
        <button
          onClick={() => onValueChange("")}
          aria-label={t("list.clearSearch")}
          className="absolute right-0 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded text-faint-foreground hover:text-foreground pointer-coarse:size-11"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
