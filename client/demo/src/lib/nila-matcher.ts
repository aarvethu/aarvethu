// nila-matcher.ts — zero-backend NILA answer matcher over src/data/nila-qa.json
// (the real NILA_500.xlsx QA sheet). Normalizes text, tolerates light typos,
// auto-detects Tamil, and refuses to guess below a confidence threshold.
import { NILA_QA, type NilaQAEntry } from "@/data/nila-qa";

export type NilaLang = "en" | "ta";

export interface NilaAnswer {
  entry: NilaQAEntry;
  answer: string;
  language: NilaLang;
  confidence: number;
  /** Only the question strings that make sense for the chosen language. */
  question: string;
}

export interface NilaMissResult {
  confidence: number;
  suggestions: NilaQAEntry[];
}

export type NilaMatchResult =
  | ({ matched: true } & NilaAnswer)
  | ({ matched: false } & NilaMissResult);

export const NILA_CONFIDENCE_THRESHOLD = 0.46;
export const NILA_MIN_COVERAGE = 0.5;

const TAMIL_RE = /[\u0B80-\u0BFF]/;
const ASCII_WORD_RE = /^[a-z0-9]+$/;

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "am",
  "do", "does", "did", "i", "me", "my", "mine", "we", "our", "us", "you", "your",
  "it", "its", "this", "that", "these", "those", "of", "to", "in", "on", "for",
  "and", "or", "but", "with", "about", "from", "as", "at", "by", "can", "could",
  "should", "would", "will", "shall", "may", "might", "must", "please", "tell",
  "know", "need", "want", "get", "got", "have", "has", "had", "there", "here",
  "so", "then", "also", "just", "any", "some", "very", "really", "im", "ive",
  "id", "ill", "dont", "doesnt", "cant", "wont", "ain", "if", "than", "too",
  "who", "whom", "whose",
]);

const FIELD_WEIGHTS = {
  question: 2.8,
  questionTamil: 2.8,
  tanglish: 2.6,
  keywords: 2.4,
  category: 1.2,
  intent: 1.5,
} as const;

const MAX_FIELD_WEIGHT = 2.8;

interface IndexedEntry {
  entry: NilaQAEntry;
  fields: {
    question: string[];
    questionTamil: string[];
    tanglish: string[];
    keywords: string[];
    category: string[];
    intent: string[];
  };
  phrases: string[];
  topic: string;
  audienceBoost: number;
}

export function containsTamil(text: string): boolean {
  return TAMIL_RE.test(text);
}

/** Unicode NFC, lowercase, punctuation → spaces, collapsed whitespace. */
export function normalizeNilaText(text: string): string {
  // Keep \p{M} (combining marks): Tamil vowel signs are marks, not letters.
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeNila(text: string): string[] {
  const norm = normalizeNilaText(text);
  return norm ? norm.split(" ") : [];
}

function codePointLength(s: string): number {
  return Array.from(s).length;
}

function levenshtein(a: string, b: string, limit: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > limit) return limit + 1;
  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > limit) return limit + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[lb];
}

function bigrams(s: string): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const bg = s.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

