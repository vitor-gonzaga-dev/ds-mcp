const STOP_WORDS = new Set([
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "de",
  "do",
  "da",
  "que",
  "e",
  "em",
  "no",
  "na",
  "para",
  "por",
  "pela",
  "pelo",
  "com",
]);

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

export function normalizeName(value: string): string {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function splitWords(value: string): string[] {
  return stripAccents(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function contentWords(value: string): string[] {
  return splitWords(value).filter((word) => !STOP_WORDS.has(word));
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function similarity(query: string, candidate: string): number {
  const maxLen = Math.max(query.length, candidate.length);
  if (maxLen === 0) return 1;
  return 1 - editDistance(query, candidate) / maxLen;
}

export function spellingAllowed(query: string, candidate: string): boolean {
  if (!query || !candidate) return false;
  const distance = editDistance(query, candidate);
  if (distance > 3) return false;
  const score = similarity(query, candidate);
  if (query[0] === candidate[0]) return score >= 0.5;
  return score >= 0.75;
}
