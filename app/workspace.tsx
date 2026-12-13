"use client";

import { useEffect, useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import PlatformWorkspace, { platformViews } from "./platform";
import { SpeechInput, SpeakButton } from "./speech";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Download,
  ExternalLink,
  FileCheck2,
  FlaskConical,
  Globe2,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Leaf,
  Menu,
  MessageSquareText,
  Search,
  Settings2,
  ShieldCheck,
  Sprout,
  Wallet,
  X,
  Activity,
  Layers3,
  ReceiptText,
  BriefcaseBusiness,
  LoaderCircle,
  GitBranch,
  Network,
  SlidersHorizontal,
  ShieldX,
  Boxes,
  History,
} from "lucide-react";

type RecordData = Record<string, unknown>;
type Scheme = {
  id: string;
  name: string;
  category: string;
  description?: string;
  summary?: string;
  jurisdiction?: string;
  source?: string;
  source_url?: string;
  official_url?: string;
  documents?: string[];
  eligibility?: unknown;
  [key: string]: unknown;
};
const navigation = [
  ["Overview", LayoutDashboard],
  ["Compute inspector", SlidersHorizontal],
  ["Knowledge DNA", Boxes],
  ["Knowledge health", GitBranch],
  ["Cache firewall", ShieldX],
  ["Compute commons", Network],
  ["Impact ledger", ReceiptText],
  ["Compute replay", History],
  ["Budget governance", Wallet],
  ["Community overview", HeartHandshake],
  ["Citizen workspace", MessageSquareText],
  ["Scheme explorer", BookOpen],
  ["Eligibility checker", CheckCheck],
  ["Knowledge library", Layers3],
  ["Benchmark lab", FlaskConical],
  ["Impact receipts", ReceiptText],
] as const;
const categories = [
  ["All schemes", Sprout],
  ["Education", GraduationCap],
  ["Employment", BriefcaseBusiness],
  ["Social welfare", HeartHandshake],
] as const;
const str = (value: unknown, fallback = "Unavailable"): string =>
  value == null
    ? fallback
    : typeof value === "object"
      ? JSON.stringify(value, null, 2)
      : String(value);
