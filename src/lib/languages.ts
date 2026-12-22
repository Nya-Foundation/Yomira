const CODES: Record<string, string> = {
  Arabic: "AR", Chinese: "ZH", Czech: "CS", Dutch: "NL", English: "EN", Finnish: "FI", French: "FR",
  German: "DE", Greek: "EL", Hungarian: "HU", Indonesian: "ID", Italian: "IT", Japanese: "JA", Korean: "KO",
  Polish: "PL", Portuguese: "PT", Romanian: "RO", Russian: "RU", Spanish: "ES", Swedish: "SV", Tagalog: "TL",
  Thai: "TH", Turkish: "TR", Ukrainian: "UK", Vietnamese: "VI",
};

/** Short enough to sit beside a page count; the name itself when it has no code. */
export function languageCode(language: string): string {
  return CODES[language] ?? language;
}
