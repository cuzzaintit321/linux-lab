"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckCheck,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Terminal,
  Upload,
  X,
} from "lucide-react";
import {
  EMPTY_NOTEBOOK,
  isValidNotebookData,
  parseNotebookJson,
} from "../lib/notebook-schema";
import {
  DEMO_NOTES,
  MAX_CARD_TAG_LENGTH,
  MAX_CARD_TEXT_LENGTH,
  MAX_NOTEBOOK_BYTES,
  MAX_SOURCE_NAME_LENGTH,
  MAX_SOURCE_TEXT_LENGTH,
  MAX_SOURCE_URL_LENGTH,
  extractDraftCards,
  filterApprovedCards,
  generateId,
  sanitizeExternalUrl,
  type Card,
  type NotebookData,
  type Source,
} from "../lib/notebook-utils";

const TAB_ICONS = [
  LayoutDashboard,
  CheckCheck,
  BookOpen,
  Layers,
  Brain,
  FileText,
] as const;

const TABS = [
  "Overview",
  "Review queue",
  "Library",
  "Flashcards",
  "Quick quiz",
  "Sources",
] as const;

type TabName = (typeof TABS)[number];

type NotebookProps = {
  userDisplayName?: string;
  userInitials?: string;
};

function renderSafeExternalLink(rawUrl?: string, label = "View reference") {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return null;
  return (
    <a
      className="source-link"
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
    >
      <ExternalLink size={12} aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}

export default function Notebook({
  userDisplayName = "My study space",
  userInitials = "LL",
}: NotebookProps) {
  const [data, setData] = useState<NotebookData>(EMPTY_NOTEBOOK);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabName>("Overview");
  const [save, setSave] = useState("Loading notebook…");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("All topics");
  const [add, setAdd] = useState(false);
  const [name, setName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [focus, setFocus] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [response, setResponse] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [edit, setEdit] = useState<Card | null>(null);
  const [detail, setDetail] = useState<Card | null>(null);
  const [merge, setMerge] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const firstSave = useRef(true);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const pending = data.cards.filter((card) => card.status === "pending");
  const approved = data.cards.filter((card) => card.status === "approved");
  const filtered = filterApprovedCards(data.cards, query, tag);
  const current = filtered.length ? filtered[focus % filtered.length] : null;
  const known = data.history.filter((entry) => entry.known).length;
  const needsWork = approved.filter(
    (card) => card.seen === 0 || card.known / card.seen < 0.7,
  );
  const sourceById = new Map<string, Source>(
    data.sources.map((src) => [src.id, src]),
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/notebook", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Could not load your notebook. Reload to try again.");
        }
        return res.json() as Promise<unknown>;
      })
      .then((payload) => {
        if (!payload || typeof payload !== "object" || !("data" in payload)) {
          throw new Error("Invalid notebook response.");
        }
        const rawData = (payload as { data: unknown }).data;
        if (rawData === null) {
          setData(EMPTY_NOTEBOOK);
        } else if (isValidNotebookData(rawData)) {
          setData(rawData);
        } else {
          throw new Error("Invalid notebook response.");
        }
        setReady(true);
        setSave("All changes saved");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setSave(
          error instanceof Error
            ? error.message
            : "Could not load your notebook.",
        );
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }

    const timer = setTimeout(() => {
      setSave("Saving…");
      const snapshot = JSON.stringify(data);
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(async () => {
          const res = await fetch("/api/notebook", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: snapshot,
          });
          if (!res.ok) {
            throw new Error("Save failed — export a backup, then retry.");
          }
          setSave("All changes saved");
        })
        .catch((error: unknown) => {
          setSave(
            error instanceof Error
              ? error.message
              : "Save failed — export a backup, then retry.",
          );
        });
    }, 500);

    return () => clearTimeout(timer);
  }, [data, ready]);

  useEffect(() => {
    if (save !== "Saving…") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [save]);

  useEffect(() => {
    if (!add && !edit && !detail) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAdd(false);
        setEdit(null);
        setDetail(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [add, edit, detail]);

  function navigateTo(nextTab: TabName) {
    setTab(nextTab);
    setFocus(0);
    setFlipped(false);
    setRevealed(false);
    setResponse("");
    setQuery("");
    setTag("All topics");
  }

  function updateCard(updated: Card) {
    setData((prev) => ({
      ...prev,
      cards: prev.cards.map((card) =>
        card.id === updated.id ? updated : card,
      ),
    }));
  }

  function importSource(
    rawName: string,
    text: string,
    rawUrl = "",
  ) {
    const trimmedName = rawName.trim();
    if (!text.trim() || !trimmedName) {
      setNotice("Add a source title and some notes first.");
      return;
    }
    if (trimmedName.length > MAX_SOURCE_NAME_LENGTH) {
      setNotice(
        `Please keep source titles under ${MAX_SOURCE_NAME_LENGTH} characters.`,
      );
      return;
    }
    if (text.length > MAX_SOURCE_TEXT_LENGTH) {
      setNotice("Please keep each source below 100,000 characters.");
      return;
    }

    const trimmedUrl = rawUrl.trim();
    let validatedUrl: string | undefined;
    if (trimmedUrl) {
      const safe = sanitizeExternalUrl(trimmedUrl);
      if (!safe) {
        setNotice(
          "Please enter a valid http:// or https:// source URL (or leave it blank).",
        );
        return;
      }
      validatedUrl = safe;
    }

    const source: Source = {
      id: generateId(),
      name: trimmedName,
      text,
      ...(validatedUrl ? { url: validatedUrl } : {}),
    };
    const cards = extractDraftCards(source);
    setData((prev) => ({
      ...prev,
      sources: [...prev.sources, source],
      cards: [...prev.cards, ...cards],
    }));
    setAdd(false);
    setName("");
    setSourceUrl("");
    setNotes("");
    navigateTo("Review queue");
    setNotice(`${cards.length} source-only drafts added for your review.`);
  }

  function rateCurrentCard(knownAnswer: boolean) {
    if (!current) return;
    setData((prev) => ({
      ...prev,
      cards: prev.cards.map((card) =>
        card.id === current.id
          ? {
              ...card,
              seen: card.seen + 1,
              known: card.known + (knownAnswer ? 1 : 0),
            }
          : card,
      ),
      history: [
        ...prev.history,
        {
          date: new Date().toISOString(),
          known: knownAnswer,
          card: current.id,
        },
      ],
    }));
    setFocus((prev) => prev + 1);
    setFlipped(false);
    setRevealed(false);
    setResponse("");
  }

  function exportBackup() {
    const payload = JSON.stringify({ version: 1, ...data }, null, 2);
    const url = URL.createObjectURL(
      new Blob([payload], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "linux-lab-backup.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function restoreBackup(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_NOTEBOOK_BYTES) {
        setNotice("Backup file exceeds the 2 MB size limit.");
        return;
      }
      const parsed = parseNotebookJson(await file.text(), {
        allowVersion: true,
        maxBytes: MAX_NOTEBOOK_BYTES,
      });
      if (!parsed.ok) {
        setNotice("This file is not a valid Linux Lab backup.");
        return;
      }
      if (
        !window.confirm(
          "Replace this notebook with the backup? Export your current notebook first if needed.",
        )
      ) {
        return;
      }
      setData(parsed.data);
      setNotice("Backup restored.");
    } catch {
      setNotice("This file is not a valid Linux Lab backup.");
    }
  }

  if (!ready) {
    return (
      <div className="loading" role="status" aria-live="polite">
        <Terminal size={34} aria-hidden="true" />
        <h1>Linux Lab</h1>
        <p>{save}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }

  const subheading =
    tab === "Overview"
      ? "Turn what you read into what you remember."
      : tab === "Review queue"
        ? "Read the source first. Keep only what is accurate and worth studying."
        : tab === "Library"
          ? "Your approved knowledge, always connected to its source."
          : tab === "Sources"
            ? "The original material behind every study item."
            : "Make space for a focused moment of recall.";

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <aside className="sidebar" aria-label="Notebook navigation">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">
            <Terminal size={23} />
          </span>
          <div>
            Linux Lab
            <small>LIVING STUDY GUIDE</small>
          </div>
        </div>

        <div className="workspace">
          <span className="avatar" aria-hidden="true">
            {userInitials}
          </span>
          <div>
            {userDisplayName}
            <small>Private notebook</small>
          </div>
          <ShieldCheck size={17} aria-hidden="true" />
        </div>

        <p className="nav-label" id="nav-section-label">
          YOUR NOTEBOOK
        </p>
        <nav aria-labelledby="nav-section-label">
          {TABS.map((tabItem, index) => {
            const Icon = TAB_ICONS[index];
            const isActive = tab === tabItem;
            return (
              <button
                key={tabItem}
                type="button"
                className={isActive ? "active" : ""}
                aria-current={isActive ? "page" : undefined}
                onClick={() => navigateTo(tabItem)}
              >
                <Icon size={19} aria-hidden="true" />
                {tabItem}
                {tabItem === "Review queue" && pending.length > 0 && (
                  <b aria-label={`${pending.length} pending`}>{pending.length}</b>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="trust">
            <ShieldCheck size={20} aria-hidden="true" />
            <strong>Verified by you.</strong>
            <p>Every draft starts with a source. You decide what stays.</p>
          </div>
          <button type="button" onClick={exportBackup}>
            <Download size={17} aria-hidden="true" /> Download backup
          </button>
          <button type="button" onClick={() => backupInput.current?.click()}>
            <Upload size={17} aria-hidden="true" /> Restore backup
          </button>
          <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
            <LogOut size={16} aria-hidden="true" /> Sign out
          </a>
        </div>
      </aside>

      <div className="main">
        <header>
          <span>
            <ShieldCheck size={15} aria-hidden="true" /> PRIVATE STUDY SPACE
          </span>
          <span
            role="status"
            aria-live="polite"
            className={save.includes("failed") ? "error" : ""}
          >
            {save}
          </span>
        </header>

        <main id="main-content" tabIndex={-1}>
          <div className="heading">
            <div>
              <p className="eyebrow">YOUR KNOWLEDGE, CONNECTED</p>
              <h1>{tab === "Overview" ? "A little progress, every day." : tab}</h1>
              <p className="sub">{subheading}</p>
            </div>
            <button
              type="button"
              className="primary"
              onClick={() => setAdd(true)}
            >
              <Plus size={18} aria-hidden="true" /> Add notes
            </button>
          </div>

          {notice && (
            <div className="notice" role="status" aria-live="polite">
              <span>{notice}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {tab === "Overview" && (
            <>
              <section className="hero">
                <div>
                  <span className="pill">
                    SMALL SESSIONS. LASTING KNOWLEDGE.
                  </span>
                  <h2>
                    Your next breakthrough
                    <br />
                    starts with one card.
                  </h2>
                  <p>
                    Review your drafts, connect the concepts,
                    <br />
                    and build knowledge you can trust.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(pending.length ? "Review queue" : "Flashcards")
                    }
                  >
                    {pending.length
                      ? "Review your drafts"
                      : "Start a study session"}
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="hero-art" aria-hidden="true">
                  <div className="art-card rear" />
                  <div className="art-card front">
                    <Terminal size={29} />
                    <span>CONCEPT / 001</span>
                    <strong>
                      Understand.
                      <br />
                      Practice.
                      <br />
                      Remember.
                    </strong>
                    <div className="art-line" />
                    <small>Source-linked. Human-approved.</small>
                  </div>
                  <div className="check-orb">
                    <Check size={27} />
                  </div>
                </div>
              </section>

              <section className="stats" aria-label="Study statistics">
                {(
                  [
                    [data.sources.length, "Sources added", "Your starting points"],
                    [
                      pending.length,
                      "Waiting for review",
                      "Knowledge needs a human",
                    ],
                    [
                      approved.length,
                      "Approved cards",
                      "Ready when you are",
                    ],
                    [
                      data.history.length
                        ? `${Math.round((known / data.history.length) * 100)}%`
                        : "—",
                      "Recall confidence",
                      "Based on your self-ratings",
                    ],
                  ] as const
                ).map(([value, label, hint]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong>{value}</strong>
                    <p>{hint}</p>
                  </div>
                ))}
              </section>

              <div className="overview-grid">
                <section className="panel">
                  <div className="section-title">
                    <h2>Up next in your notebook</h2>
                    <span className="muted">A clear place to begin</span>
                  </div>
                  {!data.sources.length ? (
                    <div className="empty">
                      <BookOpen size={30} aria-hidden="true" />
                      <h3>Bring your notes to life.</h3>
                      <p>
                        Paste your own material, or explore the workflow
                        <br />
                        with a small Linux demo notebook.
                      </p>
                      <button
                        type="button"
                        className="primary"
                        onClick={() =>
                          importSource(
                            "Linux fundamentals · demo notes",
                            DEMO_NOTES,
                          )
                        }
                      >
                        Explore demo <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="task"
                        onClick={() => navigateTo("Review queue")}
                      >
                        <span className="task-icon" aria-hidden="true">
                          <CheckCheck />
                        </span>
                        <div>
                          <strong>Give your drafts a second look</strong>
                          <p>{pending.length} items waiting for your judgment</p>
                        </div>
                        <ChevronRight aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="task"
                        onClick={() => navigateTo("Flashcards")}
                      >
                        <span className="task-icon violet" aria-hidden="true">
                          <Layers />
                        </span>
                        <div>
                          <strong>Practice what you have approved</strong>
                          <p>{approved.length} cards in your study library</p>
                        </div>
                        <ChevronRight aria-hidden="true" />
                      </button>
                    </>
                  )}
                </section>

                <section className="panel principle">
                  <span className="tag">THE HUMAN IN THE LOOP</span>
                  <h2>
                    Good notes in.
                    <br />
                    Verified knowledge out.
                  </h2>
                  <p>
                    Compare every draft with its original excerpt. Edit the
                    wording, keep the evidence, and approve when it feels right.
                  </p>
                  <div className="process">
                    Source <ArrowRight size={13} aria-hidden="true" /> Review{" "}
                    <ArrowRight size={13} aria-hidden="true" /> Learn
                  </div>
                </section>
              </div>

              <section className="panel dashboard">
                <div className="section-title">
                  <h2>Understanding dashboard</h2>
                  <span className="muted">
                    {needsWork.length} cards to revisit
                  </span>
                </div>
                {approved.length ? (
                  Array.from(new Set(approved.map((card) => card.tag))).map(
                    (topic) => {
                      const topicCards = approved.filter(
                        (card) => card.tag === topic,
                      );
                      const seenCount = topicCards.reduce(
                        (sum, card) => sum + card.seen,
                        0,
                      );
                      const knownCount = topicCards.reduce(
                        (sum, card) => sum + card.known,
                        0,
                      );
                      const pct = seenCount
                        ? Math.round((knownCount / seenCount) * 100)
                        : 0;
                      return (
                        <div className="topic-progress" key={topic}>
                          <span>{topic}</span>
                          <div
                            className="track"
                            role="progressbar"
                            aria-label={`${topic} recall rate`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                          >
                            <div
                              className="track-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <small>
                            {seenCount ? `${pct}%` : "Not studied"}
                          </small>
                        </div>
                      );
                    },
                  )
                ) : (
                  <p className="muted">
                    Approve a few cards to start tracking your understanding.
                  </p>
                )}
              </section>
            </>
          )}

          {tab === "Review queue" && (
            <>
              <div className="queue-info">
                <ShieldCheck size={20} aria-hidden="true" />
                <div>
                  <strong>
                    {pending.length} drafts awaiting your review
                  </strong>
                  <p>
                    Drafts are created directly from source sentences. No
                    external facts or AI explanations are added.
                  </p>
                </div>
              </div>

              {pending.length ? (
                pending.map((card) => {
                  const src = sourceById.get(card.source);
                  return (
                    <section className="review-card" key={card.id}>
                      <div className="review-source">
                        <span className="eyebrow">
                          ORIGINAL SOURCE · {src?.name ?? "Unknown source"}
                        </span>
                        <blockquote>{card.excerpt}</blockquote>
                        <span className="tag">SOURCE FACT</span>
                        {renderSafeExternalLink(src?.url, "Open source URL")}
                      </div>
                      <div className="review-draft">
                        <div className="section-title">
                          <span className="eyebrow">DRAFT FLASHCARD</span>
                          <span className="tag">NEEDS YOUR APPROVAL</span>
                        </div>
                        <h3>{card.question}</h3>
                        <p>{card.answer}</p>
                        <span className="topic">{card.tag}</span>
                        <div className="actions">
                          <button
                            type="button"
                            className="primary"
                            onClick={() =>
                              updateCard({ ...card, status: "approved" })
                            }
                          >
                            <Check size={16} aria-hidden="true" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEdit({ ...card });
                              setMerge("");
                            }}
                          >
                            Edit / merge
                          </button>
                          <button
                            type="button"
                            className="discard"
                            onClick={() =>
                              updateCard({ ...card, status: "discarded" })
                            }
                          >
                            Discard
                          </button>
                        </div>
                      </div>
                    </section>
                  );
                })
              ) : (
                <div className="panel empty">
                  <CheckCheck size={32} aria-hidden="true" />
                  <h2>All caught up.</h2>
                  <p>Add notes to create your next batch of draft cards.</p>
                  <button type="button" onClick={() => setAdd(true)}>
                    Add a source
                  </button>
                </div>
              )}

              {data.cards.some((card) => card.status === "discarded") && (
                <button
                  type="button"
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      cards: prev.cards.map((card) =>
                        card.status === "discarded"
                          ? { ...card, status: "pending" }
                          : card,
                      ),
                    }))
                  }
                >
                  <RotateCcw size={15} aria-hidden="true" /> Restore discarded
                  drafts
                </button>
              )}
            </>
          )}

          {(tab === "Library" ||
            tab === "Flashcards" ||
            tab === "Quick quiz") && (
            <>
              <div className="filters">
                <div className="search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    placeholder="Search your approved knowledge…"
                    aria-label="Search library"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setFocus(0);
                      setFlipped(false);
                      setRevealed(false);
                    }}
                  />
                </div>
                <select
                  aria-label="Filter topic"
                  value={tag}
                  onChange={(event) => {
                    setTag(event.target.value);
                    setFocus(0);
                    setFlipped(false);
                    setRevealed(false);
                  }}
                >
                  <option>All topics</option>
                  {Array.from(new Set(approved.map((card) => card.tag))).map(
                    (topic) => (
                      <option key={topic}>{topic}</option>
                    ),
                  )}
                </select>
              </div>

              {!filtered.length ? (
                <div className="panel empty">
                  <Layers size={32} aria-hidden="true" />
                  <h2>
                    {approved.length
                      ? "No matching cards."
                      : "Your library starts with a review."}
                  </h2>
                  <p>
                    {approved.length
                      ? "Try a different search or topic."
                      : "Approve draft cards before starting a study session."}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo("Review queue")}
                  >
                    Open review queue
                  </button>
                </div>
              ) : tab === "Library" ? (
                <div className="library-grid">
                  {filtered.map((card) => (
                    <button
                      type="button"
                      className="library-card"
                      key={card.id}
                      onClick={() => setDetail(card)}
                    >
                      <span className="topic">{card.tag}</span>
                      <h3>{card.question}</h3>
                      <p>{card.answer}</p>
                      <small>
                        <FileText size={13} aria-hidden="true" />
                        {sourceById.get(card.source)?.name ?? "Unknown source"}
                      </small>
                      <span className="view">
                        View source &amp; concept{" "}
                        <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                current && (
                  <div className="study-wrap">
                    <div className="section-title">
                      <span className="eyebrow">
                        {tab === "Quick quiz"
                          ? "SHORT ANSWER · SELF-ASSESSMENT"
                          : "FOCUSED STUDY SESSION"}
                      </span>
                      <span>
                        {(focus % filtered.length) + 1} / {filtered.length}
                      </span>
                    </div>

                    <div className="study-card">
                      <span className="topic">{current.tag}</span>
                      <h2>{current.question}</h2>

                      {tab === "Quick quiz" ? (
                        <>
                          <textarea
                            placeholder="Write what you remember…"
                            aria-label="Your answer"
                            value={response}
                            onChange={(event) => setResponse(event.target.value)}
                          />
                          {!revealed ? (
                            <button
                              type="button"
                              className="primary"
                              onClick={() => setRevealed(true)}
                            >
                              Compare with source{" "}
                              <ArrowRight size={16} aria-hidden="true" />
                            </button>
                          ) : (
                            <div className="answer">
                              <span className="eyebrow">
                                SOURCE-BASED ANSWER
                              </span>
                              <p>{current.answer}</p>
                              <blockquote>{current.excerpt}</blockquote>
                              <p className="muted">
                                Compare your answer yourself, then rate your
                                recall below.
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {flipped ? (
                            <div className="answer">
                              <p>{current.answer}</p>
                              <span className="eyebrow">ORIGINAL EXCERPT</span>
                              <blockquote>{current.excerpt}</blockquote>
                            </div>
                          ) : (
                            <p className="muted">
                              Take a moment to recall the answer before turning
                              the card.
                            </p>
                          )}
                          <button
                            type="button"
                            className="primary"
                            onClick={() => setFlipped(!flipped)}
                          >
                            <RotateCcw size={16} aria-hidden="true" />
                            {flipped ? "Show question" : "Reveal answer"}
                          </button>
                        </>
                      )}
                    </div>

                    {(flipped || revealed) && (
                      <div className="rating">
                        <span>How did you do?</span>
                        <button
                          type="button"
                          onClick={() => rateCurrentCard(false)}
                        >
                          Need another look
                        </button>
                        <button
                          type="button"
                          className="primary"
                          onClick={() => rateCurrentCard(true)}
                        >
                          Got it <Check size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    <p className="study-foot">
                      Only approved cards appear here. Your progress saves
                      automatically.
                    </p>
                  </div>
                )
              )}
            </>
          )}

          {tab === "Sources" && (
            <div className="sources">
              {!data.sources.length ? (
                <div className="panel empty">
                  <FileText size={32} aria-hidden="true" />
                  <h2>Start with something worth learning.</h2>
                  <p>Add your notes as text or upload a .txt or .md file.</p>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => setAdd(true)}
                  >
                    Add notes
                  </button>
                </div>
              ) : (
                data.sources.map((src) => (
                  <details className="panel" key={src.id}>
                    <summary>
                      <FileText size={20} aria-hidden="true" />
                      <strong>{src.name}</strong>
                      <span>
                        {
                          data.cards.filter((card) => card.source === src.id)
                            .length
                        }{" "}
                        drafts
                      </span>
                    </summary>
                    {renderSafeExternalLink(src.url, src.url)}
                    <div className="source-text">{src.text}</div>
                  </details>
                ))
              )}
            </div>
          )}

          <footer>
            <span>
              <Terminal size={14} aria-hidden="true" /> Linux Lab
            </span>
            <span>Your notes. Your knowledge. Verified by you.</span>
            <span>Made by Jason</span>
          </footer>
        </main>
      </div>

      <input
        hidden
        type="file"
        ref={backupInput}
        accept=".json,application/json"
        aria-label="Restore backup JSON file"
        onChange={(event) => {
          void restoreBackup(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {add && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-source-title"
          >
            <div className="section-title">
              <h2 id="add-source-title">Add a source</h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setAdd(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <p className="muted">
              Paste notes you own or have permission to use. Each source
              sentence becomes a reviewable draft.
            </p>
            <label>
              Source title
              <input
                value={name}
                maxLength={MAX_SOURCE_NAME_LENGTH}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Linux networking notes"
              />
            </label>
            <label>
              Reference URL (optional, https:// or http://)
              <input
                type="url"
                value={sourceUrl}
                maxLength={MAX_SOURCE_URL_LENGTH}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://man7.org/linux/man-pages/"
              />
            </label>
            <label>
              Your notes
              <textarea
                rows={10}
                value={notes}
                maxLength={MAX_SOURCE_TEXT_LENGTH}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Paste notes here. One clear fact per sentence works best."
              />
            </label>
            <input
              hidden
              ref={fileInput}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              aria-label="Upload text or markdown notes"
              onChange={async (event) => {
                const uploaded = event.target.files?.[0];
                if (uploaded) {
                  if (uploaded.size > MAX_SOURCE_TEXT_LENGTH) {
                    setNotice("Choose a text file under 100 KB.");
                    return;
                  }
                  setNotes(await uploaded.text());
                  if (!name) setName(uploaded.name.slice(0, MAX_SOURCE_NAME_LENGTH));
                }
                event.target.value = "";
              }}
            />
            <div className="actions">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
              >
                <Upload size={16} aria-hidden="true" /> Upload text
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => importSource(name, notes, sourceUrl)}
              >
                Create draft cards <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
            <p className="fine">
              Source-only extraction · No AI model connected · Up to 100 drafts
              per source
            </p>
          </section>
        </div>
      )}

      {edit && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-draft-title"
          >
            <div className="section-title">
              <h2 id="edit-draft-title">Refine this draft</h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setEdit(null)}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <blockquote>{edit.excerpt}</blockquote>
            <label>
              Question
              <input
                value={edit.question}
                maxLength={MAX_CARD_TEXT_LENGTH}
                onChange={(event) =>
                  setEdit({ ...edit, question: event.target.value })
                }
              />
            </label>
            <label>
              Answer
              <textarea
                rows={4}
                value={edit.answer}
                maxLength={MAX_CARD_TEXT_LENGTH}
                onChange={(event) =>
                  setEdit({ ...edit, answer: event.target.value })
                }
              />
            </label>
            <label>
              Topic / tag
              <input
                value={edit.tag}
                maxLength={MAX_CARD_TAG_LENGTH}
                onChange={(event) =>
                  setEdit({ ...edit, tag: event.target.value })
                }
              />
            </label>
            <label>
              Merge another draft from this source
              <select
                value={merge}
                onChange={(event) => setMerge(event.target.value)}
              >
                <option value="">Keep as a single card</option>
                {pending
                  .filter(
                    (card) =>
                      card.id !== edit.id && card.source === edit.source,
                  )
                  .map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.question}
                    </option>
                  ))}
              </select>
            </label>
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={
                  !edit.question.trim() ||
                  !edit.answer.trim() ||
                  !edit.tag.trim()
                }
                onClick={() => {
                  const other = data.cards.find((card) => card.id === merge);
                  setData((prev) => ({
                    ...prev,
                    cards: prev.cards
                      .filter((card) => card.id !== merge)
                      .map((card) =>
                        card.id === edit.id
                          ? {
                              ...edit,
                              excerpt: other
                                ? `${edit.excerpt}\n\n${other.excerpt}`.slice(
                                    0,
                                    MAX_CARD_TEXT_LENGTH,
                                  )
                                : edit.excerpt,
                              answer: other
                                ? `${edit.answer}\n\n${other.answer}`.slice(
                                    0,
                                    MAX_CARD_TEXT_LENGTH,
                                  )
                                : edit.answer,
                            }
                          : card,
                      ),
                  }));
                  setEdit(null);
                }}
              >
                Save draft for review
              </button>
              <button type="button" onClick={() => setEdit(null)}>
                Cancel
              </button>
            </div>
          </section>
        </div>
      )}

      {detail && (
        <div className="overlay">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-card-title"
          >
            <div className="section-title">
              <span className="topic">{detail.tag}</span>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setDetail(null)}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <h2 id="detail-card-title">{detail.question}</h2>
            <p className="concept-answer">{detail.answer}</p>
            <span className="eyebrow">SOURCE FACT · ORIGINAL EXCERPT</span>
            <blockquote>{detail.excerpt}</blockquote>
            <p className="muted">
              {sourceById.get(detail.source)?.name ?? "Unknown source"}
            </p>
            {renderSafeExternalLink(
              sourceById.get(detail.source)?.url,
              "Open source URL",
            )}
            <div className="queue-info">
              <ShieldCheck aria-hidden="true" />
              <p>
                Approved by you. Any edited wording should remain supported by
                the source above.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                updateCard({ ...detail, status: "pending" });
                setDetail(null);
                navigateTo("Review queue");
              }}
            >
              Return to review for editing
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
