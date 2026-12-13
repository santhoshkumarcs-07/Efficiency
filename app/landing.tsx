"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  FileCheck2,
  GitBranch,
  Layers3,
  LockKeyhole,
  Menu,
  Network,
  Search,
  ShieldCheck,
  Sprout,
  Wallet,
  X,
  Zap,
} from "lucide-react";

type PublicSummary = {
  public_atoms: number;
  source_documents: number;
  verified_synthetic_atoms: number;
  atoms: {
    id: string;
    category: string;
    scheme_id: string;
    source_version: string;
    verification_status: string;
  }[];
};
const features = [
  {
    number: "01",
    icon: Boxes,
    title: "Knowledge that goes further.",
    copy: "Compose answers from independently reusable facts, each carrying its source, version, and sharing boundary.",
    view: "Knowledge DNA",
    tag: "KNOWLEDGE DNA",
  },
  {
    number: "02",
    icon: GitBranch,
    title: "A reason for every request.",
    copy: "Compare seven execution strategies. See what can be reused, what is missing, and why a model is—or isn’t—needed.",
    view: "Compute inspector",
    tag: "MINIMUM COMPUTE",
  },
  {
    number: "03",
    icon: ShieldCheck,
    title: "Trust, checked at the boundary.",
    copy: "Similar questions can need different answers. Source, jurisdiction, privacy, and context must match before reuse.",
    view: "Cache firewall",
    tag: "CONTEXT FIREWALL",
  },
  {
    number: "04",
    icon: Network,
    title: "Shared knowledge. Private context.",
    copy: "Contribute approved public facts across organizations, with explicit permissions, attribution, and revocation.",
    view: "Compute commons",
    tag: "COMPUTE COMMONS",
  },
  {
    number: "05",
    icon: Activity,
    title: "Knowledge with an immune system.",
    copy: "Change a source and follow the impact. Invalidate affected facts, preserve the rest, and review the repair.",
    view: "Knowledge health",
    tag: "SOURCE HEALTH",
  },
  {
    number: "06",
    icon: Wallet,
    title: "Every claim has a receipt.",
    copy: "Inspect computation records and budget decisions. Keep measured expenditure separate from estimates and unavailable savings.",
    view: "Impact ledger",
    tag: "IMPACT LEDGER",
  },
];
const faq = [
  [
    "What is JANASHARE AI?",
    "JANASHARE is a collective compute workbench that combines source-grounded knowledge, deterministic planning, context checks, and controlled sharing. Public welfare guidance is its first application.",
  ],
  [
    "Is this an official government service?",
    "No. JANASHARE is independent civic technology. Welfare samples are labeled for review, and preliminary checks are not official eligibility determinations. Always confirm current requirements with the relevant authority.",
  ],
  [
    "Does every question need an AI model?",
    "No. Supported requests can be assembled from current, verified structured facts without a model call. Missing, outdated, or ambiguous information routes to clarification or human review.",
  ],
  [
    "What information is shared between organizations?",
    "Only explicitly approved public Knowledge Atoms can enter the commons. Organization-private facts and citizen conversations do not become shared knowledge. Sharing can be revoked.",
  ],
  [
    "Is the Prune integration live?",
    "Documented server-side Prune and direct-provider adapters are implemented. Live connectivity, billing, receipts, and savings require credentials and real measurements. This local demonstration makes no verified Prune performance claim.",
  ],
  [
    "Can I try it without paid AI requests?",
    "Yes. The local workbench includes verified synthetic orientation fixtures, source-linked welfare samples, deterministic planning, and replay evaluations. Normal inspection and execution do not make paid provider calls.",
  ],
];
function workspace(view?: string) {
  return view ? `/workspace?view=${encodeURIComponent(view)}` : "/workspace";
}

