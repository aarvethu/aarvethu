"use client";
// nila-chat.tsx — production-style chat UI backed only by the static
// NILA_500.xlsx dataset (src/data/nila-qa.json). Two modes:
//   variant="page"   → full-height card on /student/nila
//   variant="drawer" → floating bottom-right pill + panel on every student page
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUp,
  ExternalLink,
  LifeBuoy,
  MessageCircle,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  containsTamil,
  matchNilaQuestion,
  nilaStarters,
  nilaTabHref,
  type NilaLang,
} from "@/lib/nila-matcher";
import { actor, tx, useSession } from "@/services";

const BRAND = "#0052CC";
const BRAND_HOVER = "#0043A8";
const CANVAS = "#FBF8F1";
const BORDER = "#E2DCCF";
const HAIRLINE = "#EFEAE0";
const INPUT_BORDER = "#DDD7CA";
const INK = "#1F1C17";
const MUTED = "#5C5549";
const FAINT = "#6B6457";

const STORAGE_KEY = "aarvethu-nila-chat-v1";

interface StoredSuggestion {
  id: string;
  question: string;
  questionTamil: string;
}

interface NilaMessage {
  id: string;
  role: "user" | "nila";
  text: string;
  lang?: NilaLang;
  source?: {
    id: string;
    category: string;
    tab: string;
    href: string | null;
    referenceUrl: string;
  };
  miss?: {
    query: string;
    suggestions: StoredSuggestion[];
    handoffRef?: string;
  };
  at: number;
}

const COPY = {
  en: {
    name: "Nila",
    role: "Admissions helper",
    status: "Replies instantly",
    newChat: "New chat",
    close: "Close chat",
    greeting: "Hi, I'm Nila",
    intro:
      "Ask me about fees, refunds, admissions, scholarships or your account. I answer only from reviewed Aarvethu answers — never from guesses.",
    starters: "Popular questions",
    placeholder: "Ask about fees, refunds, admissions…",
    hint: "Enter to send · Shift+Enter for new line",
    support: "Talk to support",
    send: "Send message",
    typing: "Nila is typing",
    didYouMean: "Did you mean?",
    askSupport: "Ask Support instead",
    supportSent: "Sent to Support",
    viewSupport: "View in Support",
    missed:
      "I couldn't verify an answer for that in the reviewed knowledge base, so I won't guess. Pick a close question below, or send it to a real person.",
    source: "Source",
    openTab: "Open",
    verify: "Verify official page",
    pill: "Nila",
    openPill: "Open Nila chat",
  },
  ta: {
    name: "நிலா",
    role: "சேர்க்கை உதவியாளர்",
    status: "உடனடி பதில்",
    newChat: "புதிய உரையாடல்",
    close: "அரட்டையை மூடு",
    greeting: "வணக்கம், நான் நிலா",
    intro:
      "கட்டணம், பணத்திருப்பம், சேர்க்கை, கல்வி உதவித்தொகை அல்லது உங்கள் கணக்கு பற்றி கேளுங்கள். சரிபார்க்கப்பட்ட ஆர்வேத்து பதில்களிலிருந்து மட்டுமே பதிலளிப்பேன்.",
    starters: "பிரபலமான கேள்விகள்",
    placeholder: "உங்கள் கேள்வியை எழுதுங்கள்…",
    hint: "Enter = அனுப்பு · Shift+Enter = அடுத்த வரி",
    support: "உதவி மையம்",
    send: "செய்தி அனுப்பு",
    typing: "நிலா பதிலளிக்கிறாள்",
    didYouMean: "இதைக் கேட்டீர்களா?",
    askSupport: "உதவி மையத்திடம் கேட்க",
    supportSent: "உதவி மையத்திற்கு அனுப்பப்பட்டது",
    viewSupport: "உதவியில் பார்",
    missed:
      "இதற்கான பதிலைச் சரிபார்த்த அறிவுத் தளத்தில் உறுதிப்படுத்த முடியவில்லை, எனவே ஊகிக்கவில்லை. கீழே உள்ள நெருக்கமான கேள்வியைத் தேர்வு செய்யவும் அல்லது உதவி மையத்திற்கு அனுப்பவும்.",
    source: "மூலம்",
    openTab: "திற",
    verify: "அதிகாரப்பூர்வ பக்கம்",
    pill: "நிலா",
    openPill: "நிலா அரட்டையைத் திற",
  },
} as const;

