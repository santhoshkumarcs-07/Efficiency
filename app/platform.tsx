"use client";

import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type FormEvent,
} from "react";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Check,
  CheckCheck,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  GitBranch,
  Globe2,
  Layers3,
  LoaderCircle,
  Network,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
  SlidersHorizontal,
  Sprout,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { SpeechInput, SpeakButton } from "./speech";
import { getWorkspaceCredential, setWorkspaceCredential } from "./credentials";

type Data = Record<string, unknown>;
type Atom = Data & {
  id: string;
  content: unknown;
  category: string;
  scheme_id: string;
  source_document_id: string;
  source_version: string | number;
  verification_status: string;
  status?: string;
  sharing: string;
  organization_id: string;
  source?: string;
  synthetic?: boolean;
  approved?: boolean;
};
type GraphNode = {
  id: string;
  label: string;
  type: string;
  status: string;
  source_document_id?: string;
};
type Graph = {
  nodes: GraphNode[];
  edges: { source: string; target: string }[];
};
type Document = Data & {
  id: string;
  title?: string;
  name?: string;
  content: unknown;
  synthetic?: boolean;
  version?: number;
  current_version?: number;
};
type Candidate = {
  id: string;
  path: string;
  required_components: string[];
  available_components: string[];
  missing_components: string[];
  estimated_cost_usd: number | null;
  estimated_latency_ms: number | null;
  source_valid: boolean;
  privacy_compatible: boolean;
  budget_compatible: boolean;
  feasible: boolean;
  rejection_reasons: string[];
  quality_evidence?: Data;
};
type Plan = {
  selected_plan: Candidate;
  selected_path: string;
  candidates: Candidate[];
  decomposition: {
    canonical_query: string;
    scheme_id: string | null;
    components: string[];
    intent: string;
    language: string;
  };
  reused_atom_ids: string[];
  firewall_checks: Data[];
  context_fingerprint: string;
  explanation: string;
  run_id?: string;
};
type Bootstrap = {
  organization: { id: string; name: string; role: string; mode?: string };
  organizations: { id: string; name: string }[];
  metrics: Data;
  atoms: Atom[];
  documents: Document[];
  graph: Graph;
  events: Data[];
  integrations: Data;
  budget: Data;
};
export { platformViews } from "./navigation";
const paths: Record<string, string> = {
  DETERMINISTIC_RESPONSE: "Deterministic response",
  VERIFIED_KNOWLEDGE_ASSEMBLY: "Verified knowledge assembly",
  PARTIAL_KNOWLEDGE_REUSE: "Partial knowledge reuse",
  PRUNE_LLM_GENERATION: "Prune generation",
  DIRECT_LLM_BASELINE: "Direct LLM baseline",
  CLARIFICATION_REQUIRED: "Clarification required",
  HUMAN_VERIFICATION_REQUIRED: "Human verification required",
};
const text = (value: unknown, fallback = "Unavailable"): string =>
  value == null
    ? fallback
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
const items = (value: unknown, key?: string): Data[] =>
  Array.isArray(value)
    ? (value as Data[])
    : key &&
        value &&
        typeof value === "object" &&
        Array.isArray((value as Data)[key])
      ? ((value as Data)[key] as Data[])
      : [];
const label = (value: string) =>
  value.replaceAll("_", " ").replaceAll("-", " ");
