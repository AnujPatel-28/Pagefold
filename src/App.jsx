import { useEffect, useMemo, useState } from "react";
import { api, waitForJob } from "./api.js";

const SANDBOX = "allow-scripts allow-forms";

function PreviewFrame({ html, title }) {
  return (
    <iframe
      title={title}
      className="preview-frame"
      sandbox={SANDBOX}
      srcDoc={html || "<p style='font-family:sans-serif;padding:24px'>Generate a prototype to preview it here.</p>"}
    />
  );
}

function CompareSlider({ beforeHtml, afterHtml }) {
  const [value, setValue] = useState(50);
  return (
    <div className="compare">
      <div className="compare-stage">
        <div className="compare-layer">
          <PreviewFrame html={afterHtml} title="After prototype" />
        </div>
        <div className="compare-layer compare-before" style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}>
          <PreviewFrame html={beforeHtml} title="Before prototype" />
        </div>
        <div className="compare-handle" style={{ left: `${value}%` }} />
      </div>
      <label className="compare-slider">
        Before
        <input
          type="range"
          min="0"
          max="100"
          value={value}
          onChange={(event) => setValue(Number(event.target.value))}
        />
        After
      </label>
    </div>
  );
}

export default function App() {
  const [status, setStatus] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [activeVersionId, setActiveVersionId] = useState(null);
  const [compare, setCompare] = useState(false);
  const [viewport, setViewport] = useState("desktop");
  const [panel, setPanel] = useState("briefs");
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [secret, setSecret] = useState("");
  const [showLogin, setShowLogin] = useState(false);

  const selected = detail?.project || projects.find((item) => item.id === selectedId) || null;
  const versions = detail?.versions || [];
  const activeVersion = versions.find((item) => item.id === activeVersionId) || versions.at(-1) || null;
  const previousVersion = activeVersion
    ? versions.filter((item) => item.number < activeVersion.number).at(-1)
    : null;

  async function refreshStatus() {
    const next = await api.status();
    setStatus(next);
    return next;
  }

  async function refreshProjects(keepId) {
    const body = await api.projects();
    setProjects(body.projects);
    const nextId = keepId || selectedId || body.projects[0]?.id || null;
    setSelectedId(nextId);
    return nextId;
  }

  async function loadProject(id) {
    if (!id) {
      setDetail(null);
      return;
    }
    const body = await api.project(id);
    setDetail(body);
    setActiveVersionId(body.versions.at(-1)?.id || null);
  }

  useEffect(() => {
    (async () => {
      try {
        await refreshStatus();
        const id = await refreshProjects();
        await loadProject(id);
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedId) loadProject(selectedId).catch((err) => setError(err.message));
  }, [selectedId]);

  const demoBanner = useMemo(() => {
    if (!status) return "Loading Pagefold…";
    if (status.owner && !status.demoOnly) return "Studio unlocked. Live Box briefs stay private to this owner session.";
    return status.demoLabel;
  }, [status]);

  async function runJob(starter) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { job: started } = await starter();
      setJob(started);
      const finished = await waitForJob(started.id, setJob);
      if (finished.status === "error") throw new Error(finished.error);
      await loadProject(selectedId);
      setPanel("agent");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onLogin(event) {
    event.preventDefault();
    setError("");
    try {
      await api.login(secret);
      setSecret("");
      setShowLogin(false);
      await refreshStatus();
      const id = await refreshProjects();
      await loadProject(id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function onSync() {
    setBusy(true);
    setError("");
    try {
      const result = await api.sync();
      setNotice(`Synced ${result.count} Box brief${result.count === 1 ? "" : "s"}. Original files were left unchanged.`);
      const id = await refreshProjects(result.projects[0]?.id);
      await loadProject(id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="fold" aria-hidden="true" />
          <div>
            <strong>Pagefold</strong>
            <p>Briefs into cited prototypes</p>
          </div>
        </div>
        <div className="top-actions">
          <span className={`pill ${status?.owner ? "live" : "demo"}`}>
            {status?.owner && !status?.demoOnly ? "Studio unlocked" : "Demo data"}
          </span>
          {status?.owner ? (
            <button type="button" className="ghost" onClick={async () => { await api.logout(); await refreshStatus(); const id = await refreshProjects(); await loadProject(id); }}>
              Lock studio
            </button>
          ) : (
            <button type="button" className="ghost" onClick={() => setShowLogin((value) => !value)} disabled={status?.demoOnly}>
              Unlock studio
            </button>
          )}
        </div>
      </header>

      <div className="banner">{demoBanner}</div>
      {error ? <div className="banner error">{error}</div> : null}
      {notice ? <div className="banner notice">{notice}</div> : null}

      {showLogin ? (
        <form className="login" onSubmit={onLogin}>
          <label>
            Owner secret
            <input value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="off" />
          </label>
          <button type="submit">Unlock live Box and Grok</button>
          <p>Unauthenticated visitors can use demo briefs only. The secret is printed at server start and stored in data/owner-secret.</p>
        </form>
      ) : null}

      <nav className="mobile-tabs">
        <button type="button" className={panel === "briefs" ? "active" : ""} onClick={() => setPanel("briefs")}>Briefs</button>
        <button type="button" className={panel === "preview" ? "active" : ""} onClick={() => setPanel("preview")}>Prototype</button>
        <button type="button" className={panel === "agent" ? "active" : ""} onClick={() => setPanel("agent")}>Agent</button>
      </nav>

      <main className="workspace">
        <aside className={`panel briefs ${panel === "briefs" ? "show" : ""}`}>
          <div className="panel-head">
            <h2>Briefs</h2>
            {status?.owner ? (
              <button type="button" onClick={onSync} disabled={busy}>Sync Box</button>
            ) : (
              <span className="muted">Demo inbox</span>
            )}
          </div>
          <ul className="brief-list">
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className={project.id === selectedId ? "selected" : ""}
                  onClick={() => {
                    setSelectedId(project.id);
                    setPanel("preview");
                  }}
                >
                  <strong>{project.clientName}</strong>
                  <span>{project.title}</span>
                  <em>{project.demo ? "Demo data" : "Box"} · {project.status}</em>
                </button>
              </li>
            ))}
          </ul>
          {selected ? (
            <article className="brief-body">
              <h3>{selected.briefFilename || "Brief"}</h3>
              {selected.demo ? <p className="demo-chip">Demo data — fictional client brief</p> : null}
              <pre>{selected.briefText}</pre>
              {selected.feedbackText ? (
                <>
                  <h3>{selected.feedbackFilename || "Feedback"}</h3>
                  <pre>{selected.feedbackText}</pre>
                </>
              ) : null}
            </article>
          ) : null}
        </aside>

        <section className={`panel preview ${panel === "preview" ? "show" : ""}`}>
          <div className="panel-head">
            <h2>Prototype</h2>
            <div className="preview-tools">
              <button type="button" className={viewport === "desktop" ? "active" : ""} onClick={() => setViewport("desktop")}>Desktop</button>
              <button type="button" className={viewport === "mobile" ? "active" : ""} onClick={() => setViewport("mobile")}>Mobile</button>
              <button type="button" className={compare ? "active" : ""} onClick={() => setCompare((value) => !value)} disabled={!previousVersion}>
                Compare
              </button>
            </div>
          </div>
          <div className={`stage ${viewport}`}>
            {compare && previousVersion && activeVersion ? (
              <CompareSlider beforeHtml={previousVersion.html} afterHtml={activeVersion.html} />
            ) : (
              <PreviewFrame html={activeVersion?.html} title="Prototype preview" />
            )}
          </div>
          <div className="preview-actions">
            <button type="button" onClick={() => runJob(() => api.generate(selectedId))} disabled={!selectedId || busy}>
              {versions.length ? "Generate again" : "Generate prototype"}
            </button>
            <button
              type="button"
              onClick={() => runJob(() => api.revise(selectedId))}
              disabled={!selectedId || !selected?.feedbackText || versions.length === 0 || busy}
            >
              Apply feedback
            </button>
            <button
              type="button"
              className="approve"
              disabled={!activeVersion || busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const result = await api.approve(activeVersion.id);
                  setNotice(
                    result.demo
                      ? "Approved in demo mode. Nothing was written to Box."
                      : `Approved. Saved ${result.files.htmlName} and ${result.files.logName} as new Box files.`,
                  );
                  await loadProject(selectedId);
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Approve
            </button>
            <button
              type="button"
              className="reject"
              disabled={!activeVersion || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.reject(activeVersion.id);
                  setNotice("Version rejected. History is unchanged.");
                  await loadProject(selectedId);
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Reject
            </button>
          </div>
        </section>

        <aside className={`panel agent ${panel === "agent" ? "show" : ""}`}>
          <div className="panel-head">
            <h2>Agent</h2>
            <span className="muted">{activeVersion ? `Version ${activeVersion.number}` : "Idle"}</span>
          </div>
          <ol className="steps">
            {(job?.steps || activeVersion?.steps || ["Choose a brief and generate a prototype."]).map((step, index) => (
              <li key={`${step}-${index}`}>{step}</li>
            ))}
          </ol>
          {job?.status === "running" ? <p className="muted">Working…</p> : null}

          <h3>Cited decisions</h3>
          <ul className="decisions">
            {(activeVersion?.decisions || []).map((item, index) => (
              <li key={`${item.decision}-${index}`}>
                <strong>{item.decision}</strong>
                <blockquote>{item.briefQuote}</blockquote>
              </li>
            ))}
          </ul>

          {activeVersion?.comments?.length ? (
            <>
              <h3>Feedback</h3>
              <ul className="comments">
                {activeVersion.comments.map((item, index) => (
                  <li key={`${item.comment}-${index}`} className={item.status}>
                    <em>{item.status === "addressed" ? "Addressed" : "Needs clarification"}</em>
                    <p>{item.comment}</p>
                    <span>{item.note}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <h3>Version history</h3>
          <ul className="history">
            {versions.map((version) => (
              <li key={version.id}>
                <button
                  type="button"
                  className={version.id === activeVersion?.id ? "selected" : ""}
                  onClick={() => setActiveVersionId(version.id)}
                >
                  v{version.number} · {version.status}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}