async function api(path: string, body?: unknown, method?: string) {
  const response = await fetch(`/api/${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(
      str(
        result.detail,
        `Service unavailable (${response.status}). Please check that the backend is running.`,
      ),
    );
  }
  return response.json();
}
function extract(data: unknown, key: string): unknown[] {
  return Array.isArray(data)
    ? data
    : data &&
        typeof data === "object" &&
        Array.isArray((data as RecordData)[key])
      ? ((data as RecordData)[key] as unknown[])
      : [];
}
function exportFile(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Workspace({
  initialView = "Overview",
}: {
  initialView?: string;
}) {
  const [view, setView] = useState(initialView);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [metrics, setMetrics] = useState<RecordData>({});
  const [knowledge, setKnowledge] = useState<unknown[]>([]);
  const [integrations, setIntegrations] = useState<RecordData>({});
  const [receipts, setReceipts] = useState<unknown[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState("en");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<RecordData | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All schemes");
  const [selected, setSelected] = useState<Scheme | null>(null);
  const [mobile, setMobile] = useState(false);
  const [result, setResult] = useState<RecordData | null>(null);
  const [notice, setNotice] = useState("");
  const [benchmark, setBenchmark] = useState<RecordData | null>(null);
  const [budget, setBudget] = useState<RecordData>({});
  const modalRef = useRef<HTMLElement>(null);
  const [eligibilityScheme, setEligibilityScheme] = useState("");
  useEffect(() => {
    if (!selected) return;
    const previous = document.activeElement as HTMLElement;
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
      if (event.key === "Tab") {
        const nodes = modalRef.current?.querySelectorAll<HTMLElement>(
          "button,a[href],input,select",
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [selected]);
  const navigate = (next: string) => {
    setView(next);
    setMobile(false);
    setError("");
    setResult(null);
    if (next === "Community overview") {
      setSearch("");
      setCategory("All schemes");
    }
  };
  useEffect(() => {
    Promise.allSettled([
      api("schemes"),
      api("metrics"),
      api("knowledge"),
      api("integrations"),
      api("receipts"),
      api("budget"),
    ]).then((results) => {
      const [s, m, k, i, r, b] = results;
      if (s.status === "fulfilled")
        setSchemes(extract(s.value, "schemes") as Scheme[]);
      else
        setError(
          "The local service is offline. Start the FastAPI backend to load schemes and record assistance.",
        );
      if (m.status === "fulfilled") setMetrics(m.value);
      if (k.status === "fulfilled") setKnowledge(extract(k.value, "atoms"));
      if (i.status === "fulfilled") setIntegrations(i.value);
      if (r.status === "fulfilled") setReceipts(extract(r.value, "receipts"));
      if (b.status === "fulfilled") setBudget(b.value);
      setLoading(false);
    });
  }, []);
  const filtered = schemes.filter(
    (s) =>
      (category === "All schemes" ||
        s.category
          .toLowerCase()
          .includes(category.toLowerCase().split(" ")[0])) &&
      `${s.name} ${s.description || s.summary || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setError("");
    try {
      setAnswer(await api("assist", { question, language }));
      // Hosted citizen requests do not have access to legacy operator metrics.
      // A reporting refresh must never turn successful guidance into an error.
      if (metrics) {
        const updatedMetrics = await api("metrics").catch(() => null);
        if (updatedMetrics) setMetrics(updatedMetrics);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const evaluate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      setResult(
        await api("eligibility", {
          scheme_id: f.get("scheme_id"),
          ...(f.get("age") ? { age: Number(f.get("age")) } : {}),
          ...(f.get("annual_income")
            ? { annual_income: Number(f.get("annual_income")) }
            : {}),
          ...(f.get("state") ? { state: f.get("state") } : {}),
          ...(f.get("occupation") ? { occupation: f.get("occupation") } : {}),
          ...(f.get("student") ? { student: f.get("student") === "yes" } : {}),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const metric = (keys: string[]) => {
    for (const key of keys) if (metrics[key] != null) return str(metrics[key]);
    return "—";
  };
  const isPlatform = (platformViews as readonly string[]).includes(view);
  const statusNote = (
    <div className="demo-note">
      <span className="status-dot amber" /> LOCAL DEMONSTRATION{" "}
      <span>Source-linked sample data · No paid AI requests</span>
    </div>
  );
  const schemeList = (limit?: number) => (
    <div className="scheme-grid">
      {filtered.slice(0, limit).map((scheme, index) => (
        <button
          className="scheme-card"
          key={scheme.id}
          onClick={() => setSelected(scheme)}
        >
          <div className="scheme-card-top">
            <span className={`scheme-icon color-${index % 3}`}>
              {scheme.category?.toLowerCase().includes("education") ? (
                <GraduationCap size={23} />
              ) : scheme.category?.toLowerCase().includes("employment") ? (
                <BriefcaseBusiness size={23} />
              ) : (
                <HeartHandshake size={23} />
              )}
            </span>
            <span className="mini-tag">{scheme.jurisdiction || "India"}</span>
          </div>
          <span className="eyebrow muted">{scheme.category}</span>
          <h3>{scheme.name}</h3>
          <p>{scheme.description || scheme.summary}</p>
          <div className="scheme-card-foot">
            <span>
              <FileCheck2 size={13} /> Source-linked sample
            </span>
            <ArrowUpRight size={17} />
          </div>
        </button>
      ))}
    </div>
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className={`sidebar ${mobile ? "is-open" : ""}`}>
        <Link href="/" className="brand">
          <span className="brand-mark">
            <Sprout size={25} />
          </span>
          <span>
            JANASHARE<span className="brand-ai"> AI</span>
            <small>COLLECTIVE COMPUTE INFRASTRUCTURE</small>
          </span>
        </Link>
        <button
          className="workspace-switch"
          onClick={() => navigate("Settings")}
        >
          <span className="workspace-avatar">J</span>
          <span>
            Community workspace<small>Local demonstration</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <div className="nav-caption">INFRASTRUCTURE & APPLICATIONS</div>
        <nav aria-label="Main navigation">
          {navigation.map(([name, Icon]) => (
            <button
              key={name}
              aria-label={name}
              className={`nav-item ${view === name ? "active" : ""}`}
              onClick={() => navigate(name)}
            >
              <Icon size={18} />
              {name}
              {name === "Benchmark lab" && <span className="nav-new">LAB</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="collective-card">
            <span className="small-leaf">
              <Leaf size={19} />
            </span>
            <h4>
              Generate once.
              <br />
              Serve more.
            </h4>
            <p>Every answer shared makes public knowledge go further.</p>
            <button onClick={() => navigate("About & methodology")}>
              Our approach <ArrowUpRight size={14} />
            </button>
          </div>
          <button
            className={`nav-item ${view === "Settings" ? "active" : ""}`}
            onClick={() => navigate("Settings")}
          >
            <Settings2 size={18} />
            Settings & privacy
          </button>
          <button
            className="nav-item"
            onClick={() => navigate("About & methodology")}
          >
            <CircleHelp size={18} />
            Help & methodology
          </button>
          <div className="profile">
            <span className="profile-avatar">CW</span>
            <span>
              Community workspace<small>Local administrator</small>
            </span>
            <span className="status-dot" />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-toggle icon-button"
              aria-label="Toggle navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{view}</strong>
          </div>
          <div className="topbar-right">
            <span className="privacy-label">
              <ShieldCheck size={14} /> Privacy by design
            </span>
            <button
              className="language-button"
              onClick={() => {
                setLanguage(language === "en" ? "ta" : "en");
                if (language === "en")
                  setNotice(
                    "Tamil support is partial: the welcome message and assistance introduction are translated. Scheme details and most controls remain in English.",
                  );
              }}
            >
              <Globe2 size={15} />
              {language === "en" ? "English" : "தமிழ்"}
              <ChevronDown size={12} />
            </button>
            <span className="top-avatar">J</span>
          </div>
        </header>
        <main id="main">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                JANASHARE AI 2.0 · COLLECTIVE COMPUTE INFRASTRUCTURE
              </div>
              <h1>
                {view === "Overview"
                  ? "Collective intelligence, under control."
                  : view === "Community overview"
                    ? language === "ta"
                      ? "ஒன்றாக, மேலும் பலருக்கு உதவுவோம்."
                      : "A little intelligence. A larger impact."
                    : view}
              </h1>
              <p>
                {view === "Community overview"
                  ? "Your community’s gateway to welfare, opportunity, and reliable answers."
                  : "Generate once. Verify continuously. Reuse responsibly. Serve more."}
              </p>
            </div>
            {view === "Community overview" ? (
              <button
                className="button secondary"
                onClick={() => exportFile(metrics, "janashare-impact.json")}
              >
                <Download size={15} />
                Export report
              </button>
            ) : view === "Overview" ? (
              <Link className="text-button" href="/welcome">
                View public site
                <ArrowUpRight size={15} />
              </Link>
            ) : (
              <button
                className="text-button"
                onClick={() => navigate("Overview")}
              >
                Back to overview <ArrowUpRight size={15} />
              </button>
            )}
          </div>
          {!isPlatform && statusNote}
          {!isPlatform && error && (
            <div className="error-box" role="alert">
              {error}
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="notice-box" role="status">
              {notice}
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {isPlatform && (
            <PlatformWorkspace view={view} onNavigate={navigate} />
          )}
          {(view === "Community overview" || view === "Citizen workspace") && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <span className="hero-eyebrow">
                    <span className="status-dot" /> KNOWLEDGE THAT WORKS FOR
                    EVERYONE
                  </span>
                  <h2>
                    {language === "ta" ? (
                      "உங்கள் அடுத்த வாய்ப்பு, ஒரு கேள்வியில்."
                    ) : (
                      <>
                        Your next opportunity
                        <br />
                        starts with a question.
                      </>
                    )}
                  </h2>
                  <p>
                    {language === "ta"
                      ? "நலத்திட்டங்கள், கல்வி உதவித்தொகைகள் மற்றும் பொதுச் சேவைகளை அறியுங்கள்."
                      : "Find welfare schemes, scholarships, and public services. Clear guidance, grounded in official sources."}
                  </p>
                  <form className="question-form" onSubmit={ask}>
                    <label className="sr-only" htmlFor="question">
                      Ask a welfare question
                    </label>
                    <Search size={19} />
                    <input
                      id="question"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder={
                        language === "ta"
                          ? "கல்வி உதவித்தொகைகளை எவ்வாறு பெறுவது?"
                          : "What support is available for my education?"
                      }
                      maxLength={2000}
                      required
                    />
                    <SpeechInput
                      language={language}
                      onText={setQuestion}
                      onNotice={setNotice}
                    />
                    <button
                      className="ask-button"
                      disabled={busy}
                      aria-label="Ask question"
                    >
                      {busy ? (
                        <LoaderCircle className="spin" size={17} />
                      ) : (
                        <ArrowRight size={18} />
                      )}
                    </button>
                  </form>
                  <div className="suggestions">
                    <span>Try asking</span>
                    {[
                      "Scholarships for students",
                      "Employment support",
                      "Required documents",
                    ].map((q) => (
                      <button key={q} onClick={() => setQuestion(q)}>
                        {q}
                        <ArrowUpRight size={11} />
                      </button>
                    ))}
                  </div>
                  <div className="hero-trust">
                    <ShieldCheck size={14} />
                    <span>No identity documents needed.</span>
                    <span className="separator-dot">·</span>
                    <span>Your personal details stay yours.</span>
                  </div>
                </div>
                <div
                  className="knowledge-art"
                  aria-label="One public knowledge source connects to many individual opportunities"
                >
                  <div className="art-ring ring-one" />
                  <div className="art-ring ring-two" />
                  <div className="art-ring ring-three" />
                  <div className="art-line line-one" />
                  <div className="art-line line-two" />
                  <div className="art-line line-three" />
                  <div className="art-line line-four" />
                  <span className="art-node node-one">
                    <GraduationCap size={23} />
                  </span>
                  <span className="art-node node-two">
                    <BookOpen size={20} />
                  </span>
                  <span className="art-node node-three">
                    <BriefcaseBusiness size={22} />
                  </span>
                  <span className="art-node node-four">
                    <HeartHandshake size={22} />
                  </span>
                  <div className="art-center">
                    <Sprout size={40} />
                  </div>
                  <div className="art-caption">
                    One question.
                    <br />
                    <strong>A thousand possibilities.</strong>
                  </div>
                  <span className="art-star star-one">+</span>
                  <span className="art-star star-two">+</span>
                </div>
              </section>
              {answer && (
                <section className="content-panel answer-panel">
                  <div className="section-heading">
                    <h2>Your guidance</h2>
                    <span className="mini-tag">
                      {str(answer.provider, "Local knowledge")}
                    </span>
                  </div>
                  <CitizenAnswer data={answer} />
                  <SpeakButton text={str(answer.answer)} language={language} />
                </section>
              )}
            </>
          )}
          {view === "Community overview" && (
            <>
              <section
                className="metrics-row"
                aria-label="Actual local activity"
              >
                <Metric
                  icon={<MessageSquareText size={17} />}
                  label="Assistance sessions"
                  value={metric([
                    "total_sessions",
                    "total_assistance_sessions",
                    "assistance_sessions",
                  ])}
                  note="Completed in this workspace"
                />
                <Metric
                  icon={<Layers3 size={17} />}
                  label="Public knowledge atoms"
                  value={knowledge.length ? String(knowledge.length) : "—"}
                  note="Reusable, source-linked information"
                />
                <Metric
                  icon={<Wallet size={17} />}
                  label="Measured AI expenditure"
                  value={
                    metrics.total_cost != null
                      ? `$${Number(metrics.total_cost).toFixed(4)}`
                      : "—"
                  }
                  note="No provider usage recorded"
                />
                <Metric
                  icon={<Sprout size={17} />}
                  label="Verified AI savings"
                  value="—"
                  note="Awaiting comparable provider data"
                />
              </section>
              <section className="scheme-section">
                <div className="section-heading">
                  <div>
                    <h2>Discover support that matters</h2>
                    <p>
                      A starting point for education, livelihoods, and everyday
                      wellbeing.
                    </p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => navigate("Scheme explorer")}
                  >
                    Explore all schemes <ArrowRight size={15} />
                  </button>
                </div>
                <div className="category-tabs">
                  {categories.map(([name, Icon]) => (
                    <button
                      key={name}
                      className={category === name ? "selected" : ""}
                      onClick={() => setCategory(name)}
                    >
                      <Icon size={15} />
                      {name}
                    </button>
                  ))}
                </div>
                {loading ? (
                  <div className="skeleton" />
                ) : schemes.length ? (
                  schemeList(3)
                ) : (
                  <Empty
                    title="Your knowledge library is waiting"
                    detail="Start the local backend to explore the source-linked demonstration schemes."
                  />
                )}
              </section>
              <section className="bottom-grid">
                <div className="how-panel">
                  <span className="eyebrow muted">
                    THE COLLECTIVE ADVANTAGE
                  </span>
                  <h2>Public knowledge, thoughtfully reused.</h2>
                  <p>
                    We separate shared information from personal circumstances.
                    Useful answers go further. Your private details don’t.
                  </p>
                  <div className="flow">
                    <span>
                      <BookOpen size={17} />
                      Official sources
                    </span>
                    <ChevronRight size={15} />
                    <span>
                      <Layers3 size={17} />
                      Shared knowledge
                    </span>
                    <ChevronRight size={15} />
                    <span>
                      <HeartHandshake size={17} />
                      Personal guidance
                    </span>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => navigate("About & methodology")}
                  >
                    See how it works <ArrowUpRight size={14} />
                  </button>
                </div>
                <div className="integration-panel">
                  <div className="section-heading">
                    <span className="integration-logo">
                      <Activity size={20} />
                      prune
                    </span>
                    <span className="offline-status">Not connected</span>
                  </div>
                  <h3>Efficiency you can account for.</h3>
                  <p>
                    Real optimization. Transparent receipts. Connect Prune to
                    measure the difference.
                  </p>
                  <button
                    className="text-button"
                    onClick={() => navigate("Settings")}
                  >
                    View integration status <ArrowRight size={14} />
                  </button>
                </div>
              </section>
            </>
          )}
          {view === "Scheme explorer" && (
            <section>
              <div className="filter-bar">
                <div className="search-box">
                  <Search size={18} />
                  <input
                    aria-label="Search schemes"
                    placeholder="Search by scheme, benefit, or keyword…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  aria-label="Scheme category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map(([name]) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </div>
              {filtered.length ? (
                schemeList()
              ) : (
                <Empty
                  title="No schemes found"
                  detail="Try another keyword or category."
                />
              )}
            </section>
          )}
          {view === "Eligibility checker" && (
            <div className="two-column">
              <section className="content-panel">
                <span className="eyebrow muted">A CLEARER FIRST STEP</span>
                <h2>Check the documented criteria</h2>
                <p>
                  You can leave fields blank. We’ll tell you what information is
                  missing. This preliminary check is not an official
                  determination.
                </p>
                <form className="standard-form" onSubmit={evaluate}>
                  <label>
                    Choose a scheme
                    <select
                      name="scheme_id"
                      required
                      value={eligibilityScheme}
                      onChange={(e) => setEligibilityScheme(e.target.value)}
                    >
                      <option value="">Select a scheme</option>
                      {schemes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {eligibilityScheme === "pm-kisan" && (
                    <label>
                      Occupation
                      <select name="occupation">
                        <option value="">Not specified</option>
                        <option value="farmer">Farmer</option>
                        <option value="other">Other occupation</option>
                      </select>
                    </label>
                  )}
                  {eligibilityScheme === "pudhumai-penn" && (
                    <label>
                      State of residence
                      <select name="state">
                        <option value="">Not specified</option>
                        <option>Tamil Nadu</option>
                        <option>Other</option>
                      </select>
                    </label>
                  )}
                  {["nsp", "pudhumai-penn"].includes(eligibilityScheme) && (
                    <label>
                      Are you currently a student?
                      <select name="student">
                        <option value="">Not specified</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </label>
                  )}
                  <button
                    className="button primary"
                    disabled={busy || !schemes.length}
                  >
                    {busy ? "Checking…" : "Check my eligibility"}
                    <ArrowRight size={16} />
                  </button>
                </form>
              </section>
              <section className="content-panel">
                {result ? (
                  <>
                    <h2>Preliminary result</h2>
                    <Structured data={result} />
                  </>
                ) : (
                  <Empty
                    title="Understanding comes first"
                    detail="Your result will explain matched criteria, conditions not met, and any missing information. No Aadhaar or identity documents required."
                  />
                )}
              </section>
            </div>
          )}
          {view === "Knowledge library" && (
            <section className="content-panel">
              <div className="section-heading">
                <div>
                  <h2>Knowledge with a source</h2>
                  <p>
                    Public facts are reusable. Personal citizen context is never
                    added to this library.
                  </p>
                </div>
                <span className="mini-tag">{knowledge.length} atoms</span>
              </div>
              <div
                className="data-table"
                tabIndex={0}
                role="region"
                aria-label="Scrollable records table"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Knowledge atom</th>
                      <th>Category</th>
                      <th>Verification</th>
                      <th>Version</th>
                    </tr>
                  </thead>
                  <tbody>
                    {knowledge.map((item, i) => {
                      const a = item as RecordData;
                      return (
                        <tr key={i}>
                          <td>
                            <strong>
                              {str(a.canonical_content || a.content || a.id)}
                            </strong>
                            <small>
                              {str(a.scheme_id, "Public knowledge")}
                            </small>
                          </td>
                          <td>{str(a.category)}</td>
                          <td>
                            <span className="mini-tag">
                              {str(a.verification_status, "Demonstration")}
                            </span>
                          </td>
                          <td>{str(a.document_version || a.version, "1")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!knowledge.length && (
                  <Empty
                    title="No knowledge loaded"
                    detail="Connect the backend to inspect the sample library."
                  />
                )}
              </div>
            </section>
          )}
          {view === "Benchmark lab" && (
            <>
              <div className="two-column">
                <section className="content-panel">
                  <span className="eyebrow muted">
                    EVIDENCE OVER ASSUMPTIONS
                  </span>
                  <h2>Compare the same workload.</h2>
                  <p>
                    Evaluate the local pipeline now. Paid provider comparisons
                    require configuration and explicit approval. Missing cost
                    and latency measurements stay unavailable.
                  </p>
                  <form
                    className="standard-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setBusy(true);
                      try {
                        setBenchmark(
                          await api("benchmarks", {
                            limit: Number(
                              new FormData(e.currentTarget).get("limit"),
                            ),
                            confirm_paid: false,
                          }),
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <label>
                      Evaluation sample
                      <select name="limit">
                        <option value="10">10 synthetic cases</option>
                        <option value="25">25 synthetic cases</option>
                        <option value="100">100 synthetic cases</option>
                      </select>
                    </label>
                    <div className="info-strip">
                      <ShieldCheck size={19} />
                      <span>Local evaluation only. No paid API calls.</span>
                    </div>
                    <button className="button primary" disabled={busy}>
                      {busy ? "Evaluating…" : "Run local evaluation"}
                      <FlaskConical size={16} />
                    </button>
                  </form>
                </section>
                <section className="content-panel">
                  <h2>Workload composition</h2>
                  {[
                    ["Identical questions", 250],
                    ["Semantically similar", 250],
                    ["Unique questions", 300],
                    ["Personalized eligibility", 150],
                    ["Privacy & freshness", 50],
                  ].map(([label, count]) => (
                    <div className="workload-row" key={label}>
                      <span>{label}</span>
                      <strong>{count}</strong>
                    </div>
                  ))}
                  <button
                    className="text-button"
                    onClick={async () => {
                      try {
                        exportFile(
                          await api("benchmarks/dataset?limit=1000"),
                          "janashare-benchmark-dataset.json",
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Download synthetic dataset <Download size={14} />
                  </button>
                </section>
              </div>
              {benchmark && (
                <section className="content-panel result-section">
                  <div className="section-heading">
                    <h2>Local evaluation results</h2>
                    <button
                      className="button secondary"
                      onClick={() =>
                        exportFile(benchmark, "benchmark-results.json")
                      }
                    >
                      <Download size={15} />
                      Export JSON
                    </button>
                  </div>
                  <Structured data={benchmark} />
                </section>
              )}
            </>
          )}
          {view === "Impact receipts" && (
            <section className="content-panel">
              <div className="section-heading">
                <h2>An evidence trail for every claim</h2>
                <button
                  className="button secondary"
                  onClick={() => exportFile(receipts, "impact-receipts.json")}
                >
                  <Download size={15} />
                  Export
                </button>
              </div>
              {receipts.length ? (
                receipts.map((r, i) => (
                  <Structured key={i} data={r as RecordData} />
                ))
              ) : (
                <Empty
                  title="No provider receipts yet"
                  detail="Provider metadata and optimization receipts appear here after genuine AI requests. Local knowledge reuse is not reported as Prune savings."
                />
              )}
            </section>
          )}
          {view === "Settings" && (
            <div className="two-column">
              <section className="content-panel">
                <h2>Integration health</h2>
                <p>
                  Credentials are configured on the server. They are never
                  exposed in the browser.
                </p>
                <Structured data={integrations} />
                <div className="info-strip">
                  <Activity size={19} />
                  <span>
                    Citizen assistance uses source-linked local knowledge.
                    Optional paid model evaluations require server credentials
                    and explicit authorization.
                  </span>
                </div>
                <h3>Privacy controls</h3>
                <p>
                  Delete local assistance records. Public scheme information is
                  retained.
                </p>
                {budget.currency ? (
                  <button
                    className="button secondary"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Delete all local demonstration assistance sessions?",
                        )
                      )
                        return;
                      try {
                        await api("sessions", undefined, "DELETE");
                        setNotice("Local assistance records deleted.");
                        setMetrics(await api("metrics"));
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Delete local sessions
                  </button>
                ) : (
                  <p>
                    Legacy history administration is local-only. Hosted
                    organization records are protected by workspace
                    authorization.
                  </p>
                )}
              </section>
              <section className="content-panel">
                <h2>Workspace budget</h2>
                <p>
                  Save a local budget policy for future integration. Paid
                  execution is disabled in this build.
                </p>
                {budget.currency ? (
                  <form
                    className="standard-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      try {
                        const saved = await api(
                          "budget",
                          {
                            ...budget,
                            monthly_budget: Number(form.get("limit")),
                            warning_threshold: 80,
                            request_limit: Number(form.get("requests")),
                          },
                          "PUT",
                        );
                        setBudget(saved);
                        setNotice("Budget policy saved.");
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    <label>
                      Monthly AI budget (₹)
                      <input
                        key={str(budget.monthly_budget, "unset")}
                        name="limit"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={Number(budget.monthly_budget ?? 1000)}
                        required
                      />
                    </label>
                    <label>
                      Request limit
                      <input
                        name="requests"
                        type="number"
                        min="1"
                        max="1000000"
                        defaultValue={Number(budget.request_limit ?? 1000)}
                        required
                      />
                    </label>
                    <button className="button primary">
                      Save budget policy
                      <Check size={16} />
                    </button>
                  </form>
                ) : (
                  <button
                    className="button primary"
                    onClick={() => navigate("Budget governance")}
                  >
                    Open organization budget governance
                    <ArrowRight size={15} />
                  </button>
                )}
              </section>
            </div>
          )}
          {view === "About & methodology" && (
            <section className="content-panel prose">
              <span className="eyebrow muted">
                ONE PERSON’S QUESTION. A THOUSAND PEOPLE’S BENEFIT.
              </span>
              <h2>
                Compute collectively.
                <br />
                Personalize individually.
              </h2>
              <p>
                JANASHARE AI helps communities discover public welfare
                information without repeating the same computation for every
                citizen. Public knowledge is stored as versioned, source-linked
                atoms. Personal circumstances are evaluated separately with
                deterministic rules.
              </p>
              <h3>How guidance is produced</h3>
              <ol>
                <li>Identify the relevant scheme and language.</li>
                <li>
                  Filter personal information and retrieve public knowledge.
                </li>
                <li>
                  Review source context; version and freshness utilities are
                  tested separately in this demonstration.
                </li>
                <li>
                  Evaluate documented criteria and explain missing information.
                </li>
                <li>
                  Record completed assistance and available provider evidence.
                </li>
              </ol>
              <h3>What our numbers mean</h3>
              <p>
                Assistance sessions are completed local requests. AI expenditure
                requires actual provider usage records. Verified savings require
                an equivalent measured direct-provider baseline. Additional
                capacity is an estimate, never a count of people already
                assisted.
              </p>
              <h3>Current demonstration limitations</h3>
              <p>
                This local version uses source-linked demonstration welfare
                records. Independently confirm current rules and application
                details on the official portal. Prune connectivity, hosted
                authentication, and production deployment require operator
                configuration. This is an independent service, not a government
                portal.
              </p>
              <a
                className="text-button"
                href="https://www.myscheme.gov.in/"
                target="_blank"
                rel="noreferrer"
              >
                Visit the official myScheme portal <ExternalLink size={15} />
              </a>
            </section>
          )}
          <footer className="footer">
            <span>
              <Sprout size={15} />
              Built for shared possibility.
            </span>
            <span>
              Independent civic technology · Not a government service{" "}
              <span className="footer-dot">·</span>
              <button onClick={() => navigate("About & methodology")}>
                Our methodology <ArrowUpRight size={12} />
              </button>
            </span>
          </footer>
        </main>
      </div>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            ref={modalRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scheme-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close scheme details"
              onClick={() => setSelected(null)}
              autoFocus
            >
              <X size={21} />
            </button>
            <span className="eyebrow muted">
              {selected.category} · SOURCE-LINKED DEMONSTRATION
            </span>
            <h2 id="scheme-title">{selected.name}</h2>
            <p>{selected.description || selected.summary}</p>
            <Structured
              data={Object.fromEntries(
                Object.entries(selected).filter(
                  ([key]) =>
                    ![
                      "name",
                      "description",
                      "summary",
                      "id",
                      "category",
                    ].includes(key),
                ),
              )}
            />
            <div className="modal-actions">
              <button
                className="button primary"
                onClick={() => {
                  setSelected(null);
                  navigate("Eligibility checker");
                }}
              >
                Check criteria
                <ArrowRight size={15} />
              </button>
              {(selected.source ||
                selected.source_url ||
                selected.official_url) && (
                <a
                  className="button secondary"
                  href={
                    selected.source ||
                    selected.source_url ||
                    selected.official_url
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Official source
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
            <p className="fine-print">
              Confirm current benefits and rules with the relevant official
              authority before applying.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
function Metric({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        {icon}
        {label}
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Sprout size={26} />
      </span>
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}
function RenderValue({ value }: { value: unknown }) {
  if (value == null)
    return <span className="value-unavailable">Not available</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (typeof value === "string" && /^https:\/\//.test(value))
    return (
      <a href={value} target="_blank" rel="noreferrer">
        Open reference <ExternalLink size={12} />
      </a>
    );
  if (Array.isArray(value))
    return value.length ? (
      <ul>
        {value.map((v, i) => (
          <li key={i}>
            <RenderValue value={v} />
          </li>
        ))}
      </ul>
    ) : (
      <span className="value-unavailable">None recorded</span>
    );
  if (typeof value === "object")
    return <Structured data={value as RecordData} />;
  return <p>{String(value)}</p>;
}
function Structured({ data }: { data: RecordData }) {
  return (
    <div className="structured">
      {Object.entries(data)
        .filter(
          ([key]) =>
            !["question", "raw_prompt", "schemes", "dataset"].includes(key),
        )
        .map(([key, value]) => (
          <div className="structured-row" key={key}>
            <span>{key.replaceAll("_", " ")}</span>
            <RenderValue value={value} />
          </div>
        ))}
    </div>
  );
}

function CitizenAnswer({ data }: { data: RecordData }) {
  const scheme = data.scheme as Scheme | undefined;
  return (
    <div className="citizen-answer">
      <p>{str(data.answer)}</p>
      {scheme && (
        <>
          <h3>{scheme.name}</h3>
          <p>{scheme.description}</p>
          <h4>Documents to prepare</h4>
          <ul>
            {scheme.documents?.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <h4>Next steps</h4>
          <ol>
            {(scheme.steps as string[] | undefined)?.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {scheme.source && (
            <a
              className="text-button"
              href={scheme.source}
              target="_blank"
              rel="noreferrer"
            >
              Read the official source <ExternalLink size={14} />
            </a>
          )}
        </>
      )}
      <div className="info-strip">
        <ShieldCheck size={18} />
        <span>
          Demonstration guidance. Confirm current requirements with the official
          authority. No AI provider called.
        </span>
      </div>
    </div>
  );
}