function save(data: unknown, name: string, csv = false) {
  const body = csv ? String(data) : JSON.stringify(data, null, 2);
  const url = URL.createObjectURL(
    new Blob([body], {
      type: csv ? "text/csv;charset=utf-8" : "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
class PlatformRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function platformApi(
  path: string,
  org: string,
  body?: unknown,
  method?: string,
): Promise<unknown> {
  const credential = getWorkspaceCredential();
  const response = await fetch(`/api/v2/${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      "X-Organization-ID": org,
      ...(credential ? { Authorization: `Bearer ${credential}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new PlatformRequestError(
      text(
        data.detail,
        `Request failed (${response.status}). Check your API server.`,
      ),
      response.status,
    );
  return data;
}

function decodeBootstrap(value: unknown, organizationId: string): Bootstrap {
  if (!value || typeof value !== "object")
    throw new Error("The platform returned an invalid response. Please retry.");
  const data = value as Bootstrap;
  if (
    !data.organization ||
    data.organization.id !== organizationId ||
    !Array.isArray(data.organizations) ||
    !Array.isArray(data.atoms) ||
    !Array.isArray(data.documents) ||
    !Array.isArray(data.events) ||
    !data.graph ||
    !Array.isArray(data.graph.nodes) ||
    !Array.isArray(data.graph.edges)
  )
    throw new Error(
      "The platform returned incomplete workspace data. Please retry.",
    );
  if (
    data.atoms.some(
      (a) =>
        !a ||
        typeof a.id !== "string" ||
        typeof a.category !== "string" ||
        typeof a.scheme_id !== "string" ||
        typeof a.sharing !== "string",
    ) ||
    data.graph.nodes.some(
      (n) =>
        !n ||
        typeof n.id !== "string" ||
        typeof n.type !== "string" ||
        typeof n.status !== "string",
    ) ||
    data.graph.edges.some(
      (e) => !e || typeof e.source !== "string" || typeof e.target !== "string",
    )
  )
    throw new Error(
      "Knowledge records did not match the expected schema. Please retry.",
    );
  return data;
}
export default function PlatformWorkspace({
  view,
  onNavigate,
}: {
  view: string;
  onNavigate: (view: string) => void;
}) {
  const [org, setOrg] = useState("org-community");
  const [data, setData] = useState<Bootstrap | null>(null);
  const [error, setError] = useState("");
  const [accessRequired, setAccessRequired] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [execution, setExecution] = useState<Data | null>(null);
  const [question, setQuestion] = useState(
    "What documents are needed for the community learning programme?",
  );
  const [language, setLanguage] = useState("en");
  const [jurisdiction, setJurisdiction] = useState("India");
  const [selectedNode, setSelectedNode] = useState("");
  const [selectedAtom, setSelectedAtom] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [commons, setCommons] = useState<Data>({});
  const [ledger, setLedger] = useState<Data>({});
  const [replay, setReplay] = useState<Data | null>(null);
  const [showReview, setShowReview] = useState(false);
  const requestSequence = useRef(0);
  const load = useCallback(
    async (withEvidence = false) => {
      const sequence = ++requestSequence.current;
      try {
        const response = await platformApi("bootstrap", org);
        if (sequence !== requestSequence.current) return;
        const next = decodeBootstrap(response, org);
        setData(next);
        setAccessRequired(false);
        setError("");
        if (!withEvidence) return;
        const results = await Promise.allSettled([
          platformApi("commons", org),
          platformApi("ledger", org),
        ]);
        if (sequence !== requestSequence.current) return;
        setCommons(
          results[0].status === "fulfilled" ? (results[0].value as Data) : {},
        );
        setLedger(
          results[1].status === "fulfilled" ? (results[1].value as Data) : {},
        );
      } catch (e) {
        if (sequence === requestSequence.current) {
          setData(null);
          setCommons({});
          setLedger({});
          setAccessRequired(
            e instanceof PlatformRequestError &&
              (e.status === 401 || e.status === 403),
          );
          setError((e as Error).message);
        }
      } finally {
        if (sequence === requestSequence.current) setLoading(false);
      }
    },
    [org],
  );
  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(() => {
      if (mounted) return load(true);
    });
    return () => {
      mounted = false;
      requestSequence.current += 1;
    };
  }, [load]);
  const action = async (key: string, task: () => Promise<void>) => {
    setPending(key);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending("");
    }
  };
  const inspect = (event?: FormEvent) => {
    event?.preventDefault();
    void action("inspect", async () => {
      const response = (await platformApi("inspect", org, {
        question,
        language,
        jurisdiction,
      })) as Plan;
      setPlan(response);
      setExecution(null);
      await load();
    });
  };
  const execute = () =>
    void action("execute", async () => {
      const response = (await platformApi("execute", org, {
        question,
        language,
        jurisdiction,
        paid_confirmation: false,
      })) as Data;
      setExecution(response);
      if (response.plan) setPlan(response.plan as Plan);
      await load(true);
    });
  const inspectExample = (value: string, lang = "en") => {
    setQuestion(value);
    setLanguage(lang);
    onNavigate("Compute inspector");
    setPlan(null);
    setExecution(null);
  };
  const mutate = (key: string, path: string, body: unknown, success: string) =>
    void action(key, async () => {
      await platformApi(path, org, body, path === "budget" ? "PUT" : undefined);
      setMessage(success);
      setPlan(null);
      setExecution(null);
      await load(true);
    });
  const atoms = data?.atoms || [];
  const metrics = data?.metrics || {};
  const events = data?.events || [];
  const activeAtom = atoms.find((atom) => atom.id === selectedAtom);
  const documents = data?.documents || [];
  const graph = data?.graph || { nodes: [], edges: [] };
  const activeNode = graph.nodes.find((node) => node.id === selectedNode);
  const syntheticDoc = documents.find(
    (doc) => doc.synthetic && doc.organization_id === org,
  );
  const entries = items(ledger, "entries");
  const summary = (ledger.summary || {}) as Data;
  const contributions = items(commons, "contributions");
  const getMetric = (name: string) => (data ? text(metrics[name], "0") : "—");
  const status = () => (
    <span className="v2-status">
      <span className="status-dot" />
      {accessRequired || data?.organization.mode === "signed_workspace"
        ? "HOSTED WORKBENCH"
        : "LOCAL WORKBENCH"}
      <span className="v2-status-separator">/</span> Synthetic fixtures ·
      Source-linked welfare samples
    </span>
  );
  const headerActions = (
    <div className="v2-toolbar">
      <label className="org-select">
        <span>ORGANIZATION</span>
        <select
          aria-label="Active organization"
          value={org}
          disabled={Boolean(pending) || loading}
          onChange={(e) => {
            requestSequence.current += 1;
            setData(null);
            setCommons({});
            setLedger({});
            setReplay(null);
            setSelectedNode("");
            setSelectedAtom(null);
            setShowReview(false);
            setLoading(true);
            setError("");
            setOrg(e.target.value);
            setPlan(null);
            setExecution(null);
          }}
        >
          {(
            data?.organizations || [
              { id: "org-community", name: "Community Service Centre" },
              { id: "org-learning", name: "Learning Access Network" },
            ]
          ).map((item) => (
            <option value={item.id} key={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="button secondary"
        onClick={() => {
          setLoading(true);
          setError("");
          void load();
        }}
        disabled={loading}
        aria-label="Refresh platform data"
      >
        <RefreshCw size={14} className={loading ? "spin" : ""} />
        <span>Refresh</span>
      </button>
    </div>
  );
  return (
    <div className="platform-workspace">
      <div className="v2-context-bar">
        {status()}
        {headerActions}
      </div>
      <details className="source-ingestion" open={accessRequired || undefined}>
        <summary>Connect to a hosted workspace</summary>
        <p>
          Use an expiring organization access token issued by your deployment
          administrator. Do not enter a Prune or other provider API key here.
          The token stays in browser memory and is cleared when the page
          reloads.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setWorkspaceCredential(String(form.get("credential") || ""));
            const nextOrg = String(form.get("organization") || "org-community");
            setPlan(null);
            setExecution(null);
            setCommons({});
            setLedger({});
            setError("");
            setLoading(true);
            if (nextOrg === org) {
              void load(true);
            } else {
              setData(null);
              setOrg(nextOrg);
            }
          }}
        >
          <label>
            Organization ID
            <input
              name="organization"
              defaultValue={org}
              maxLength={80}
              pattern="[a-zA-Z0-9_-]+"
              required
            />
          </label>
          <label>
            Workspace access token (not a Prune key)
            <input
              name="credential"
              type="password"
              autoComplete="off"
              required
              maxLength={4096}
            />
          </label>
          <button className="button secondary" disabled={Boolean(pending)}>
            Connect workspace
            <ShieldCheck size={15} />
          </button>
        </form>
      </details>
      {error && (
        <div className="error-box" role="alert">
          {error}
          <button
            aria-label="Dismiss platform error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {message && (
        <div className="notice-box" role="status">
          {message}
          <button
            aria-label="Dismiss platform notice"
            onClick={() => setMessage("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {loading && !data ? (
        <div className="v2-loading">
          <div className="skeleton" />
          <p>Loading your knowledge and execution records…</p>
        </div>
      ) : !data ? (
        <div className="v2-empty">
          <Network size={30} />
          <h2>
            {accessRequired
              ? "Connect to your organization workspace"
              : "Workspace data is temporarily unavailable"}
          </h2>
          <p>
            {accessRequired
              ? "Enter a valid organization access token in the form above. If your token expired or you do not have one, ask your deployment administrator to issue it. Public citizen guidance remains available."
              : "We could not load workspace data. Please retry, or contact your deployment administrator if the problem continues. Public citizen guidance remains available."}
          </p>
          <a className="button secondary" href="/citizen">
            Open citizen guidance
          </a>
          {!accessRequired && (
            <button
              className="button primary"
              onClick={() => {
                setLoading(true);
                setError("");
                void load();
              }}
            >
              Try again
              <RefreshCw size={15} />
            </button>
          )}
        </div>
      ) : null}

      {view === "Overview" && (
        <>
          <section className="v2-intro">
            <div className="v2-intro-copy">
              <div className="v2-kicker">
                <span className="v2-version">2.0</span>THE COLLECTIVE COMPUTE
                LAYER
              </div>
              <h2>
                Intelligence that
                <br />
                doesn’t start from zero.
              </h2>
              <p>
                Generate once. Verify continuously. Reuse responsibly.
                <br className="desktop-break" /> Give every organization a
                better starting point.
              </p>
              <div className="v2-hero-actions">
                <button
                  className="button primary"
                  onClick={() => onNavigate("Compute inspector")}
                >
                  Inspect a request
                  <ArrowRight size={16} />
                </button>
                <button
                  className="text-button"
                  onClick={() => onNavigate("Citizen workspace")}
                >
                  Open citizen workspace
                  <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="v2-evidence-note">
                <ShieldCheck size={14} />
                Correctness, privacy, and source validity come before reuse.
              </div>
            </div>
            <div
              className="compute-blueprint"
              aria-label="Request flows through context checks and verified knowledge into an execution plan"
            >
              <div className="blueprint-label">
                A SMALLER PATH TO A RELIABLE ANSWER
              </div>
              <div className="blueprint-request">
                <MessageIcon />
                <span>One public question</span>
                <span className="code-label">REQUEST</span>
              </div>
              <div className="blueprint-connector">
                <span />
                <ArrowDown size={14} />
                <span />
              </div>
              <div className="blueprint-checks">
                <div>
                  <ShieldCheck size={16} />
                  <span>Context firewall</span>
                  <Check size={13} />
                </div>
                <div>
                  <Layers3 size={16} />
                  <span>Verified knowledge</span>
                  <Check size={13} />
                </div>
                <div>
                  <Wallet size={16} />
                  <span>Budget constraints</span>
                  <Check size={13} />
                </div>
              </div>
              <div className="blueprint-connector">
                <span />
                <ArrowDown size={14} />
                <span />
              </div>
              <div className="blueprint-result">
                <span className="blueprint-result-icon">
                  <Zap size={19} />
                </span>
                <div>
                  Minimum necessary compute
                  <small>Seven strategies. One explainable decision.</small>
                </div>
              </div>
              <div className="blueprint-footer">
                <span>
                  <span className="status-dot" />
                  DETERMINISTIC FIRST
                </span>
                <span>AI WHEN JUSTIFIED</span>
              </div>
            </div>
          </section>
          <section
            className="v2-metrics"
            aria-label="Recorded infrastructure activity"
          >
            <Stat
              label="Knowledge atoms"
              value={getMetric("atoms")}
              sub="Scoped, versioned public facts"
              icon={<Boxes size={17} />}
            />
            <Stat
              label="Verified & reusable"
              value={getMetric("verified_atoms")}
              sub="Includes synthetic test fixtures"
              icon={<FileCheck2 size={17} />}
            />
            <Stat
              label="Zero-LLM executions"
              value={getMetric("zero_llm_requests")}
              sub="Completed application requests"
              icon={<Zap size={17} />}
            />
            <Stat
              label="Provider expenditure"
              value="—"
              sub="No verified billing records"
              icon={<Wallet size={17} />}
            />
          </section>
          <div className="v2-section-head">
            <div>
              <span className="eyebrow">THE SYSTEM AT A GLANCE</span>
              <h2>Make the computation visible.</h2>
            </div>
            <button
              className="text-button"
              onClick={() => onNavigate("Impact ledger")}
            >
              Explore the evidence
              <ArrowRight size={14} />
            </button>
          </div>
          <section className="v2-system-grid">
            <div className="v2-system-main">
              <div className="v2-panel-header">
                <span>
                  <GitBranch size={17} />
                  Knowledge health
                </span>
                <span className="subtle-label">LIVE DATABASE STATE</span>
              </div>
              <HealthMini atoms={atoms} graph={graph} />
              <div className="health-summary">
                <div>
                  <strong>{getMetric("verified_atoms")}</strong>
                  <span>Verified atoms</span>
                </div>
                <div>
                  <strong>{getMetric("stale_atoms")}</strong>
                  <span>Awaiting repair</span>
                </div>
                <div>
                  <strong>{documents.length}</strong>
                  <span>Versioned sources</span>
                </div>
              </div>
              <button
                className="text-button"
                onClick={() => onNavigate("Knowledge health")}
              >
                Inspect dependencies
                <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="v2-system-side">
              <div className="v2-panel-header">
                <span>
                  <Activity size={17} />
                  Provider readiness
                </span>
              </div>
              <ProviderRow
                name="Prune gateway"
                value={((data?.integrations?.prune || {}) as Data).status}
              />
              <ProviderRow
                name="Direct baseline"
                value={((data?.integrations?.direct || {}) as Data).status}
              />
              <div className="provider-note">
                <ShieldCheck size={16} />
                <p>
                  No hidden fallback. No simulated savings. Missing evidence
                  stays unavailable.
                </p>
              </div>
              <button
                className="text-button"
                onClick={() => onNavigate("Settings")}
              >
                Integration details
                <ArrowUpRight size={14} />
              </button>
            </div>
          </section>
          <section className="v2-scenarios">
            <div>
              <span className="eyebrow">TRY THE INFRASTRUCTURE</span>
              <h2>A decision you can inspect.</h2>
              <p>
                These scenarios use explicitly synthetic knowledge. They
                demonstrate the system, not government entitlement.
              </p>
            </div>
            <div className="scenario-list">
              <button
                onClick={() =>
                  inspectExample(
                    "What documents are needed for the community learning programme?",
                  )
                }
              >
                <span className="scenario-number">01</span>
                <span>
                  Reuse a verified public fact
                  <small>Watch the planner choose zero-LLM processing.</small>
                </span>
                <ArrowUpRight size={17} />
              </button>
              <button
                onClick={() =>
                  inspectExample(
                    "சமூக கற்றல் திட்டத்திற்கு தேவையான ஆவணங்கள் என்ன?",
                    "ta",
                  )
                }
              >
                <span className="scenario-number">02</span>
                <span>
                  The same knowledge, another language
                  <small>Canonical facts. Validated Tamil rendering.</small>
                </span>
                <ArrowUpRight size={17} />
              </button>
              <button onClick={() => onNavigate("Knowledge health")}>
                <span className="scenario-number">03</span>
                <span>
                  Change a source. Trace the impact.
                  <small>
                    Selective invalidation with a visible repair history.
                  </small>
                </span>
                <ArrowUpRight size={17} />
              </button>
            </div>
          </section>
          <ActivityList
            events={events.slice(0, 4)}
            title="Recent system activity"
          />
        </>
      )}

      {(view === "Compute inspector" || view === "Cache firewall") && (
        <>
          <section className="v2-request-panel">
            <div className="v2-section-head">
              <div>
                <span className="eyebrow">
                  {view === "Cache firewall"
                    ? "SIMILARITY IS ONLY THE BEGINNING"
                    : "THE MINIMUM COMPUTE PLANNER"}
                </span>
                <h2>
                  {view === "Cache firewall"
                    ? "Trust the context. Then reuse."
                    : "Every request has more than one path."}
                </h2>
                <p>
                  {view === "Cache firewall"
                    ? "Review source versions, organization boundaries, validity, and privacy before a fact is reused."
                    : "Inspect the alternatives before execution. No provider call is made by inspection."}
                </p>
              </div>
              <ShieldCheck size={25} />
            </div>
            <form onSubmit={inspect}>
              <label className="sr-only" htmlFor="inspect-question">
                Request to inspect
              </label>
              <div className="v2-request-input">
                <Search size={20} />
                <input
                  id="inspect-question"
                  value={question}
                  onChange={(e) => {
                    setQuestion(e.target.value);
                    setPlan(null);
                    setExecution(null);
                  }}
                  maxLength={2000}
                  minLength={3}
                  required
                />
                <SpeechInput
                  language={language}
                  onText={setQuestion}
                  onNotice={setMessage}
                />
              </div>
              <div className="v2-request-bottom">
                <div className="request-context-fields">
                  <label>
                    Jurisdiction
                    <select
                      aria-label="Inspector jurisdiction"
                      value={jurisdiction}
                      onChange={(e) => {
                        setJurisdiction(e.target.value);
                        setPlan(null);
                      }}
                    >
                      <option>India</option>
                      <option>Tamil Nadu</option>
                    </select>
                  </label>
                  <label>
                    Answer language
                    <select
                      aria-label="Inspector answer language"
                      value={language}
                      onChange={(e) => {
                        setLanguage(e.target.value);
                        setPlan(null);
                        setExecution(null);
                      }}
                    >
                      <option value="en">English</option>
                      <option value="ta">தமிழ்</option>
                      <option value="tanglish">Tanglish</option>
                    </select>
                  </label>
                </div>
                <button className="button primary" disabled={Boolean(pending)}>
                  {pending === "inspect" ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <SlidersHorizontal size={16} />
                  )}
                  Inspect request
                </button>
              </div>
            </form>
            <div className="v2-example-row">
              <span>SCENARIOS</span>
              <button
                onClick={() => {
                  setQuestion(
                    "What documents are needed for the community learning programme?",
                  );
                  setPlan(null);
                }}
              >
                Verified public knowledge
              </button>
              <button
                onClick={() => {
                  setQuestion("What scholarships are available?");
                  setPlan(null);
                }}
              >
                Unverified welfare source
              </button>
              <button
                onClick={() => {
                  setQuestion(
                    "Community learning programme documents and deadline",
                  );
                  setPlan(null);
                }}
              >
                Partial knowledge
              </button>
            </div>
          </section>
          {!plan ? (
            <div className="inspector-empty">
              <GitBranch size={31} />
              <h3>The reasoning is part of the result.</h3>
              <p>
                Run an inspection to see the request components, context checks,
                feasible strategies, and rejected alternatives.
              </p>
            </div>
          ) : (
            <div className="inspector-results">
              <section className="v2-plan-summary">
                <div>
                  <span className="eyebrow">SELECTED EXECUTION STRATEGY</span>
                  <h2>
                    {paths[plan.selected_path] || label(plan.selected_path)}
                  </h2>
                  <p>{plan.explanation}</p>
                  <div className="plan-proof">
                    <span>
                      <FileCheck2 size={14} />
                      {plan.reused_atom_ids.length} reusable atoms
                    </span>
                    <span>
                      <Globe2 size={14} />
                      {plan.decomposition.language}
                    </span>
                    <span>
                      <Wallet size={14} />
                      {plan.selected_plan.estimated_cost_usd == null
                        ? "Cost unavailable"
                        : `$${plan.selected_plan.estimated_cost_usd.toFixed(4)} estimated`}
                    </span>
                  </div>
                </div>
                <button
                  className="button primary"
                  onClick={execute}
                  disabled={Boolean(pending)}
                >
                  {pending === "execute" ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <Play size={15} />
                  )}
                  Execute safely
                </button>
              </section>
              <div className="decomposition-line">
                <span>CANONICAL INTENT</span>
                <code>{plan.decomposition.canonical_query}</code>
                <ArrowRight size={14} />
                <div>
                  {plan.decomposition.components.map((component) => (
                    <span className="component-chip" key={component}>
                      {component}
                    </span>
                  ))}
                </div>
              </div>
              {view === "Compute inspector" && (
                <section className="v2-table-panel">
                  <div className="v2-panel-header">
                    <span>
                      <GitBranch size={17} />
                      Candidate execution plans
                    </span>
                    <span className="subtle-label">
                      COST ESTIMATES ARE POLICY INPUTS
                    </span>
                  </div>
                  <div
                    className="v2-table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label="Scrollable records table"
                  >
                    <table className="v2-table">
                      <thead>
                        <tr>
                          <th>Strategy</th>
                          <th>Source</th>
                          <th>Privacy</th>
                          <th>Budget</th>
                          <th>Decision / reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.candidates.map((candidate) => (
                          <tr
                            key={candidate.id}
                            className={
                              candidate.id === plan.selected_plan.id
                                ? "chosen-plan"
                                : ""
                            }
                          >
                            <td>
                              <strong>{paths[candidate.path]}</strong>
                              {candidate.id === plan.selected_plan.id && (
                                <small>SELECTED</small>
                              )}
                            </td>
                            <td>
                              <Constraint valid={candidate.source_valid} />
                            </td>
                            <td>
                              <Constraint
                                valid={candidate.privacy_compatible}
                              />
                            </td>
                            <td>
                              <Constraint valid={candidate.budget_compatible} />
                            </td>
                            <td>
                              {candidate.feasible ? (
                                <span className="decision-pass">Feasible</span>
                              ) : (
                                <span className="decision-reject">
                                  {candidate.rejection_reasons
                                    .map(label)
                                    .join(" · ")}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              <section className="v2-table-panel firewall-results">
                <div className="v2-panel-header">
                  <span>
                    <ShieldCheck size={17} />
                    Cache firewall decisions
                  </span>
                  <span className="subtle-label">
                    CONTEXT, NOT WORD SIMILARITY
                  </span>
                </div>
                {plan.firewall_checks.length ? (
                  <div className="firewall-checks">
                    {plan.firewall_checks.map((check, index) => (
                      <div
                        key={text(check.atom_id, index.toString())}
                        className={`firewall-check ${check.allowed ? "accepted" : "rejected"}`}
                      >
                        {check.allowed ? (
                          <ShieldCheck size={18} />
                        ) : (
                          <ShieldX size={18} />
                        )}
                        <div>
                          <strong>
                            {text(check.atom_id, `Candidate ${index + 1}`)}
                          </strong>
                          <p>
                            {check.allowed
                              ? "Source, scope, validity, and factual context are compatible."
                              : Array.isArray(check.reasons)
                                ? check.reasons
                                    .map((r) => label(String(r)))
                                    .join(" · ")
                                : "Candidate is incompatible."}
                          </p>
                        </div>
                        <span>{check.allowed ? "Accepted" : "Rejected"}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="table-empty">
                    No candidate facts match this request. Missing facts are
                    never fabricated.
                  </p>
                )}
                <div className="fingerprint">
                  <span>CONTEXT FINGERPRINT</span>
                  <code>{plan.context_fingerprint}</code>
                </div>
              </section>
              {execution && (
                <ExecutionResult data={execution} language={language} />
              )}
            </div>
          )}
        </>
      )}

      {view === "Knowledge DNA" && (
        <>
          <SourceIngestion
            pending={pending}
            submit={(body) =>
              mutate(
                "ingest",
                "documents",
                body,
                "Source ingested as unverified, organization-private knowledge. Review it before reuse or sharing.",
              )
            }
          />
          <div className="v2-section-head">
            <div>
              <span className="eyebrow">COMPOSABLE PUBLIC KNOWLEDGE</span>
              <h2>Facts with a memory.</h2>
              <p>
                Inspect canonical content, provenance, sharing permissions, and
                verification state.
              </p>
            </div>
            <span className="v2-count">{atoms.length} atoms</span>
          </div>
          <div className="v2-search">
            <Search size={17} />
            <input
              aria-label="Search knowledge atoms"
              placeholder="Search facts, schemes, or atom identifiers…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="dna-layout">
            <section className="v2-table-panel">
              <div
                className="v2-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Scrollable records table"
              >
                <table className="v2-table">
                  <thead>
                    <tr>
                      <th>Atom / canonical fact</th>
                      <th>Status</th>
                      <th>Scope</th>
                      <th>Version</th>
                    </tr>
                  </thead>
                  <tbody>
                    {atoms
                      .filter((atom) =>
                        `${atom.scheme_id} ${atom.category} ${text(atom.content)}`
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((atom) => (
                        <tr
                          key={atom.id}
                          className={
                            selectedAtom === atom.id ? "atom-selected" : ""
                          }
                        >
                          <td>
                            <button
                              className="atom-open"
                              onClick={() => setSelectedAtom(atom.id)}
                            >
                              <span className="atom-category">
                                {atom.category}
                              </span>
                              <strong>{atom.scheme_id}</strong>
                              <span className="atom-preview">
                                {text(atom.content)}
                              </span>
                            </button>
                          </td>
                          <td>
                            <StateTag
                              state={
                                atom.status === "stale"
                                  ? "stale"
                                  : atom.verification_status
                              }
                            />
                          </td>
                          <td>{label(atom.sharing)}</td>
                          <td>
                            <code>v{atom.source_version}</code>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
            <aside className="atom-detail-panel">
              {activeAtom ? (
                <>
                  <span className="eyebrow">ATOM DETAIL</span>
                  <h3>{activeAtom.category}</h3>
                  <code className="atom-id">{activeAtom.id}</code>
                  <div className="atom-fact">
                    <Value value={activeAtom.content} />
                  </div>
                  <Detail
                    label="Source version"
                    value={`v${activeAtom.source_version}`}
                  />
                  <Detail
                    label="Organization"
                    value={activeAtom.organization_id}
                  />
                  <Detail
                    label="Verification"
                    value={activeAtom.verification_status}
                  />
                  <Detail label="Classification" value={activeAtom.sharing} />
                  <Detail
                    label="Content hash"
                    value={activeAtom.content_hash}
                  />
                  {activeAtom.source && (
                    <SourceLink source={activeAtom.source} />
                  )}
                  <div className="atom-actions">
                    {activeAtom.organization_id === org && (
                      <>
                        <button
                          className="button secondary"
                          onClick={() => {
                            onNavigate("Knowledge health");
                            setShowReview(true);
                          }}
                        >
                          Review current source
                          <FileCheck2 size={14} />
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            mutate(
                              "private",
                              `atoms/${encodeURIComponent(activeAtom.id)}/sharing`,
                              {
                                sharing: "organization-private",
                                approved: false,
                              },
                              "Fact is now private to its organization.",
                            )
                          }
                        >
                          Keep organization-private
                          <ShieldCheck size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="v2-empty small">
                  <Layers3 size={28} />
                  <h3>Independently reusable.</h3>
                  <p>
                    Select a fact to inspect its source, content hash, and
                    sharing boundary.
                  </p>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {view === "Knowledge health" && (
        <>
          <div className="v2-section-head">
            <div>
              <span className="eyebrow">THE KNOWLEDGE IMMUNE SYSTEM</span>
              <h2>When a source changes, follow the facts.</h2>
              <p>
                Select any node to inspect its dependencies. Updates invalidate
                affected descendants and preserve unrelated facts.
              </p>
            </div>
            <div className="graph-legend">
              <span>
                <i />
                Current
              </span>
              <span>
                <i />
                Stale
              </span>
              <span>
                <i />
                Unverified
              </span>
            </div>
          </div>
          <section className="health-workbench">
            <div className="health-graph">
              <DependencyGraph
                graph={graph}
                selected={selectedNode}
                onSelect={setSelectedNode}
              />
            </div>
            <aside className="graph-inspector">
              {activeNode ? (
                <>
                  <span className="eyebrow">SELECTED NODE</span>
                  <h3>{activeNode.label}</h3>
                  <StateTag state={activeNode.status} />
                  <Detail label="Node type" value={label(activeNode.type)} />
                  <Detail label="Identifier" value={activeNode.id} />
                  <Detail
                    label="Direct dependents"
                    value={
                      graph.edges.filter((e) => e.source === activeNode.id)
                        .length
                    }
                  />
                  {atoms.find((a) => a.id === activeNode.id)
                    ?.organization_id === org &&
                    activeNode.status === "stale" && (
                      <button
                        className="button secondary"
                        onClick={() => {
                          setSelectedAtom(activeNode.id);
                          setShowReview(true);
                        }}
                      >
                        Review affected fact
                        <FileCheck2 size={14} />
                      </button>
                    )}
                </>
              ) : (
                <div className="v2-empty small">
                  <GitBranch size={27} />
                  <h3>Connected, not entangled.</h3>
                  <p>Choose a node to see what changes with it.</p>
                </div>
              )}
            </aside>
          </section>
          <div className="health-actions">
            <section className="source-update-panel">
              <span className="eyebrow">CONTROLLED DEMONSTRATION</span>
              <h3>Simulate a source update</h3>
              <p>
                Updates a synthetic document only. This creates a new version
                and marks dependent facts and renderings stale.
              </p>
              {syntheticDoc ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const content = new FormData(event.currentTarget).get(
                      "content",
                    );
                    mutate(
                      "revise",
                      `documents/${encodeURIComponent(syntheticDoc.id)}/revise`,
                      { content },
                      "Source version updated. Affected dependencies now require review.",
                    );
                  }}
                >
                  <label htmlFor="source-content">
                    Synthetic source content
                  </label>
                  <textarea
                    key={`${syntheticDoc.id}-${syntheticDoc.version || syntheticDoc.current_version}`}
                    id="source-content"
                    name="content"
                    defaultValue={
                      typeof syntheticDoc.content === "string"
                        ? syntheticDoc.content
                        : JSON.stringify(syntheticDoc.content, null, 2)
                    }
                    maxLength={10000}
                    required
                  />
                  <button
                    className="button secondary"
                    disabled={Boolean(pending)}
                  >
                    {pending === "revise" ? (
                      <LoaderCircle className="spin" size={14} />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    Update synthetic source
                  </button>
                </form>
              ) : (
                <p>No owned synthetic source available in this organization.</p>
              )}
            </section>
            <ActivityList
              title="Invalidation & repair history"
              events={events
                .filter((event) =>
                  /invalid|repair|revis|verif|source/i.test(
                    text(event.kind || event.type || event.event),
                  ),
                )
                .slice(0, 8)}
            />
          </div>
          {showReview && activeAtom && (
            <div className="review-inline">
              <div className="v2-section-head">
                <div>
                  <span className="eyebrow">HUMAN REVIEW REQUIRED</span>
                  <h3>
                    {activeAtom.category}: {activeAtom.scheme_id}
                  </h3>
                </div>
                <button
                  className="icon-button"
                  aria-label="Close review"
                  onClick={() => setShowReview(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <p>
                Read the new source and confirm this fact is still correct. This
                action records your local administrator review; it is not
                independent government verification.
              </p>
              <div className="review-source">
                <h4>Fact from the current source</h4>
                <Value
                  value={activeAtom.pending_content ?? activeAtom.content}
                />
                <details>
                  <summary>Inspect the current source document</summary>
                  <Value
                    value={
                      documents.find(
                        (document) =>
                          document.id === activeAtom.source_document_id,
                      )?.content
                    }
                  />
                </details>
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  mutate(
                    "verify",
                    `atoms/${encodeURIComponent(activeAtom.id)}/verify`,
                    { approved: true },
                    "Human review recorded for this fact.",
                  );
                  setShowReview(false);
                }}
              >
                <label className="checkbox-label">
                  <input type="checkbox" required />I reviewed the current
                  source and confirm this fact remains accurate.
                </label>
                <button className="button primary" disabled={Boolean(pending)}>
                  Approve reviewed fact
                  <CheckCheck size={15} />
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {view === "Compute commons" && (
        <>
          <div className="commons-intro">
            <div>
              <span className="eyebrow">
                SHARED BY CHOICE. REUSED WITH CARE.
              </span>
              <h2>
                A public knowledge commons.
                <br />
                With a private boundary.
              </h2>
              <p>
                Organizations contribute reviewed public facts. Confidential
                knowledge and citizen conversations stay outside the commons.
              </p>
            </div>
            <div className="commons-count">
              <Network size={30} />
              <strong>{items(commons, "atoms").length}</strong>
              <span>approved shared facts</span>
            </div>
          </div>
          <details className="organization-register">
            <summary>Register another local organization</summary>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get("name");
                void action("organization", async () => {
                  await platformApi("organizations", org, { name });
                  setMessage(
                    "Organization registered. Select it in the organization menu.",
                  );
                  await load();
                });
              }}
            >
              <label>
                Organization name
                <input
                  name="name"
                  minLength={3}
                  maxLength={100}
                  placeholder="e.g. Community Learning Centre"
                  required
                />
              </label>
              <button className="button secondary" disabled={Boolean(pending)}>
                Register organization
                <Network size={14} />
              </button>
            </form>
            <p>
              Local mode uses a synthetic administrator membership. Hosted
              identity provisioning requires deployment configuration.
            </p>
          </details>
          <section className="v2-table-panel">
            <div className="v2-panel-header">
              <span>
                <Globe2 size={17} />
                Approved public knowledge
              </span>
              <span className="subtle-label">EXPLICIT SHARING PERMISSIONS</span>
            </div>
            <div className="commons-atoms">
              {items(commons, "atoms").map((atom) => (
                <article key={text(atom.id)}>
                  <div>
                    <span className="atom-category">{text(atom.category)}</span>
                    <h3>{text(atom.scheme_id)}</h3>
                    <p>{text(atom.content)}</p>
                    <small>
                      Contributed by {text(atom.organization_id)} · Source v
                      {text(atom.source_version)}
                    </small>
                  </div>
                  <StateTag state={text(atom.verification_status)} />
                </article>
              ))}
              {!items(commons, "atoms").length && (
                <div className="table-empty">
                  No approved shared knowledge yet. Submit a verified fact
                  below.
                </div>
              )}
            </div>
          </section>
          <div className="commons-bottom">
            <section className="v2-table-panel">
              <div className="v2-panel-header">
                <span>
                  <GitBranch size={17} />
                  Contribution workflow
                </span>
              </div>
              <div className="contribution-form">
                <p>
                  Only your organization’s verified public facts can be
                  proposed. Approval is a separate, recorded step.
                </p>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const atomId = new FormData(event.currentTarget).get(
                      "atom_id",
                    );
                    mutate(
                      "contribute",
                      "contributions",
                      { atom_id: atomId },
                      "Contribution submitted for explicit approval.",
                    );
                  }}
                >
                  <label>
                    Choose a reviewed atom
                    <select name="atom_id" required>
                      <option value="">Select a fact</option>
                      {atoms
                        .filter(
                          (a) =>
                            a.organization_id === org &&
                            a.verification_status === "verified" &&
                            a.status !== "stale",
                        )
                        .map((atom) => (
                          <option key={atom.id} value={atom.id}>
                            {atom.scheme_id} / {atom.category}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    className="button primary"
                    disabled={Boolean(pending)}
                  >
                    Submit contribution
                    <ArrowRight size={15} />
                  </button>
                </form>
              </div>
            </section>
            <section className="v2-table-panel">
              <div className="v2-panel-header">
                <span>
                  <FileCheck2 size={17} />
                  Review queue & attribution
                </span>
              </div>
              <div className="contribution-queue">
                {contributions.length ? (
                  contributions.map((contribution) => (
                    <div key={text(contribution.id)}>
                      <span>
                        <strong>{text(contribution.atom_id)}</strong>
                        <small>
                          {text(contribution.organization_id)} ·{" "}
                          {text(contribution.status)}
                        </small>
                      </span>
                      {contribution.organization_id === org &&
                      contribution.status === "pending" ? (
                        <button
                          className="text-button"
                          onClick={() =>
                            mutate(
                              "approve",
                              `contributions/${encodeURIComponent(text(contribution.id))}/approve`,
                              { approved: true },
                              "Public contribution approved and attributed.",
                            )
                          }
                        >
                          Approve
                          <Check size={14} />
                        </button>
                      ) : contribution.organization_id === org &&
                        contribution.status === "approved" ? (
                        <button
                          className="text-button"
                          onClick={() =>
                            mutate(
                              "revoke",
                              `contributions/${encodeURIComponent(text(contribution.id))}/revoke`,
                              {},
                              "Sharing revoked. Future cross-organization reuse is blocked.",
                            )
                          }
                        >
                          Revoke
                          <ShieldX size={14} />
                        </button>
                      ) : (
                        <StateTag state={text(contribution.status)} />
                      )}
                    </div>
                  ))
                ) : (
                  <p className="table-empty">No contributions submitted.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {view === "Impact ledger" && (
        <>
          <div className="v2-section-head">
            <div>
              <span className="eyebrow">ACCOUNT FOR THE COMPUTATION</span>
              <h2>Evidence, without the inflated impact.</h2>
              <p>
                Application reuse, measured expenditure, and provider-reported
                estimates remain separate.
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => save(ledger, "janashare-impact-ledger.json")}
            >
              <Download size={14} />
              Export ledger
            </button>
          </div>
          <section className="v2-metrics">
            <Stat
              label="Executed requests"
              value={text(summary.executed_requests, "0")}
              sub="Recorded in this organization"
              icon={<Play size={17} />}
            />
            <Stat
              label="Zero-LLM requests"
              value={text(summary.zero_llm_requests, "0")}
              sub="Application-level computation"
              icon={<Zap size={17} />}
            />
            <Stat
              label="Verified provider savings"
              value="—"
              sub="Comparable billing evidence required"
              icon={<Wallet size={17} />}
            />
            <Stat
              label="Additional capacity"
              value="—"
              sub="No measured optimized cost denominator"
              icon={<Sprout size={17} />}
            />
          </section>
          <section className="v2-table-panel">
            <div className="v2-panel-header">
              <span>
                <FileText size={17} />
                Computation ledger
              </span>
              <span className="subtle-label">
                AUDITABLE RECORDS · NOT A BLOCKCHAIN
              </span>
            </div>
            <div
              className="v2-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Scrollable records table"
            >
              <table className="v2-table">
                <thead>
                  <tr>
                    <th>Request / timestamp</th>
                    <th>Execution strategy</th>
                    <th>Reused facts</th>
                    <th>Expenditure</th>
                    <th>Classification</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={text(entry.id)}>
                      <td>
                        <strong>{text(entry.run_id || entry.id)}</strong>
                        <small>{formatTime(entry.created_at)}</small>
                      </td>
                      <td>
                        {paths[text(entry.path)] || label(text(entry.path))}
                      </td>
                      <td>
                        {Array.isArray(entry.atom_ids)
                          ? entry.atom_ids.length
                          : 0}
                      </td>
                      <td>
                        {entry.cost_usd == null
                          ? "Unavailable"
                          : `$${Number(entry.cost_usd).toFixed(4)}`}
                      </td>
                      <td>
                        <span className="classification">
                          {text(entry.kind, "application compute").replaceAll(
                            "_",
                            " ",
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!entries.length && (
              <div className="v2-empty">
                <FileText size={29} />
                <h3>No execution records yet.</h3>
                <p>
                  Execute an inspected request to create an application compute
                  receipt. Inspecting alone does not count as citizen
                  assistance.
                </p>
                <button
                  className="text-button"
                  onClick={() => onNavigate("Compute inspector")}
                >
                  Inspect a request
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </section>
          <div className="ledger-method">
            <ShieldCheck size={20} />
            <div>
              <h3>Claims follow the evidence.</h3>
              <p>
                Zero-LLM processing can avoid a provider request, but does not
                establish a monetary saving. Prune metadata is
                provider-reported. Missing tokens, receipts, and direct-provider
                baselines remain unavailable. Test activity is not a count of
                real people served.
              </p>
            </div>
          </div>
        </>
      )}

      {view === "Compute replay" && (
        <ReplayWorkbench
          org={org}
          pending={pending}
          onAction={action}
          replay={replay}
          setReplay={setReplay}
        />
      )}

      {view === "Budget governance" && (
        <>
          <div className="v2-section-head">
            <div>
              <span className="eyebrow">FAIR COMPUTE ALLOCATION</span>
              <h2>A hard budget. A graceful response.</h2>
              <p>
                Valid public knowledge remains accessible when paid compute is
                unavailable or the budget is exhausted.
              </p>
            </div>
            <ShieldCheck size={26} />
          </div>
          <div className="budget-layout">
            <section className="v2-table-panel">
              <div className="v2-panel-header">
                <span>
                  <Wallet size={17} />
                  Organization spending policy
                </span>
              </div>
              <form
                className="budget-policy-form"
                key={org}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  mutate(
                    "budget",
                    "budget",
                    {
                      monthly_cap_usd: Number(form.get("cap")),
                      request_limit: Number(form.get("requests")),
                      warning_threshold: Number(form.get("warning")) / 100,
                      per_request_limit_usd: Number(form.get("per_request")),
                    },
                    "Organization budget policy saved.",
                  );
                }}
              >
                <label>
                  Spending cap (USD)
                  <input
                    name="cap"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={Number(data?.budget?.monthly_cap_usd ?? 10)}
                    required
                  />
                </label>
                <div className="form-row">
                  <label>
                    Per-request limit (USD)
                    <input
                      name="per_request"
                      type="number"
                      min="0"
                      step="0.001"
                      defaultValue={Number(
                        data?.budget?.per_request_limit_usd ?? 0.05,
                      )}
                      required
                    />
                  </label>
                  <label>
                    Paid request limit
                    <input
                      name="requests"
                      type="number"
                      min="1"
                      step="1"
                      defaultValue={Number(data?.budget?.request_limit ?? 100)}
                      required
                    />
                  </label>
                </div>
                <label>
                  Warning threshold (%)
                  <input
                    name="warning"
                    type="number"
                    min="1"
                    max="100"
                    defaultValue={Number(
                      Number(data?.budget?.warning_threshold ?? 0.8) * 100,
                    )}
                    required
                  />
                </label>
                <button className="button primary" disabled={Boolean(pending)}>
                  Save allocation policy
                  <Check size={15} />
                </button>
              </form>
            </section>
            <section className="budget-explanation">
              <div className="budget-symbol">
                <Sprout size={32} />
              </div>
              <h3>Access should outlast the AI budget.</h3>
              <p>
                The planner considers source availability and the work required.
                It does not use protected personal characteristics to allocate
                compute.
              </p>
              <div>
                <Check size={15} />
                <span>
                  Verified facts remain available at zero provider cost.
                </span>
              </div>
              <div>
                <Check size={15} />
                <span>
                  Reservations and limits are checked transactionally.
                </span>
              </div>
              <div>
                <Check size={15} />
                <span>
                  Unverified gaps escalate instead of becoming guesses.
                </span>
              </div>
              <dl>
                <dt>Currently reserved</dt>
                <dd>${Number(data?.budget?.reserved_usd || 0).toFixed(4)}</dd>
                <dt>Recorded spend</dt>
                <dd>${Number(data?.budget?.spent_usd || 0).toFixed(4)}</dd>
              </dl>
              <button
                className="text-button"
                onClick={() =>
                  inspectExample(
                    "What documents are needed for the community learning programme?",
                  )
                }
              >
                Try zero-LLM processing
                <ArrowRight size={14} />
              </button>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({
  label: caption,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="v2-stat">
      <span>
        {icon}
        {caption}
      </span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}
function Constraint({ valid }: { valid: boolean }) {
  return valid ? (
    <span className="constraint pass" aria-label="Constraint passed">
      <Check size={14} />
    </span>
  ) : (
    <span className="constraint fail" aria-label="Constraint failed">
      <X size={13} />
    </span>
  );
}
function MessageIcon() {
  return <Search size={17} />;
}
function StateTag({ state }: { state: string }) {
  return (
    <span className={`state-tag state-${state}`}>
      <span />
      {label(state)}
    </span>
  );
}
function Detail({ label: caption, value }: { label: string; value: unknown }) {
  return (
    <div className="atom-detail">
      <span>{caption}</span>
      <strong>{text(value)}</strong>
    </div>
  );
}
function SourceLink({ source }: { source: string }) {
  return /^https:\/\//.test(source) ? (
    <a className="text-button" href={source} target="_blank" rel="noreferrer">
      Open source
      <ExternalLink size={13} />
    </a>
  ) : (
    <span className="synthetic-source">Synthetic source · {source}</span>
  );
}
function Value({ value }: { value: unknown }) {
  if (Array.isArray(value))
    return (
      <ul>
        {value.map((entry, index) => (
          <li key={index}>
            <Value value={entry} />
          </li>
        ))}
      </ul>
    );
  if (value && typeof value === "object")
    return (
      <dl className="fact-definition">
        {Object.entries(value).map(([key, entry]) => (
          <div key={key}>
            <dt>{label(key)}</dt>
            <dd>
              <Value value={entry} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return <span>{text(value)}</span>;
}
function formatTime(value: unknown) {
  if (!value) return "Timestamp unavailable";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Calcutta",
      }).format(date);
}
function ProviderRow({ name, value }: { name: string; value: unknown }) {
  return (
    <div className="provider-row">
      <span>
        <span className="provider-mark">
          {name.startsWith("Prune") ? (
            <Activity size={17} />
          ) : (
            <Boxes size={17} />
          )}
        </span>
        {name}
      </span>
      <span className="provider-state">
        {value ? label(String(value)) : "Not configured"}
      </span>
    </div>
  );
}
function ActivityList({ events, title }: { events: Data[]; title: string }) {
  return (
    <section className="activity-list" tabIndex={0} aria-label={title}>
      <div className="v2-panel-header">
        <span>
          <Clock3 size={17} />
          {title}
        </span>
        <span className="subtle-label">RECORDED EVENTS</span>
      </div>
      {events.length ? (
        events.map((event, index) => (
          <div
            className="activity-entry"
            key={text(event.id, index.toString())}
          >
            <span className="activity-entry-dot" />
            <div>
              <strong>
                {label(
                  text(event.kind || event.event || event.type, "System event"),
                )}
              </strong>
              <p>
                {text(
                  event.message ||
                    event.description ||
                    event.summary ||
                    event.entity_id,
                  "Recorded in the organization audit trail.",
                )}
              </p>
            </div>
            <time>{formatTime(event.created_at)}</time>
          </div>
        ))
      ) : (
        <p className="table-empty">
          No events yet. Inspect a request or update a synthetic source to
          begin.
        </p>
      )}
    </section>
  );
}
function HealthMini({ atoms, graph }: { atoms: Atom[]; graph: Graph }) {
  const current = atoms.filter(
    (a) => a.verification_status === "verified" && a.status !== "stale",
  ).length;
  const stale = atoms.filter((a) => a.status === "stale").length;
  const unverified = atoms.length - current - stale;
  return (
    <div className="mini-health">
      <div className="mini-health-track">
        {atoms.length ? (
          <>
            <span style={{ flex: current }} />
            <span style={{ flex: stale }} />
            <span style={{ flex: unverified }} />
          </>
        ) : (
          <span />
        )}
      </div>
      <div className="mini-health-labels">
        <span>
          <i />
          Verified <strong>{current}</strong>
        </span>
        <span>
          <i />
          Stale <strong>{stale}</strong>
        </span>
        <span>
          <i />
          Unverified <strong>{unverified}</strong>
        </span>
      </div>
      <div className="mini-health-network">
        <div>
          <FileText size={18} />
          <span>Source versions</span>
        </div>
        <ChevronRight size={17} />
        <div>
          <Boxes size={18} />
          <span>Atomic facts</span>
        </div>
        <ChevronRight size={17} />
        <div>
          <Globe2 size={18} />
          <span>Renderings</span>
        </div>
        <span className="network-count">{graph.edges.length} dependencies</span>
      </div>
    </div>
  );
}
function DependencyGraph({
  graph,
  selected,
  onSelect,
}: {
  graph: Graph;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const columns = [
    ["document", "source", "document_version"],
    ["atom", "knowledge_atom"],
    ["rule", "template", "rendering", "cache", "response", "eligibility_rule"],
  ];
  const grouped = columns.map((types) =>
    graph.nodes.filter((node) =>
      types.some(
        (type) =>
          node.type.toLowerCase() === type ||
          node.type.toLowerCase().includes(type),
      ),
    ),
  );
  const used = new Set(grouped.flat().map((node) => node.id));
  grouped[2].push(...graph.nodes.filter((node) => !used.has(node.id)));
  const positions = new Map<string, { x: number; y: number }>();
  const height = Math.max(
    360,
    ...grouped.map((group) => group.length * 77 + 80),
  );
  grouped.forEach((group, column) =>
    group.forEach((node, index) =>
      positions.set(node.id, { x: column * 300 + 35, y: index * 77 + 55 }),
    ),
  );
  return (
    <div
      className="dependency-scroll"
      tabIndex={0}
      role="region"
      aria-label="Knowledge dependency graph"
    >
      <div className="dependency-canvas" style={{ height, width: 920 }}>
        <svg
          viewBox={`0 0 920 ${height}`}
          className="dependency-lines"
          aria-hidden="true"
        >
          {graph.edges.map((edge, index) => {
            const source = positions.get(edge.source),
              target = positions.get(edge.target);
            if (!source || !target) return null;
            return (
              <path
                key={index}
                d={`M${source.x + 200},${source.y + 25} C${source.x + 250},${source.y + 25} ${target.x - 50},${target.y + 25} ${target.x},${target.y + 25}`}
                className={
                  graph.nodes.find((n) => n.id === edge.target)?.status ===
                  "stale"
                    ? "edge-stale"
                    : ""
                }
              />
            );
          })}
        </svg>
        {["SOURCE DOCUMENTS", "KNOWLEDGE ATOMS", "DEPENDENT COMPONENTS"].map(
          (caption, index) => (
            <span
              key={caption}
              className="dependency-column-label"
              style={{ left: index * 300 + 35 }}
            >
              {caption}
            </span>
          ),
        )}
        {graph.nodes.map((node) => {
          const point = positions.get(node.id);
          if (!point) return null;
          return (
            <button
              key={node.id}
              className={`dependency-node status-${node.status} ${selected === node.id ? "node-selected" : ""}`}
              style={{ left: point.x, top: point.y }}
              onClick={() => onSelect(node.id)}
            >
              <span>
                {node.type.includes("document") ? (
                  <FileText size={17} />
                ) : node.type.includes("atom") ? (
                  <Boxes size={17} />
                ) : node.type.includes("render") ? (
                  <Globe2 size={17} />
                ) : (
                  <GitBranch size={17} />
                )}
              </span>
              <span>
                <strong>{node.label}</strong>
                <small>
                  {label(node.type)} · {label(node.status)}
                </small>
              </span>
              <i />
            </button>
          );
        })}
        {!graph.nodes.length && (
          <div className="v2-empty">
            <GitBranch size={30} />
            <p>No dependency records loaded.</p>
          </div>
        )}
      </div>
    </div>
  );
}
function ExecutionResult({ data, language }: { data: Data; language: string }) {
  const result = (data.result || data.response || {}) as Data;
  const receipt = (data.receipt || {}) as Data;
  const components = items(result, "components");
  const readable = [
    text(result.answer, ""),
    ...components.map((component) =>
      text((component.rendering as Data)?.content ?? component.content, ""),
    ),
  ].join(". ");
  return (
    <section className="execution-result" aria-live="polite">
      <div className="v2-section-head">
        <div>
          <span className="eyebrow">ACTUAL PROCESSING RESULT</span>
          <h2>{text(result.answer, "Request processed safely.")}</h2>
        </div>
        <SpeakButton text={readable} language={language} />
      </div>
      {components.map((component, index) => (
        <div
          className="answer-component"
          key={text(component.atom_id, index.toString())}
        >
          <h3>
            {text(
              (component.rendering as Data)?.label ||
                component.label ||
                component.category,
              "Verified information",
            )}
          </h3>
          <Value
            value={(component.rendering as Data)?.content ?? component.content}
          />
          {(component.rendering as Data)?.rendering_status ===
            "canonical_fallback" &&
            language !== "en" && (
              <small className="rendering-fallback">
                Canonical language shown: a current reviewed translation is
                unavailable.
              </small>
            )}
          {Boolean(component.source) && (
            <SourceLink source={text(component.source)} />
          )}
        </div>
      ))}
      {Boolean(result.message) && <p>{text(result.message)}</p>}
      <div className="execution-receipt">
        <ShieldCheck size={17} />
        <span>
          Application compute record{" "}
          <code>{text(receipt.id || data.run_id)}</code>
        </span>
        <span>Provider savings: unavailable</span>
      </div>
    </section>
  );
}
function ReplayWorkbench({
  org,
  pending,
  onAction,
  replay,
  setReplay,
}: {
  org: string;
  pending: string;
  onAction: (key: string, task: () => Promise<void>) => Promise<void>;
  replay: Data | null;
  setReplay: (value: Data) => void;
}) {
  return (
    <>
      <div className="v2-section-head">
        <div>
          <span className="eyebrow">THE COMPUTE REPLAY LABORATORY</span>
          <h2>Run the experiment. Keep the evidence.</h2>
          <p>
            Six architecture slots. Identical sources and synthetic workloads.
            Unavailable comparisons are shown explicitly.
          </p>
        </div>
      </div>
      <div className="replay-layout">
        <section className="v2-table-panel">
          <div className="v2-panel-header">
            <span>
              <SlidersHorizontal size={17} />
              Experiment configuration
            </span>
          </div>
          <form
            className="replay-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void onAction("replay", async () =>
                setReplay(
                  (await platformApi("replay", org, {
                    limit: Number(form.get("limit")),
                    cold_cache: form.get("cache") === "cold",
                    ablations: form.getAll("ablation"),
                  })) as Data,
                ),
              );
            }}
          >
            <label>
              Workload size
              <select name="limit">
                <option value="10">10 stratified requests</option>
                <option value="25">25 stratified requests</option>
                <option value="100">100 stratified requests</option>
              </select>
            </label>
            <label>
              Cache experiment
              <select name="cache">
                <option value="cold">Cold cache</option>
                <option value="warm">Warm cache</option>
              </select>
            </label>
            <fieldset>
              <legend>Ablations · disable a component</legend>
              {[
                ["no_knowledge_dna", "Knowledge DNA"],
                ["no_zero_llm", "Zero-LLM processing"],
                ["no_prune", "Prune integration"],
                ["no_commons", "Compute Commons"],
                ["no_planner", "Compute planner"],
                ["no_firewall", "Cache firewall"],
                ["no_version_checks", "Version checks"],
                ["no_multilingual_normalization", "Multilingual normalization"],
              ].map(([value, caption]) => (
                <label className="checkbox-label" key={value}>
                  <input type="checkbox" name="ablation" value={value} />
                  {caption}
                </label>
              ))}
            </fieldset>
            <div className="replay-safety">
              <ShieldCheck size={17} />
              <p>
                Local measurements only. Provider-dependent paths require
                configured credentials and paid-run approval.
              </p>
            </div>
            <button className="button primary" disabled={Boolean(pending)}>
              {pending === "replay" ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <Play size={15} />
              )}
              Run compute replay
            </button>
          </form>
        </section>
        <section className="v2-table-panel">
          <div className="v2-panel-header">
            <span>
              <Network size={17} />
              Architecture comparison
            </span>
          </div>
          <div className="replay-architectures">
            {(replay ? items(replay, "architectures") : []).length
              ? items(replay, "architectures").map((row) => (
                  <div key={text(row.id)}>
                    <span className="architecture-id">{text(row.id)}</span>
                    <div>
                      <strong>{text(row.name)}</strong>
                      <p>
                        {text(
                          row.note || row.reason || row.message,
                          row.status === "unavailable"
                            ? "Provider measurement unavailable"
                            : "Measured application path; no inferred gateway benefit.",
                        )}
                      </p>
                      <div className="architecture-metrics">
                        <span>
                          Status <b>{text(row.status)}</b>
                        </span>
                        <span>
                          P95{" "}
                          <b>
                            {(row.measured as Data)?.p95_latency_ms != null
                              ? `${Number((row.measured as Data).p95_latency_ms).toFixed(3)} ms`
                              : "—"}
                          </b>
                        </span>
                        <span>
                          Provider calls{" "}
                          <b>
                            {text((row.measured as Data)?.provider_calls, "—")}
                          </b>
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              : [
                  ["A", "Direct LLM"],
                  ["B", "Conventional RAG"],
                  ["C", "RAG + semantic cache"],
                  ["D", "Prune-powered RAG"],
                  ["E", "JANASHARE without Prune"],
                  ["F", "Complete JANASHARE"],
                ].map(([id, name]) => (
                  <div key={id}>
                    <span className="architecture-id">{id}</span>
                    <div>
                      <strong>{name}</strong>
                      <p>
                        {["E", "F"].includes(id)
                          ? "Application path available for local evaluation."
                          : "Requires live provider comparison."}
                      </p>
                    </div>
                  </div>
                ))}
          </div>
        </section>
      </div>
      {replay && (
        <section className="replay-evidence">
          <div className="v2-section-head">
            <div>
              <h2>Reproducible experiment record</h2>
              <p>
                {text(
                  replay.methodology || replay.note,
                  "Local results are measured. Provider performance is never simulated.",
                )}
              </p>
            </div>
            <div className="replay-export">
              <button
                className="button secondary"
                onClick={() => save(replay, "janashare-replay.json")}
              >
                <Download size={14} />
                JSON
              </button>
              <button
                className="button secondary"
                onClick={() => {
                  const rows: Data[] = items(replay, "architectures").map(
                    (row) => ({
                      ...row,
                      p95_latency_ms: (row.measured as Data)?.p95_latency_ms,
                      provider_requests: (row.measured as Data)?.provider_calls,
                    }),
                  );
                  const quote = (v: unknown) =>
                    `"${text(v, "").replaceAll('"', '""')}"`;
                  save(
                    [
                      "id,name,status,p95_latency_ms,provider_requests",
                      ...rows.map((row) =>
                        [
                          "id",
                          "name",
                          "status",
                          "p95_latency_ms",
                          "provider_requests",
                        ]
                          .map((key) => quote(row[key]))
                          .join(","),
                      ),
                    ].join("\r\n"),
                    "janashare-replay.csv",
                    true,
                  );
                }}
              >
                <Download size={14} />
                CSV
              </button>
            </div>
          </div>
          {Boolean(replay.findings) && (
            <div className="replay-findings">
              <Value value={replay.findings} />
            </div>
          )}
          <ReplayAnalysis replay={replay} />
          <p className="replay-disclaimer">
            These are synthetic engineering evaluations, not evidence of
            citizens served or verified financial savings.
          </p>
        </section>
      )}
    </>
  );
}

function SourceIngestion({
  pending,
  submit,
}: {
  pending: string;
  submit: (body: unknown) => void;
}) {
  return (
    <details className="source-ingestion">
      <summary>
        <FileText size={17} />
        Add a public source to Knowledge DNA
        <span>Ingest → review → approve sharing</span>
      </summary>
      <p>
        Paste structured public facts. New atoms start unverified and private to
        the organization. Do not submit citizen conversations, identity numbers,
        or private records.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          submit({
            title: form.get("title"),
            source: form.get("source"),
            scheme_id: form.get("scheme_id"),
            domain: "public-information",
            jurisdiction: "India",
            content: form.get("content"),
            synthetic: form.get("synthetic") === "on",
          });
        }}
      >
        <div className="form-row">
          <label>
            Source title
            <input
              name="title"
              minLength={3}
              maxLength={150}
              required
              placeholder="Public information guide"
            />
          </label>
          <label>
            Entity identifier
            <input
              name="scheme_id"
              minLength={2}
              maxLength={80}
              required
              placeholder="community-guide"
            />
          </label>
        </div>
        <label>
          Source reference (HTTPS)
          <input
            name="source"
            type="url"
            pattern="https://.*"
            required
            placeholder="https://official-source.example/guide"
          />
        </label>
        <label>
          Structured public content (JSON)
          <textarea
            name="content"
            maxLength={30000}
            required
            defaultValue={
              '{\n  "description": "An explicitly synthetic orientation guide.",\n  "documents": ["No personal identity records are needed."]\n}'
            }
          />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="synthetic" defaultChecked />
          This source is a synthetic demonstration fixture.
        </label>
        <button className="button primary" disabled={Boolean(pending)}>
          Ingest for review
          <ArrowRight size={14} />
        </button>
      </form>
    </details>
  );
}
function ReplayAnalysis({ replay }: { replay: Data }) {
  const rows = items(replay, "architectures");
  const ablations = items(replay, "ablations");
  return (
    <div className="replay-analysis">
      <h3>Measured safety and reuse</h3>
      <div
        className="v2-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Scrollable records table"
      >
        <table className="v2-table">
          <thead>
            <tr>
              <th>Configuration</th>
              <th>Safe outcomes</th>
              <th>Zero-LLM answers</th>
              <th>P95 local latency</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {[...rows.filter((row) => row.measured), ...ablations].map(
              (row) => {
                const measured = (row.measured || {}) as Data;
                return (
                  <tr key={text(row.id)}>
                    <td>
                      <strong>
                        {row.name ? text(row.name) : label(text(row.id))}
                      </strong>
                    </td>
                    <td>
                      {text(measured.safe_outcomes_correct, "—")} /{" "}
                      {text(measured.safe_outcomes_total, "—")}
                    </td>
                    <td>{text(measured.zero_llm_responses, "—")}</td>
                    <td>
                      {measured.p95_latency_ms == null
                        ? "—"
                        : `${Number(measured.p95_latency_ms).toFixed(3)} ms`}
                    </td>
                    <td>
                      {row.applicable === false
                        ? "Not applicable: gateway already disabled"
                        : row.synthetic_only
                          ? "Isolated synthetic ablation"
                          : "Local application measurement"}
                    </td>
                  </tr>
                );
              },
            )}
          </tbody>
        </table>
      </div>
      <p>
        Disabling safety checks can increase reuse while producing incorrect
        outcomes. These counterfactual controls never change the live platform.
      </p>
    </div>
  );
}