function starterText(
  entry: { question: string; questionTamil: string },
  lang: NilaLang,
): string {
  return lang === "ta" && entry.questionTamil ? entry.questionTamil : entry.question;
}

function loadStored(): { messages: NilaMessage[]; lang: NilaLang } | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { messages?: NilaMessage[]; lang?: NilaLang };
    if (!Array.isArray(parsed.messages)) return null;
    return { messages: parsed.messages, lang: parsed.lang === "ta" ? "ta" : "en" };
  } catch {
    return null;
  }
}

function persist(messages: NilaMessage[], lang: NilaLang) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ messages, lang }));
  } catch {
    /* storage unavailable */
  }
}

export function NilaChat({
  variant,
  onClose,
}: {
  variant: "page" | "drawer";
  onClose?: () => void;
}) {
  const [messages, setMessages] = useState<NilaMessage[]>([]);
  const [lang, setLang] = useState<NilaLang>("en");
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const t = COPY[lang];
  const starters = nilaStarters(4);

  useEffect(() => {
    const stored = loadStored();
    if (stored) {
      setMessages(stored.messages);
      setLang(stored.lang);
    }
    setHydrated(true);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (hydrated) persist(messages, lang);
  }, [messages, lang, hydrated]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, typing]);

  const nextId = () => `nila-m-${Date.now()}-${++idRef.current}`;

  const send = useCallback(
    (raw?: string) => {
      const text = (raw ?? input).trim();
      if (!text || typing) return;
      setInput("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      const userMsg: NilaMessage = {
        id: nextId(),
        role: "user",
        text,
        lang: containsTamil(text) ? "ta" : lang,
        at: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setTyping(true);
      const uiLang = lang;
      timerRef.current = setTimeout(() => {
        const result = matchNilaQuestion(text, { lang: uiLang });
        let reply: NilaMessage;
        if (result.matched) {
          const entry = result.entry;
          reply = {
            id: nextId(),
            role: "nila",
            text: result.answer,
            lang: result.language,
            source: {
              id: entry.id,
              category: entry.category,
              tab: entry.suggestedTab,
              href: nilaTabHref(entry.suggestedTab),
              referenceUrl: entry.referenceUrl,
            },
            at: Date.now(),
          };
        } else {
          const replyLang: NilaLang = containsTamil(text) ? "ta" : uiLang;
          reply = {
            id: nextId(),
            role: "nila",
            text: COPY[replyLang].missed,
            lang: replyLang,
            miss: {
              query: text,
              suggestions: result.suggestions.map((s) => ({
                id: s.id,
                question: s.question,
                questionTamil: s.questionTamil,
              })),
            },
            at: Date.now(),
          };
        }
        setMessages((prev) => [...prev, reply]);
        setTyping(false);
      }, 380);
    },
    [input, lang, typing],
  );

  const askSupport = useCallback(
    (messageId: string, query: string, messageLang: NilaLang) => {
      const me = actor();
      let refId = "";
      const ok = tx(
        { action: "nila.handoff", entity: "nila", id: me.id, silent: true },
        (d) => {
          d.unanswered.unshift({
            id: `nq-${++d.seq}`,
            studentId: me.id,
            q: query,
            at: Date.now(),
            status: "queued",
            lang: messageLang,
            human: true,
          });
          refId = `ARV-TKT-${21000 + ++d.seq}`;
          d.tickets.unshift({
            id: refId,
            byKind: "student",
            byId: me.id,
            byName: me.name,
            subject: query.slice(0, 70),
            body: query,
            category: "Guidance",
            status: "open",
            priority: "normal",
            createdAt: Date.now(),
            slaDueAt: Date.now() + d.slaPolicy.ticketHours * 3_600_000,
            replies: [],
            source: "nila",
          });
        },
      );
      if (!ok) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.miss
            ? { ...m, miss: { ...m.miss, handoffRef: refId } }
            : m,
        ),
      );
      toast.success(`${COPY[messageLang].supportSent} · ${refId}`);
    },
    [],
  );

  const newChat = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setTyping(false);
    setMessages([]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const avatar = (size: number) => (
    <span
      className="grid shrink-0 place-items-center rounded-xl text-white shadow-sm"
      style={{ width: size, height: size, backgroundColor: BRAND }}
      aria-hidden
    >
      <Sparkles size={size >= 48 ? 22 : size >= 36 ? 17 : 14} strokeWidth={2} />
    </span>
  );

  const header = (
    <header
      className="flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4 sm:px-5"
      style={{ borderColor: HAIRLINE }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {avatar(36)}
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight" style={{ color: INK }}>
            {t.name}
          </div>
          <div className="truncate text-[12px] leading-tight" style={{ color: MUTED }}>
            {variant === "drawer" ? t.status : `${t.role} · ${t.status}`}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div
          role="group"
          aria-label="Reply language"
          className="inline-flex items-center rounded-full border p-0.5"
          style={{ borderColor: BORDER, backgroundColor: CANVAS }}
        >
          {(
            [
              ["en", "EN"],
              ["ta", "தமிழ்"],
            ] as const
          ).map(([code, label]) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={active}
                className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors${active ? " bg-primary" : ""}`}
                style={
                  active
                    ? { backgroundColor: BRAND, color: "#FFFFFF" }
                    : { color: MUTED }
                }
              >
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={newChat}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-transparent px-2 text-[12.5px] font-medium transition-colors hover:border-[#E2DCCF] hover:bg-[#FBF8F1]"
          style={{ color: INK }}
          aria-label={t.newChat}
          title={t.newChat}
        >
          <RotateCcw size={14} />
          {variant === "page" ? <span className="hidden sm:inline">{t.newChat}</span> : null}
        </button>
        {variant === "drawer" && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent transition-colors hover:border-[#E2DCCF] hover:bg-[#FBF8F1]"
            style={{ color: MUTED }}
            aria-label={t.close}
          >
            <X size={16} />
          </button>
        ) : null}
      </div>
    </header>
  );

  const emptyState = (
    <div className="flex min-h-full flex-col items-center justify-center py-4 text-center">
      <div className="mb-3">{avatar(52)}</div>
      <h2 className="text-[22px] font-semibold tracking-tight" style={{ color: INK }}>
        {t.greeting}
      </h2>
      <p
        className="mt-2 max-w-[520px] text-[13.5px] leading-relaxed"
        style={{ color: MUTED }}
      >
        {t.intro}
      </p>
      <div className="mt-6 w-full max-w-[620px] text-left">
        <div
          className="mb-2 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: FAINT }}
        >
          {t.starters}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {starters.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => send(starterText(s, lang))}
              className="group flex flex-col gap-1.5 rounded-xl border bg-white px-3.5 py-3 text-left transition-colors"
              style={{ borderColor: BORDER }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "#C8C0AF";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = BORDER;
              }}
            >
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: BRAND }}
              >
                {s.category}
              </span>
              <span className="text-[13.5px] font-medium leading-snug" style={{ color: INK }}>
                {starterText(s, lang)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const messageList = (
    <div
      ref={scrollRef}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-5"
      aria-live="polite"
    >
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4">
        {!hydrated ? null : messages.length === 0 && !typing ? (
          emptyState
        ) : (
          messages.map((m) => {
            if (m.role === "user") {
              return (
                <div key={m.id} className="flex justify-end">
                  <div
                    className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md px-4 py-2.5 text-[14px] leading-relaxed text-white shadow-sm sm:max-w-[75%]"
                    style={{ backgroundColor: BRAND }}
                  >
                    {m.text}
                  </div>
                </div>
              );
            }
            const ct = COPY[m.lang ?? "en"];
            return (
              <div key={m.id} className="flex items-start gap-2.5">
                <div className="mt-0.5">{avatar(28)}</div>
                <div className="min-w-0 max-w-[calc(100%-38px)] sm:max-w-[85%]">
                  <div
                    className="rounded-2xl rounded-tl-md border px-4 py-3 text-[14px] leading-relaxed shadow-[0_1px_2px_rgba(31,28,23,0.04)]"
                    style={{ borderColor: BORDER, backgroundColor: CANVAS, color: INK }}
                  >
                    <div className="whitespace-pre-line">{m.text}</div>
                    {m.source &&
                    (m.source.referenceUrl || m.source.href || m.source.tab) ? (
                      <div
                        className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 text-[12px]"
                        style={{ borderColor: BORDER }}
                      >
                        <span style={{ color: FAINT }}>
                          {ct.source}: {m.source.category}
                        </span>
                        {m.source.href ? (
                          <Link
                            href={m.source.href}
                            className="font-medium hover:underline"
                            style={{ color: BRAND }}
                          >
                            {ct.openTab} {m.source.tab} ↗
                          </Link>
                        ) : null}
                        {m.source.referenceUrl ? (
                          <a
                            href={m.source.referenceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium hover:underline"
                            style={{ color: BRAND }}
                          >
                            {ct.verify}
                            <ExternalLink size={12} />
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {m.miss ? (
                    <div className="mt-2.5 space-y-2.5">
                      {m.miss.suggestions.length > 0 ? (
                        <div>
                          <div
                            className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: FAINT }}
                          >
                            {ct.didYouMean}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {m.miss.suggestions.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => send(starterText(s, m.lang ?? lang))}
                                className="rounded-full border bg-white px-3 py-1.5 text-left text-[12.5px] font-medium transition-colors"
                                style={{ borderColor: BORDER, color: INK }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.borderColor = "#C8C0AF";
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.borderColor = BORDER;
                                }}
                              >
                                {starterText(s, m.lang ?? lang)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {m.miss.handoffRef ? (
                        <div
                          className="inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px]"
                          style={{ borderColor: BORDER, backgroundColor: "#FFFFFF", color: MUTED }}
                        >
                          <span className="font-medium" style={{ color: INK }}>
                            {ct.supportSent}
                          </span>
                          <span className="font-mono text-[12px]" style={{ color: BRAND }}>
                            {m.miss.handoffRef}
                          </span>
                          <Link
                            href="/student/support"
                            className="font-medium hover:underline"
                            style={{ color: BRAND }}
                          >
                            {ct.viewSupport} ↗
                          </Link>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => askSupport(m.id, m.miss!.query, m.lang ?? "en")}
                          className="inline-flex items-center gap-1.5 rounded-xl border bg-white px-3.5 py-2 text-[13px] font-medium transition-colors hover:bg-[#FBF8F1]"
                          style={{ borderColor: BRAND, color: BRAND }}
                        >
                          <LifeBuoy size={14} />
                          {ct.askSupport}
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
        {typing ? (
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5">{avatar(28)}</div>
            <div
              className="flex items-center gap-1 rounded-2xl rounded-tl-md border px-4 py-3"
              style={{ borderColor: BORDER, backgroundColor: CANVAS }}
              aria-label={t.typing}
            >
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="h-1.5 w-1.5 animate-bounce rounded-full"
                  style={{ backgroundColor: FAINT, animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>
    </div>
  );

  const composer = (
    <div
      className="shrink-0 border-t bg-white px-4 pb-4 pt-3 sm:px-5"
      style={{ borderColor: HAIRLINE }}
    >
      <div className="mx-auto w-full max-w-[740px]">
        <div
          className="flex items-end gap-2 rounded-2xl border bg-white px-3.5 py-2 transition-shadow focus-within:ring-2"
          style={{ borderColor: INPUT_BORDER, ["--tw-ring-color" as string]: "rgba(0,82,204,0.16)" }}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              autoGrow();
            }}
            onKeyDown={onComposerKey}
            rows={1}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            className="max-h-[120px] min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-[14px] leading-6 outline-none placeholder:text-[#6B6457]"
            style={{ color: INK, border: "none", boxShadow: "none" }}
          />
          <button
            type="button"
            onClick={() => send()}
            disabled={!input.trim() || typing}
            className="bg-primary mb-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            style={{ backgroundColor: BRAND }}
            onMouseEnter={(e) => {
              if (!e.currentTarget.disabled) e.currentTarget.style.backgroundColor = BRAND_HOVER;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = BRAND;
            }}
            aria-label={t.send}
          >
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        </div>
        <div
          className="mt-2 flex items-center justify-between gap-2 text-[11px] sm:text-[12px]"
          style={{ color: FAINT }}
        >
          <span className="truncate">{t.hint}</span>
          <Link
            href="/student/support"
            className="inline-flex shrink-0 items-center gap-1 font-medium hover:underline"
            style={{ color: BRAND }}
          >
            {t.support}
            <ExternalLink size={12} />
          </Link>
        </div>
      </div>
    </div>
  );

  if (variant === "drawer") {
    return (
      <div
        className="flex h-full min-h-0 flex-col overflow-hidden bg-white"
        style={{ borderColor: BORDER }}
      >
        {header}
        {messageList}
        {composer}
      </div>
    );
  }

  return (
    <div
      className="flex w-full flex-col px-3 py-3 sm:px-5 sm:py-4"
      style={{
        backgroundColor: CANVAS,
        height: "calc(100dvh - 36px - 52px - 64px - env(safe-area-inset-bottom, 0px))",
        minHeight: "460px",
      }}
    >
      <div
        className="mx-auto flex h-full min-h-0 w-full max-w-[880px] flex-col overflow-hidden rounded-2xl border bg-white shadow-sm"
        style={{ borderColor: BORDER }}
      >
        {header}
        {messageList}
        {composer}
      </div>
    </div>
  );
}

/** Floating bottom-right rounded Nila pill (student pages only). */
export function NilaPill() {
  const pathname = usePathname();
  const session = useSession();
  const [open, setOpen] = useState(false);
  const t = COPY.en;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Hidden on the dedicated full-page chat and for non-student roles.
  if (session.role !== "student" || pathname.startsWith("/student/nila")) return null;

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.openPill}
          className="fixed right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full border bg-white pl-1.5 pr-4 shadow-[0_8px_24px_rgba(31,28,23,0.16)] transition-colors hover:border-[#C8C0AF] max-md:bottom-[calc(56px+env(safe-area-inset-bottom,0px)+14px)] md:bottom-6 md:right-6"
          style={{ borderColor: BORDER }}
        >
          <span
            className="grid h-9 w-9 place-items-center rounded-full text-white"
            style={{ backgroundColor: BRAND }}
            aria-hidden
          >
            <Sparkles size={17} />
          </span>
          <span className="text-[14px] font-semibold" style={{ color: INK }}>
            {t.pill}
          </span>
          <MessageCircle size={14} style={{ color: FAINT }} aria-hidden />
        </button>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Nila chat">
          <button
            type="button"
            aria-label="Close Nila chat"
            className="absolute inset-0 bg-black/25"
            onClick={() => setOpen(false)}
          />
          <div
            className="absolute bottom-0 left-0 right-0 h-[min(660px,calc(100dvh-24px))] overflow-hidden rounded-t-2xl border bg-white shadow-2xl sm:bottom-6 sm:left-auto sm:right-6 sm:h-[min(660px,calc(100dvh-96px))] sm:w-[400px] sm:rounded-2xl"
            style={{ borderColor: BORDER }}
          >
            <NilaChat variant="drawer" onClose={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </>
  );
}
