import type { TagSuggestion } from "./types";

export interface SearchToken {
  start: number;
  end: number;
  prefix: string;
  query: string;
}

/** Whitespace splits terms only outside quotes. Replace the term at the caret,
 * including its suffix, without touching earlier or later search terms. */
export function tagTokenAt(text: string, caret: number): SearchToken | null {
  caret = Math.max(0, Math.min(caret, text.length));
  const terms = text.matchAll(/(?:[^\s"\\]|\\.|"(?:[^"\\]|\\.)*(?:"|$))+/g);
  for (const term of terms) {
    const start = term.index;
    const end = start + term[0].length;
    if (caret <= start || caret > end) continue;
    const partial = text.slice(start, caret);
    const prefix = partial.match(/^[-~]+/)?.[0] ?? "";
    const query = partial.slice(prefix.length).replace(/"/g, '').replace(/\$$/, '').replace(/ /g, '_');
    if (!query || /^(?:rating|pages|uploader|uploaduid|gid|title|comment|favnote):/i.test(query)) return null;
    return { start, end, prefix, query };
  }
  return null;
}

export function insertTagSuggestion(text: string, token: SearchToken, suggestion: TagSuggestion) {
  // The tag dictionary spells multi-word names with spaces, which a search
  // term has to quote.
  const name = /\s/.test(suggestion.name) ? `"${suggestion.name.replace(/"/g, '\\"')}"` : suggestion.name;
  const tag = `${token.prefix}${suggestion.namespace}:${name}`;
  const suffix = text.slice(token.end);
  const separator = suggestion.name && !/^\s/.test(suffix) ? " " : "";
  const inserted = tag + separator;
  return { text: text.slice(0, token.start) + inserted + suffix, caret: token.start + inserted.length };
}

/** The search for an uploader's galleries, or null when there is nobody to
 * search for: the site prints "(Disowned)" where an uploader gave the gallery up. */
export function uploaderSearch(uploader: string): string | null {
  const name = uploader.trim();
  if (!name || name === "(Disowned)") return null;
  return `uploader:${name.replace(/\s+/g, "_")}`;
}

/** The search term for a tag as the site spells it. */
export function tagSearch(namespace: string, name: string): string {
  return `${namespace}:${name.replace(/ /g, "_")}`;
}

export function searchPath(terms: string): string {
  return `/?search=${encodeURIComponent(terms)}`;
}
