import type { ComponentRecord, PartRecord } from "./types.js";
import {
  contentWords,
  editDistance,
  normalizeName,
  similarity,
  spellingAllowed,
  splitWords,
} from "./normalize.js";

export type ResolvedBy = "nome" | "sinonimo" | "parte";

export interface ExactHit {
  component: ComponentRecord;
  part?: PartRecord;
  resolvedBy: ResolvedBy;
  matched: string;
}

export interface SuggestionItem {
  id: string;
  name: string;
  motivo: string;
  confianca: number;
  part?: string;
}

interface Candidate {
  component: ComponentRecord;
  part?: PartRecord;
  kind: ResolvedBy;
  label: string;
  normalized: string;
}

function synonymsOf(synonyms: Partial<{ pt: string[]; en: string[] }> | undefined): string[] {
  return [
    ...(Array.isArray(synonyms?.pt) ? synonyms.pt : []),
    ...(Array.isArray(synonyms?.en) ? synonyms.en : []),
  ];
}

function candidatesOf(components: ComponentRecord[]): Candidate[] {
  const list: Candidate[] = [];
  for (const component of components) {
    list.push({
      component,
      kind: "nome",
      label: component.id,
      normalized: normalizeName(component.id),
    });
    list.push({
      component,
      kind: "nome",
      label: component.name,
      normalized: normalizeName(component.name),
    });
    for (const synonym of synonymsOf(component.synonyms)) {
      list.push({
        component,
        kind: "sinonimo",
        label: synonym,
        normalized: normalizeName(synonym),
      });
    }
    for (const part of component.parts ?? []) {
      list.push({
        component,
        part,
        kind: "parte",
        label: part.id,
        normalized: normalizeName(part.id),
      });
      list.push({
        component,
        part,
        kind: "parte",
        label: part.name,
        normalized: normalizeName(part.name),
      });
      for (const synonym of synonymsOf(part.synonyms)) {
        list.push({
          component,
          part,
          kind: "parte",
          label: synonym,
          normalized: normalizeName(synonym),
        });
      }
    }
  }
  return list.filter((item) => item.normalized.length > 0);
}

function uniqueHits(hits: ExactHit[]): ExactHit[] {
  const seen = new Set<string>();
  const unique: ExactHit[] = [];
  for (const hit of hits) {
    const key = `${hit.component.id}::${hit.part?.id ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(hit);
  }
  return unique;
}

export function findExact(components: ComponentRecord[], query: string): ExactHit[] {
  const normalized = normalizeName(query);
  if (!normalized) return [];
  const hits: ExactHit[] = [];
  for (const candidate of candidatesOf(components)) {
    if (candidate.normalized !== normalized) continue;
    hits.push({
      component: candidate.component,
      part: candidate.part,
      resolvedBy: candidate.kind,
      matched: candidate.label,
    });
  }

  const ranked = uniqueHits(hits);
  ranked.sort((a, b) => {
    const rank = (hit: ExactHit) =>
      hit.resolvedBy === "nome" ? 0 : hit.resolvedBy === "parte" ? 1 : 2;
    return rank(a) - rank(b);
  });

  const byRecord = new Map<string, ExactHit>();
  for (const hit of ranked) {
    if (!byRecord.has(hit.component.id)) byRecord.set(hit.component.id, hit);
  }
  return [...byRecord.values()];
}

function wordsHaystack(component: ComponentRecord, part?: PartRecord): Set<string> {
  const chunks = [
    component.id,
    component.name,
    ...synonymsOf(component.synonyms),
    component.shortDescription,
    component.description,
    ...component.whenToUse,
  ];
  if (part) {
    chunks.push(part.id, part.name, part.shortDescription, ...synonymsOf(part.synonyms));
  }
  return new Set(splitWords(chunks.join(" ")));
}

function spellingHits(components: ComponentRecord[], queryNorm: string): SuggestionItem[] {
  if (queryNorm.length <= 3) return [];
  const scored: Array<SuggestionItem & { distance: number }> = [];

  for (const candidate of candidatesOf(components)) {
    if (!spellingAllowed(queryNorm, candidate.normalized)) continue;
    const distance = editDistance(queryNorm, candidate.normalized);
    const score = similarity(queryNorm, candidate.normalized);
    const partName = candidate.part ? `, parte ${candidate.part.name}` : "";
    const motivo =
      candidate.kind === "sinonimo"
        ? `parecido com ${candidate.label}, outro nome de ${candidate.component.name}`
        : `parecido com ${candidate.label}${partName}`;
    scored.push({
      id: candidate.component.id,
      name: candidate.component.name,
      motivo,
      confianca: Number(score.toFixed(2)),
      part: candidate.part?.id,
      distance,
    });
  }

  scored.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (b.confianca !== a.confianca) return b.confianca - a.confianca;
    return a.id.localeCompare(b.id);
  });

  const seen = new Set<string>();
  const items: SuggestionItem[] = [];
  for (const item of scored) {
    const key = `${item.id}::${item.part ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: item.id,
      name: item.name,
      motivo: item.motivo,
      confianca: item.confianca,
      ...(item.part ? { part: item.part } : {}),
    });
    if (items.length === 3) break;
  }
  return items;
}