function diceCoefficient(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let overlap = 0;
  for (const [bg, count] of ba) {
    const other = bb.get(bg);
    if (other) overlap += Math.min(count, other);
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

/** Similarity between one query token and one index token (0..1). */
export function tokenSimilarity(q: string, t: string): number {
  if (q === t) return 1;
  const qAscii = ASCII_WORD_RE.test(q);
  const tAscii = ASCII_WORD_RE.test(t);
  const qLen = qAscii ? q.length : codePointLength(q);
  const tLen = tAscii ? t.length : codePointLength(t);

  // Prefix match: handles Tamil agglutination and plural/suffix forms.
  const minLen = Math.min(qLen, tLen);
  if (minLen >= 3 && (q.startsWith(t) || t.startsWith(q))) {
    return minLen >= 4 ? 0.9 : 0.84;
  }

  if (qAscii && tAscii && qLen >= 4 && tLen >= 4) {
    const maxDist = Math.min(qLen, tLen) >= 8 ? 2 : 1;
    const dist = levenshtein(q, t, maxDist);
    if (dist <= maxDist) {
      const base = maxDist === 2 && dist === 2 ? 0.72 : 0.84;
      return Math.max(base, diceCoefficient(q, t) * 0.9);
    }
    const dice = diceCoefficient(q, t);
    if (dice >= 0.72) return Math.min(0.8, dice * 0.85);
  }
  return 0;
}

function bestTokenSimilarity(q: string, tokens: string[]): number {
  let best = 0;
  for (const t of tokens) {
    const sim = tokenSimilarity(q, t);
    if (sim > best) {
      best = sim;
      if (best >= 1) break;
    }
  }
  return best;
}

const INTENT_PHRASES: Record<string, string[]> = {
  first: ["what to do", "what should i do", "what should i do first", "enna panradhu", "first step", "where do i start", "how do i start"],
  contact: ["who can help", "who should i contact", "who to contact", "who do i contact", "yaar kitta", "kitta kekanum", "who can i ask", "who should i ask"],
  risk: ["what mistake", "mistake to avoid", "what to avoid", "should i avoid", "avoid pannanum"],
  followup: ["no reply", "not reply", "no response", "follow up", "reply varala", "reply illa", "aduthu enna", "still waiting", "still pending", "next step"],
  details: ["what information", "what details", "what documents", "how much", "how many", "details venum", "enna details", "what is", "what are", "how long"],
};

const INTENT_WORDS: Record<string, string[]> = {
  first: ["first", "start", "begin", "initial", "mudhalla", "firstla"],
  details: ["details", "detail", "information", "info", "documents", "eligibility", "when", "which", "much", "many", "venum"],
  contact: ["contact", "yaar", "kitta", "kekanum", "helpline", "agent", "whom"],
  risk: ["risk", "danger", "dangerous", "avoid", "mistake", "unsafe", "emergency", "safety", "safe", "warning", "scam", "fraud", "penalty"],
  followup: ["followup", "follow", "reply", "again", "later", "aduthu", "track", "status", "waiting", "pending"],
};

const INTENT_DEFAULT_BOOST: Record<string, number> = {
  first: 1.06,
  details: 1.02,
  contact: 0.96,
  risk: 0.96,
  followup: 0.94,
};

const INTENT_ORDER = ["first", "details", "contact", "risk", "followup"];

function detectQueryIntent(tokens: string[], normQuery: string): string | null {
  const padded = ` ${normQuery} `;
  for (const intent of INTENT_ORDER) {
    for (const phrase of INTENT_PHRASES[intent] ?? []) {
      if (padded.includes(` ${phrase}`) || padded.includes(`${phrase} `)) return intent;
    }
  }
  for (const intent of INTENT_ORDER) {
    for (const word of INTENT_WORDS[intent] ?? []) {
      if (tokens.includes(word)) return intent;
    }
  }
  return null;
}

function topicKey(entry: NilaQAEntry): string {
  const q = entry.question || entry.questionTamil;
  const stem = q.split("—")[0];
  return normalizeNilaText(stem || entry.category);
}

function buildIndex(): { entries: IndexedEntry[]; df: Map<string, number> } {
  const entries: IndexedEntry[] = NILA_QA.map((entry) => {
    const keywordsTokens = entry.keywords.flatMap((k) => tokenizeNila(k));
    const phrases = [
      entry.question,
      entry.tanglish,
      ...entry.keywords,
    ]
      .map(normalizeNilaText)
      .filter((p) => p.split(" ").length >= 2);
    const audience = (entry.audience || "").toLowerCase();
    const audienceBoost = !audience || audience.includes("student") || audience.includes("all") ? 1.12 : 1;
    return {
      entry,
      fields: {
        question: tokenizeNila(entry.question),
        questionTamil: tokenizeNila(entry.questionTamil),
        tanglish: tokenizeNila(entry.tanglish),
        keywords: keywordsTokens,
        category: tokenizeNila(entry.category),
        intent: [entry.intent.toLowerCase()],
      },
      phrases,
      topic: topicKey(entry),
      audienceBoost,
    };
  });
  const df = new Map<string, number>();
  for (const item of entries) {
    const seen = new Set<string>();
    for (const tokens of Object.values(item.fields)) {
      for (const t of tokens) seen.add(t);
    }
    for (const t of seen) df.set(t, (df.get(t) ?? 0) + 1);
  }
  return { entries, df };
}

let cachedIndex: { entries: IndexedEntry[]; df: Map<string, number> } | null = null;
function getIndex() {
  if (!cachedIndex) cachedIndex = buildIndex();
  return cachedIndex;
}

function resolveLanguage(entry: NilaQAEntry, query: string, preferred?: NilaLang): NilaLang {
  const tamilAvailable = Boolean(entry.answerTamil.trim());
  if (containsTamil(query) && tamilAvailable) return "ta";
  if (preferred === "ta" && tamilAvailable) return "ta";
  return "en";
}

function answerFor(entry: NilaQAEntry, language: NilaLang): string {
  if (language === "ta" && entry.answerTamil.trim()) return entry.answerTamil;
  return entry.answer;
}

function questionFor(entry: NilaQAEntry, language: NilaLang): string {
  if (language === "ta" && entry.questionTamil.trim()) return entry.questionTamil;
  return entry.question;
}

/** Fixed, dataset-backed starter questions (first-intent rows of core categories). */
export function nilaStarters(count = 4): NilaQAEntry[] {
  const wanted = ["Account", "Fees", "Admission", "Scholarships", "Documents", "Campus"];
  const picked: NilaQAEntry[] = [];
  const usedTopics = new Set<string>();
  for (const category of wanted) {
    const hit = NILA_QA.find((e) => e.category === category && e.intent === "first" && !usedTopics.has(topicKey(e)));
    if (hit) {
      picked.push(hit);
      usedTopics.add(topicKey(hit));
    }
    if (picked.length >= count) break;
  }
  for (const e of NILA_QA) {
    if (picked.length >= count) break;
    if (e.intent === "first" && !usedTopics.has(topicKey(e))) {
      picked.push(e);
      usedTopics.add(topicKey(e));
    }
  }
  return picked;
}

/** Map a "Suggested tab" value from the workbook to an in-demo student route. */
const TAB_ROUTES: Record<string, string> = {
  "Course explorer": "/colleges",
  "Fees and receipts": "/student/refunds",
  "Applications": "/student/applications",
  "Safety": "/student/grievances",
  "Student hub": "/student/home",
  "Scholarships": "/student/schemes",
  "NILA and support": "/student/support",
  "Profile": "/student/profile",
  "Academic grievance": "/student/grievances",
  "Career hub": "/student/career",
  "Hostel and transport": "/student/my-campus",
  "Student benefits": "/student/schemes",
  "Documents": "/student/kyc",
  "Internships": "/student/career",
  "College search": "/colleges",
  "Compare": "/colleges",
  "Government schemes": "/student/schemes",
  "Learning hub": "/student/learning",
  "Counselling": "/student/guidance",
};

export function nilaTabHref(suggestedTab: string): string | null {
  if (!suggestedTab) return null;
  return TAB_ROUTES[suggestedTab.trim()] ?? null;
}

interface ScoredEntry {
  item: IndexedEntry;
  confidence: number;
  partial: number;
  coverage: number;
  phraseHit: boolean;
}

function scoreEntries(tokens: string[], normQuery: string, df: Map<string, number>, entries: IndexedEntry[]): ScoredEntry[] {
  const total = NILA_QA.length || 1;
  const contentTokens = tokens.filter((t) => !STOP_WORDS.has(t));
  const queryTokens = contentTokens.length > 0 ? contentTokens : tokens;
  if (queryTokens.length === 0) return [];

  const queryIntent = detectQueryIntent(tokens, normQuery);
  const weighted = queryTokens.map((t) => {
    const docFreq = df.get(t) ?? 0;
    // Words the corpus has never seen (typos, filler) stay light so one
    // unknown word does not drown out a real domain term.
    const idf = docFreq === 0 ? 0.9 : Math.log(1 + total / (1 + docFreq));
    return { token: t, weight: idf };
  });
  const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0) || 1;

  const scored: ScoredEntry[] = entries.map((item) => {
    let numerator = 0;
    let matchedWeight = 0;
    let partialNumerator = 0;
    for (const { token, weight } of weighted) {
      let bestWeighted = 0;
      let bestRaw = 0;
      for (const [field, fieldTokens] of Object.entries(item.fields)) {
        if (fieldTokens.length === 0) continue;
        const sim = bestTokenSimilarity(token, fieldTokens);
        if (sim <= 0) continue;
        bestRaw = Math.max(bestRaw, sim);
        const fieldWeight = FIELD_WEIGHTS[field as keyof typeof FIELD_WEIGHTS] ?? 1;
        bestWeighted = Math.max(bestWeighted, sim * fieldWeight);
      }
      numerator += weight * bestWeighted;
      partialNumerator += weight * bestWeighted;
      if (bestRaw >= 0.7) matchedWeight += weight;
    }
    const coverage = matchedWeight / totalWeight;
    let confidence = (numerator / (totalWeight * MAX_FIELD_WEIGHT)) * (0.72 + 0.28 * coverage);
    const partial = partialNumerator / (totalWeight * MAX_FIELD_WEIGHT);

    // Phrase match on question / Tanglish / multi-word keyword aliases.
    let phraseHit = false;
    for (const phrase of item.phrases) {
      if (phrase.length >= 5 && (normQuery.includes(phrase) || phrase.includes(normQuery))) {
        phraseHit = true;
        break;
      }
    }
    if (phraseHit) confidence = Math.min(1.2, confidence + 0.22);

    const intent = item.entry.intent.toLowerCase();
    if (queryIntent) confidence *= intent === queryIntent ? 1.16 : 0.82;
    else confidence *= INTENT_DEFAULT_BOOST[intent] ?? 1;

    confidence *= item.audienceBoost;
    return { item, confidence, partial: partial * item.audienceBoost, coverage, phraseHit };
  });

  scored.sort((a, b) => b.confidence - a.confidence || INTENT_ORDER.indexOf(a.item.entry.intent) - INTENT_ORDER.indexOf(b.item.entry.intent));
  return scored;
}

function pickSuggestions(scored: ScoredEntry[], count: number): NilaQAEntry[] {
  const out: NilaQAEntry[] = [];
  const usedTopics = new Set<string>();
  for (const s of scored) {
    if (s.partial <= 0.05) break;
    const preferred = s.item.entry.intent === "first" ? s : scored.find((x) => x.item.topic === s.item.topic && x.item.entry.intent === "first");
    const candidate = (preferred ?? s).item.entry;
    const topic = s.item.topic;
    if (usedTopics.has(topic)) continue;
    usedTopics.add(topic);
    out.push(candidate);
    if (out.length >= count) break;
  }
  if (out.length < Math.min(2, count)) {
    for (const starter of nilaStarters(count)) {
      if (out.length >= count) break;
      const topic = topicKey(starter);
      if (usedTopics.has(topic)) continue;
      usedTopics.add(topic);
      out.push(starter);
    }
  }
  return out.slice(0, count);
}

export function matchNilaQuestion(query: string, opts: { lang?: NilaLang } = {}): NilaMatchResult {
  const { entries, df } = getIndex();
  const normQuery = normalizeNilaText(query);
  const tokens = normQuery ? normQuery.split(" ") : [];
  const scored = scoreEntries(tokens, normQuery, df, entries);
  const top = scored[0];

  if (top && top.confidence >= NILA_CONFIDENCE_THRESHOLD && (top.coverage >= NILA_MIN_COVERAGE || top.phraseHit)) {
    const language = resolveLanguage(top.item.entry, query, opts.lang);
    return {
      matched: true,
      entry: top.item.entry,
      answer: answerFor(top.item.entry, language),
      question: questionFor(top.item.entry, language),
      language,
      confidence: Math.min(1, top.confidence),
    };
  }

  return {
    matched: false,
    confidence: top ? Math.min(1, top.confidence) : 0,
    suggestions: pickSuggestions(scored, 3),
  };
}