export default function Landing() {
  const [summary, setSummary] = useState<PublicSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [preview, setPreview] = useState("knowledge");
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/v2/public-summary")
      .then((response) => {
        if (!response.ok) throw new Error("offline");
        return response.json();
      })
      .then((data) => {
        if (
          active &&
          Array.isArray(data.atoms) &&
          typeof data.public_atoms === "number"
        )
          setSummary(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className="flow-landing">
      <a className="skip-link" href="#landing-main">
        Skip to content
      </a>
      <header className="flow-nav">
        <Link className="flow-wordmark" href="/" aria-label="JANASHARE AI home">
          <span className="flow-logo">
            <Sprout size={24} />
          </span>
          <span>
            jana<span>share</span>
            <small>AI 2.0</small>
          </span>
        </Link>
        <button
          className="flow-menu"
          aria-label={mobile ? "Close navigation" : "Open navigation"}
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav aria-label="Public navigation" className={mobile ? "open" : ""}>
          <a href="#features" onClick={() => setMobile(false)}>
            The platform
          </a>
          <a href="#how-it-works" onClick={() => setMobile(false)}>
            How it works
          </a>
          <a href="#evidence" onClick={() => setMobile(false)}>
            Evidence
          </a>
          <a href="#faq" onClick={() => setMobile(false)}>
            FAQ
          </a>
        </nav>
        <Link href={workspace()} className="flow-nav-cta">
          Open workbench
          <ArrowUpRight size={14} />
        </Link>
      </header>
      <main id="landing-main" className="flow-main">
        <section className="flow-hero">
          <div className="flow-grid" aria-hidden="true" />
          <span className="flow-announcement">
            <span className="flow-live-dot" />
            Collective compute. Shared possibility.
          </span>
          <h1>
            Good knowledge shouldn’t
            <br />
            have to <em>start from zero.</em>
          </h1>
          <p>
            Generate once. Verify continuously. Reuse responsibly.
            <br />
            Help more people with the intelligence you already have.
          </p>
          <div className="flow-hero-actions">
            <Link href={workspace()} className="flow-primary">
              Explore the workbench
              <ArrowRight size={18} />
            </Link>
            <Link href="/citizen" className="flow-secondary">
              Find welfare guidance
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <span className="flow-hero-note">
            <LockKeyhole size={13} />
            Privacy by design
            <span />
            Zero-LLM paths
            <span />
            Transparent evidence
          </span>
          <a
            className="flow-scroll"
            href="#product-preview"
            aria-label="Explore the product preview"
          >
            <ArrowDown size={17} />
          </a>
        </section>
        <section
          className="flow-product-wrap"
          id="product-preview"
          aria-label="Live public fixture preview"
        >
          <div
            className="flow-product"
            tabIndex={0}
            role="region"
            aria-label="Interactive platform preview"
          >
            <div className="flow-product-titlebar">
              <div className="window-controls" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <span>JANASHARE / COLLECTIVE COMPUTE WORKBENCH</span>
              <span className="preview-live">
                <span className="flow-live-dot" />
                {summary
                  ? "Live fixture snapshot"
                  : loaded
                    ? "Preview · service offline"
                    : "Loading fixture state"}
              </span>
            </div>
            <div className="flow-preview-layout">
              <aside className="preview-sidebar" aria-label="Preview panels">
                <div className="preview-org">
                  <span>J</span>
                  <span>
                    Public knowledge<small>Synthetic demonstration</small>
                  </span>
                </div>
                <button
                  onClick={() => setPreview("knowledge")}
                  className={preview === "knowledge" ? "selected" : ""}
                >
                  <Boxes size={16} />
                  Knowledge DNA
                </button>
                <button
                  onClick={() => setPreview("compute")}
                  className={preview === "compute" ? "selected" : ""}
                >
                  <GitBranch size={16} />
                  Compute inspector
                </button>
                <Link href={workspace("Knowledge health")}>
                  <Activity size={16} />
                  Knowledge health
                  <ArrowUpRight size={11} />
                </Link>
                <Link href={workspace("Impact ledger")}>
                  <FileCheck2 size={16} />
                  Impact ledger
                  <ArrowUpRight size={11} />
                </Link>
                <div className="preview-private">
                  <ShieldCheck size={16} />
                  <span>
                    Public facts only.
                    <br />
                    Personal context stays private.
                  </span>
                </div>
              </aside>
              <div className="preview-content">
                <div className="preview-heading">
                  <div>
                    <span>YOUR COLLECTIVE STARTING POINT</span>
                    <h2>
                      {preview === "knowledge"
                        ? "Knowledge, ready for responsible reuse."
                        : "The smallest safe path to an answer."}
                    </h2>
                  </div>
                  <span className="preview-environment">LOCAL DEMO</span>
                </div>
                <div className="preview-stats">
                  <div>
                    <span>
                      <Boxes size={15} />
                      Public fixture atoms
                    </span>
                    <strong>{summary?.public_atoms ?? "—"}</strong>
                    <small>Approved for public sharing</small>
                  </div>
                  <div>
                    <span>
                      <FileCheck2 size={15} />
                      Source documents
                    </span>
                    <strong>{summary?.source_documents ?? "—"}</strong>
                    <small>Versioned synthetic sources</small>
                  </div>
                  <div>
                    <span>
                      <Activity size={15} />
                      Prune optimization
                    </span>
                    <strong className="preview-pending">Pending</strong>
                    <small>Live verification needs credentials</small>
                  </div>
                </div>
                {preview === "knowledge" ? (
                  <div className="preview-panels">
                    <div className="preview-facts">
                      <h3>
                        <Layers3 size={15} />
                        Source-grounded knowledge
                      </h3>
                      {summary?.atoms.slice(0, 4).map((atom) => (
                        <div className="preview-fact" key={atom.id}>
                          <span>
                            <span className="preview-fact-icon">
                              <BookOpen size={14} />
                            </span>
                            <span>
                              {atom.category}
                              <small>
                                {atom.scheme_id} · source v{atom.source_version}
                              </small>
                            </span>
                          </span>
                          <span className="fixture-verified">
                            <Check size={11} />
                            Fixture verified
                          </span>
                        </div>
                      ))}
                      {!summary && (
                        <div className="preview-no-data">
                          <Layers3 size={24} />
                          <p>
                            {loaded
                              ? "Start the local backend to load published fixture records."
                              : "Loading published fixture records…"}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="preview-process">
                      <h3>
                        <ShieldCheck size={15} />
                        Before a fact is reused
                      </h3>
                      {[
                        "Current source version",
                        "Compatible factual context",
                        "Explicit sharing permission",
                      ].map((item) => (
                        <div key={item}>
                          <CheckCheck size={14} />
                          {item}
                        </div>
                      ))}
                      <p>Similarity alone never authorizes reuse.</p>
                      <Link href={workspace("Compute inspector")}>
                        Inspect a request
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="preview-compute">
                    <div className="preview-sample">
                      <Search size={16} />
                      <span>
                        What documents are needed for the community learning
                        programme?
                      </span>
                    </div>
                    <div className="preview-plan-path">
                      <span>
                        <Layers3 size={18} />
                        Find verified facts
                      </span>
                      <ArrowRight size={16} />
                      <span>
                        <ShieldCheck size={18} />
                        Validate the context
                      </span>
                      <ArrowRight size={16} />
                      <span>
                        <Zap size={18} />
                        Choose a safe path
                      </span>
                    </div>
                    <p>
                      Illustrated processing flow. Open the inspector to execute
                      this synthetic request and see its actual decision.
                    </p>
                    <Link
                      className="flow-inline-link"
                      href={workspace("Compute inspector")}
                    >
                      Run the sample in Compute Inspector
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                )}
              </div>
            </div>
            <div className="preview-footnote">
              <span>
                <ShieldCheck size={12} />
                Explicitly synthetic records · No government eligibility or
                savings claims
              </span>
              <Link href={workspace()}>
                Open full workspace
                <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>
        </section>
        <section className="flow-principle-strip">
          <div>
            <strong>Generate once.</strong>
            <span>Public facts with provenance</span>
          </div>
          <div>
            <strong>Verify continuously.</strong>
            <span>Versions, validity, and review</span>
          </div>
          <div>
            <strong>Reuse responsibly.</strong>
            <span>Context before computation</span>
          </div>
          <div>
            <strong>Serve more.</strong>
            <span>Potential grounded in evidence</span>
          </div>
        </section>
        <section className="flow-problem">
          <div className="flow-section-heading">
            <span className="flow-eyebrow">THE COST OF STARTING OVER</span>
            <h2>
              One useful answer.
              <br />
              <em>Too much repeated work.</em>
            </h2>
            <p>
              Communities ask similar questions every day.
              <br />
              The infrastructure should remember what is safe to reuse.
            </p>
          </div>
          <div className="flow-problem-grid">
            <article>
              <span>
                <Layers3 size={23} />
              </span>
              <h3>Repeated computation</h3>
              <p>
                The same public information gets processed again and again,
                consuming time and limited AI budgets.
              </p>
            </article>
            <article>
              <span>
                <Clock3 size={23} />
              </span>
              <h3>Knowledge that goes stale</h3>
              <p>
                A useful answer can become unsafe when its source changes. Reuse
                needs a way to notice.
              </p>
            </article>
            <article>
              <span>
                <LockKeyhole size={23} />
              </span>
              <h3>Context that belongs to someone</h3>
              <p>
                A shared public fact and a private citizen’s circumstances need
                different boundaries.
              </p>
            </article>
          </div>
        </section>
        <section className="flow-solution" id="features">
          <div className="flow-section-heading">
            <span className="flow-eyebrow">A COLLECTIVE COMPUTE LAYER</span>
            <h2>
              A better starting point.
              <br />
              <em>For every organization.</em>
            </h2>
            <p>
              Knowledge, execution planning, source health, and evidence.
              <br />
              Connected in one understandable workbench.
            </p>
          </div>
          <div className="flow-feature-grid">
            {features.map(({ number, icon: Icon, title, copy, view, tag }) => (
              <Link
                key={number}
                href={workspace(view)}
                className="flow-feature"
              >
                <div className="flow-feature-top">
                  <span>
                    <Icon size={24} />
                  </span>
                  <span>{number}</span>
                </div>
                <small>{tag}</small>
                <h3>{title}</h3>
                <p>{copy}</p>
                <span className="flow-feature-link">
                  Explore {view.toLowerCase()}
                  <ArrowUpRight size={15} />
                </span>
              </Link>
            ))}
          </div>
        </section>
        <section className="flow-how" id="how-it-works">
          <div className="flow-section-heading">
            <span className="flow-eyebrow">
              SIMPLE TO FOLLOW. POSSIBLE TO INSPECT.
            </span>
            <h2>
              From a question
              <br />
              <em>to a responsible answer.</em>
            </h2>
            <p>Every step makes the computation more accountable.</p>
          </div>
          <div className="flow-how-grid">
            {[
              {
                icon: Search,
                title: "Understand the request",
                copy: "Normalize the intent and identify the facts the question needs. Keep personal information outside shared knowledge.",
              },
              {
                icon: ShieldCheck,
                title: "Check before reusing",
                copy: "Find compatible atoms. Validate their source, scope, version, and permissions. Flag what is missing.",
              },
              {
                icon: Zap,
                title: "Do the work that’s needed",
                copy: "Assemble verified information, request clarification, or escalate. Record the selected strategy and its evidence.",
              },
            ].map(({ icon: Icon, title, copy }, i) => (
              <article key={title}>
                <div className="flow-step-number">0{i + 1}</div>
                <span className="flow-step-icon">
                  <Icon size={25} />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
          <Link
            className="flow-inline-link"
            href={workspace("Compute inspector")}
          >
            See a decision from the inside
            <ArrowRight size={16} />
          </Link>
        </section>
        <section className="flow-evidence" id="evidence">
          <div>
            <span className="flow-eyebrow">
              TRUST IS SOMETHING YOU CAN INSPECT
            </span>
            <h2>
              The numbers should
              <br />
              <em>tell the truth.</em>
            </h2>
            <p>
              Zero-LLM reuse is an application behavior. Prune optimization is a
              provider behavior. They belong in separate evidence trails.
            </p>
            <Link
              className="flow-inline-link"
              href={workspace("Impact ledger")}
            >
              Explore the Impact Ledger
              <ArrowRight size={16} />
            </Link>
          </div>
          <div className="flow-evidence-panel">
            <div>
              <span className="flow-evidence-icon">
                <Check size={18} />
              </span>
              <span>
                <strong>Measured stays measured.</strong>
                <small>
                  Recorded execution, local latency, and reuse events.
                </small>
              </span>
            </div>
            <div>
              <span className="flow-evidence-icon">
                <GitBranch size={18} />
              </span>
              <span>
                <strong>Estimated stays estimated.</strong>
                <small>
                  Policy cost estimates are never presented as paid invoices.
                </small>
              </span>
            </div>
            <div>
              <span className="flow-evidence-icon">
                <Activity size={18} />
              </span>
              <span>
                <strong>Unavailable stays unavailable.</strong>
                <small>
                  Live Prune connectivity and savings await genuine
                  verification.
                </small>
              </span>
            </div>
            <div className="flow-prune-note">
              <Activity size={21} />
              <div>
                <strong>Built for documented Prune integration.</strong>
                <p>
                  Server-side adapters. Explicit paid-run controls. No silent
                  fallback or invented receipts.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="flow-audiences">
          <div className="flow-section-heading">
            <span className="flow-eyebrow">
              PUBLIC WELFARE IS THE FIRST APPLICATION
            </span>
            <h2>
              Built around people.
              <br />
              <em>Engineered for shared knowledge.</em>
            </h2>
          </div>
          <div className="flow-audience-grid">
            <Link href="/citizen">
              <span>
                <Sprout size={27} />
              </span>
              <h3>For citizens & communities</h3>
              <p>
                Discover welfare samples, understand preliminary criteria, and
                find the official source for your next step.
              </p>
              <strong>
                Find guidance
                <ArrowRight size={16} />
              </strong>
            </Link>
            <Link href={workspace()}>
              <span>
                <Network size={27} />
              </span>
              <h3>For organizations & engineers</h3>
              <p>
                Inspect knowledge reuse, sharing boundaries, source updates,
                budgets, and reproducible local evaluations.
              </p>
              <strong>
                Open the workbench
                <ArrowRight size={16} />
              </strong>
            </Link>
          </div>
        </section>
        <section className="flow-faq" id="faq">
          <div className="flow-section-heading">
            <span className="flow-eyebrow">A LITTLE MORE CLARITY</span>
            <h2>
              Good questions.
              <br />
              <em>Clear answers.</em>
            </h2>
          </div>
          <div className="flow-faq-list">
            {faq.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={18} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="flow-final">
          <span className="flow-final-icon">
            <Sprout size={35} />
          </span>
          <span className="flow-eyebrow">
            ONE PERSON’S QUESTION. A THOUSAND PEOPLE’S BENEFIT.
          </span>
          <h2>
            Make the next answer
            <br />
            <em>a better starting point.</em>
          </h2>
          <p>
            Explore the infrastructure. Inspect the decisions.
            <br />
            See what responsible reuse can look like.
          </p>
          <Link className="flow-primary" href={workspace()}>
            Open JANASHARE AI
            <ArrowRight size={18} />
          </Link>
          <small>Local demonstration · No paid requests by default</small>
        </section>
      </main>
      <footer className="flow-footer">
        <div>
          <Link className="flow-wordmark" href="/">
            <span className="flow-logo">
              <Sprout size={22} />
            </span>
            <span>
              jana<span>share</span>
              <small>AI 2.0</small>
            </span>
          </Link>
          <p>
            Collective compute infrastructure
            <br />
            for social good.
          </p>
        </div>
        <div>
          <span>PLATFORM</span>
          <Link href={workspace("Compute inspector")}>Compute Inspector</Link>
          <Link href={workspace("Knowledge DNA")}>Knowledge DNA</Link>
          <Link href={workspace("Compute replay")}>Replay Laboratory</Link>
        </div>
        <div>
          <span>EXPLORE</span>
          <Link href="/citizen">Citizen workspace</Link>
          <Link href={workspace("About & methodology")}>
            Research & methodology
          </Link>
          <Link href={workspace("Settings")}>Privacy & integration status</Link>
        </div>
        <div className="flow-footer-bottom">
          <span>© 2026 JANASHARE AI · Independent civic technology</span>
          <span>Not a government service. Demonstration data is labeled.</span>
        </div>
      </footer>
    </div>
  );
}