function phraseHits(components: ComponentRecord[], query: string): SuggestionItem[] {
  const words = contentWords(query);
  if (words.length < 2) return [];

  const scored: SuggestionItem[] = [];
  for (const component of components) {
    const parts = component.parts?.length ? component.parts : [undefined];
    for (const part of parts) {
      const bag = wordsHaystack(component, part);
      const found = words.filter((word) => bag.has(word));
      if (found.length < 2) continue;
      const confianca = found.length / words.length;
      if (confianca < 0.6) continue;
      scored.push({
        id: component.id,
        name: component.name,
        motivo: `palavras em comum: ${found.join(", ")}`,
        confianca: Number(confianca.toFixed(2)),
        ...(part ? { part: part.id } : {}),
      });
    }
  }

  scored.sort((a, b) => b.confianca - a.confianca || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const items: SuggestionItem[] = [];
  for (const item of scored) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length === 3) break;
  }
  return items;
}

export function exactToSuggestion(hit: ExactHit): SuggestionItem {
  const confianca = hit.resolvedBy === "sinonimo" ? 0.95 : 1;
  const motivo =
    hit.resolvedBy === "sinonimo"
      ? `sinônimo de ${hit.component.name}`
      : hit.resolvedBy === "parte"
        ? `parte ${hit.part?.name ?? hit.matched} de ${hit.component.name}`
        : `nome de ${hit.component.name}`;
  return {
    id: hit.component.id,
    name: hit.component.name,
    motivo,
    confianca,
    ...(hit.part ? { part: hit.part.id } : {}),
  };
}

export function suggestComponents(
  components: ComponentRecord[],
  query: string,
): { error?: string; items: SuggestionItem[]; exact: ExactHit[] } {
  if (!query.trim()) {
    return { error: "A consulta está vazia.", items: [], exact: [] };
  }

  const exact = findExact(components, query);
  if (exact.length > 0) {
    return { items: exact.map(exactToSuggestion).slice(0, 3), exact };
  }

  const whole = normalizeName(query);
  const hasSpace = /\s/.test(query.trim());
  if (hasSpace && whole.length > 3) {
    const wholeHits = spellingHits(components, whole);
    if (wholeHits.length > 0) {
      return { items: wholeHits, exact: [] };
    }
  }

  const leftover = contentWords(query);
  if (hasSpace && leftover.length === 1) {
    const word = leftover[0];
    const leftoverExact = findExact(components, word);
    if (leftoverExact.length > 0) {
      return { items: leftoverExact.map(exactToSuggestion).slice(0, 3), exact: leftoverExact };
    }
    return { items: spellingHits(components, normalizeName(word)), exact: [] };
  }

  if (!hasSpace) {
    if (whole.length <= 3) {
      return { items: [], exact: [] };
    }
    return { items: spellingHits(components, whole), exact: [] };
  }

  if (leftover.length >= 2) {
    return { items: phraseHits(components, query), exact: [] };
  }

  return { items: spellingHits(components, whole), exact: [] };
}
