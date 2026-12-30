import { newId, slugify } from "./ids.js";
import { DEMO_PROJECTS } from "./demo-data.js";
import { generateDemoVersion } from "./demo-generate.js";
import { generatePrompt, revisePrompt } from "./prompts.js";
import { GENERATE_SCHEMA, REVISE_SCHEMA, invokeGrok } from "./grok.js";
import { BoxClient, classifyInboxFile, discoverBoxConnector } from "./box.js";
import { sanitizePrototypeHtml } from "./sanitize.js";

function now() {
  return Date.now();
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function serializeProject(row) {
  return {
    id: row.id,
    source: row.source,
    slug: row.slug,
    title: row.title,
    clientName: row.client_name,
    briefText: row.brief_text,
    briefFilename: row.brief_filename,
    feedbackText: row.feedback_text,
    feedbackFilename: row.feedback_filename,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    demo: row.source === "demo",
  };
}

export function serializeVersion(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    number: row.number,
    html: row.html,
    decisions: parseJson(row.decisions_json, []),
    comments: parseJson(row.comments_json, []),
    steps: parseJson(row.steps_json, []),
    status: row.status,
    createdAt: row.created_at,
  };
}

export function seedDemoProjects(db) {
  const existing = db.prepare("SELECT COUNT(*) AS count FROM projects WHERE source = 'demo'").get();
  if (existing.count > 0) return;
  const insert = db.prepare(`
    INSERT INTO projects (
      id, source, slug, title, client_name, brief_text, brief_filename,
      feedback_text, feedback_filename, status, created_at, updated_at
    ) VALUES (?, 'demo', ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)
  `);
  const ts = now();
  for (const project of DEMO_PROJECTS) {
    insert.run(
      newId("prj"),
      project.slug,
      project.title,
      project.clientName,
      project.briefText,
      project.briefFilename,
      project.feedbackText,
      project.feedbackFilename,
      ts,
      ts,
    );
  }
}

export function listProjects(db, { source }) {
  const rows = source
    ? db.prepare("SELECT * FROM projects WHERE source = ? ORDER BY updated_at DESC").all(source)
    : db.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all();
  return rows.map(serializeProject);
}

export function getProject(db, id) {
  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
  return row ? serializeProject(row) : null;
}

export function listVersions(db, projectId) {
  return db
    .prepare("SELECT * FROM versions WHERE project_id = ? ORDER BY number ASC")
    .all(projectId)
    .map(serializeVersion);
}

export function getVersion(db, id) {
  const row = db.prepare("SELECT * FROM versions WHERE id = ?").get(id);
  return row ? serializeVersion(row) : null;
}

function nextVersionNumber(db, projectId) {
  const row = db.prepare("SELECT MAX(number) AS max FROM versions WHERE project_id = ?").get(projectId);
  return (row?.max || 0) + 1;
}

function saveVersion(db, projectId, payload, status = "draft") {
  const id = newId("ver");
  const number = nextVersionNumber(db, projectId);
  db.prepare(`
    INSERT INTO versions (
      id, project_id, number, html, decisions_json, comments_json, steps_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    projectId,
    number,
    sanitizePrototypeHtml(payload.html),
    JSON.stringify(payload.decisions || []),
    JSON.stringify(payload.comments || []),
    JSON.stringify(payload.steps || []),
    status,
    now(),
  );
  db.prepare("UPDATE projects SET status = ?, updated_at = ? WHERE id = ?").run("in_review", now(), projectId);
  return getVersion(db, id);
}

function createJob(db, projectId, kind) {
  const id = newId("job");
  const ts = now();
  db.prepare(`
    INSERT INTO jobs (id, project_id, kind, status, steps_json, created_at, updated_at)
    VALUES (?, ?, ?, 'running', '[]', ?, ?)
  `).run(id, projectId, kind, ts, ts);
  return id;
}

function updateJob(db, jobId, patch) {
  const current = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId);
  const steps = patch.steps ?? parseJson(current.steps_json, []);
  db.prepare(`
    UPDATE jobs SET status = ?, steps_json = ?, error = ?, result_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.status ?? current.status,
    JSON.stringify(steps),
    patch.error ?? current.error,
    patch.result ? JSON.stringify(patch.result) : current.result_json,
    now(),
    jobId,
  );
}

export function getJob(db, id) {
  const row = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id);
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    kind: row.kind,
    status: row.status,
    steps: parseJson(row.steps_json, []),
    error: row.error,
    result: row.result_json ? parseJson(row.result_json, null) : null,
  };
}

function assertGeneratePayload(payload) {
  if (!payload || typeof payload.html !== "string" || payload.html.trim().length < 20) {
    throw new Error("Generator did not return usable HTML");
  }
  if (!Array.isArray(payload.decisions) || payload.decisions.length === 0) {
    throw new Error("Generator did not return cited decisions");
  }
  for (const decision of payload.decisions) {
    if (!decision.decision || !decision.briefQuote) {
      throw new Error("Each decision needs a brief citation");
    }
  }
}

async function runDemoGeneration(db, project, kind) {
  const versions = listVersions(db, project.id);
  const number = kind === "revise" ? Math.max(2, versions.length + 1) : 1;
  const generated = generateDemoVersion(project.slug, number);
  assertGeneratePayload(generated);
  return generated;
}

async function runLiveGeneration(config, project, kind, previousHtml) {
  const prompt =
    kind === "revise"
      ? revisePrompt({
          title: project.title,
          clientName: project.clientName,
          briefText: project.briefText,
          previousHtml,
          feedbackText: project.feedbackText || "",
        })
      : generatePrompt({
          title: project.title,
          clientName: project.clientName,
          briefText: project.briefText,
        });
  const payload = await invokeGrok({
    bin: config.grokBin,
    prompt,
    schema: kind === "revise" ? REVISE_SCHEMA : GENERATE_SCHEMA,
    timeoutMs: config.grokTimeoutMs,
  });
  assertGeneratePayload(payload);
  if (kind === "revise" && !Array.isArray(payload.comments)) {
    throw new Error("Revision did not mark feedback comments");
  }
  return payload;
}

export async function startGeneration({ db, config, projectId, kind, live }) {
  const project = getProject(db, projectId);
  if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });
  if (kind === "revise" && !project.feedbackText) {
    throw Object.assign(new Error("No feedback is available for this brief"), { status: 400 });
  }
  const versions = listVersions(db, projectId);
  if (kind === "revise" && versions.length === 0) {
    throw Object.assign(new Error("Generate a first version before revising"), { status: 400 });
  }

  const jobId = createJob(db, projectId, kind);
  const steps = ["Queued the design pass."];
  updateJob(db, jobId, { steps });

  queueMicrotask(async () => {
    try {
      steps.push(project.source === "demo" ? "Using labeled demo data." : "Reading the client brief.");
      updateJob(db, jobId, { steps: [...steps] });
      let payload;
      if (project.source === "demo" || !live) {
        payload = await runDemoGeneration(db, project, kind);
      } else {
        steps.push("Asking Grok through the local CLI.");
        updateJob(db, jobId, { steps: [...steps] });
        const previous = versions.at(-1);
        payload = await runLiveGeneration(config, project, kind, previous?.html || "");
      }
      steps.push(...(payload.steps || []));
      const version = saveVersion(db, projectId, payload, "draft");
      updateJob(db, jobId, {
        status: "done",
        steps,
        result: { versionId: version.id, versionNumber: version.number },
      });
    } catch (error) {
      updateJob(db, jobId, { status: "error", steps, error: error.message });
    }
  });

  return getJob(db, jobId);
}

export function rejectVersion(db, versionId) {
  const version = getVersion(db, versionId);
  if (!version) throw Object.assign(new Error("Version not found"), { status: 404 });
  db.prepare("UPDATE versions SET status = 'rejected' WHERE id = ?").run(versionId);
  db.prepare("UPDATE projects SET status = 'rejected', updated_at = ? WHERE id = ?").run(now(), version.projectId);
  return getVersion(db, versionId);
}

function changelogMarkdown(project, version) {
  const decisions = version.decisions
    .map((item, index) => `${index + 1}. ${item.decision}\n   Brief: "${item.briefQuote}"`)
    .join("\n");
  const comments = (version.comments || [])
    .map((item) => `- [${item.status}] ${item.comment}\n  ${item.note}`)
    .join("\n");
  return `# ${project.title} — approved version ${version.number}

Client: ${project.clientName}
Approved at: ${new Date().toISOString()}
Source brief: ${project.briefFilename || "local brief"}

## Design decisions
${decisions || "None recorded."}

## Feedback
${comments || "No feedback on this version."}

Original Box files were left unchanged. This changelog and the approved HTML were uploaded as new files.
`;
}

export async function approveVersion({ db, config, versionId, liveBox }) {
  const version = getVersion(db, versionId);
  if (!version) throw Object.assign(new Error("Version not found"), { status: 404 });
  const project = getProject(db, version.projectId);
  db.prepare("UPDATE versions SET status = 'approved' WHERE id = ?").run(versionId);
  db.prepare("UPDATE projects SET status = 'approved', updated_at = ? WHERE id = ?").run(now(), project.id);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const htmlName = `${project.slug}-v${version.number}-approved-${stamp}.html`;
  const logName = `${project.slug}-v${version.number}-changelog-${stamp}.md`;
  const changelog = changelogMarkdown(project, version);

  let uploaded = null;
  if (liveBox && project.source === "box") {
    const connector = await discoverBoxConnector({ gatewayOverride: config.boxGateway });
    if (connector.match !== "connected") {
      throw Object.assign(new Error(connector.nextStep || "Box connector is not available"), { status: 503 });
    }
    const client = new BoxClient({ gatewayBaseUrl: connector.gatewayBaseUrl });
    const folderId = await client.ensureFolderPath(config.boxApproved);
    const htmlFile = await client.uploadNewFile({
      folderId,
      name: htmlName,
      content: version.html,
      contentType: "text/html; charset=utf-8",
    });
    const logFile = await client.uploadNewFile({
      folderId,
      name: logName,
      content: changelog,
      contentType: "text/markdown; charset=utf-8",
    });
    uploaded = { folderId, htmlFile, logFile };
  }

  return {
    version: getVersion(db, versionId),
    files: { htmlName, logName, changelog },
    uploaded,
    demo: project.source === "demo",
  };
}

export async function syncBoxInbox({ db, config }) {
  const connector = await discoverBoxConnector({ gatewayOverride: config.boxGateway });
  if (connector.match !== "connected") {
    throw Object.assign(new Error(connector.nextStep || "Box connector is not available"), { status: 503 });
  }
  const client = new BoxClient({ gatewayBaseUrl: connector.gatewayBaseUrl });
  const folderId = await client.ensureFolderPath(config.boxInbox);
  const items = await client.listFolder(folderId);
  const grouped = new Map();

  for (const item of items) {
    if (item.type !== "file") continue;
    const classified = classifyInboxFile(item.name);
    if (!classified) continue;
    const slug = slugify(classified.slug);
    if (!grouped.has(slug)) grouped.set(slug, { slug, brief: null, feedback: null });
    const text = await client.downloadText(item.id);
    grouped.get(slug)[classified.kind] = {
      id: String(item.id),
      name: item.name,
      text,
    };
  }

  const upsert = db.prepare(`
    INSERT INTO projects (
      id, source, slug, title, client_name, brief_text, brief_filename, brief_box_id,
      feedback_text, feedback_filename, feedback_box_id, status, created_at, updated_at
    ) VALUES (?, 'box', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      brief_text = excluded.brief_text,
      feedback_text = excluded.feedback_text,
      feedback_filename = excluded.feedback_filename,
      feedback_box_id = excluded.feedback_box_id,
      updated_at = excluded.updated_at
  `);

  const synced = [];
  for (const group of grouped.values()) {
    if (!group.brief) continue;
    const existing = db.prepare("SELECT * FROM projects WHERE source = 'box' AND slug = ?").get(group.slug);
    const id = existing?.id || newId("prj");
    const title = existing?.title || group.brief.name.replace(/[-_ ]brief\.(txt|md|markdown)$/i, "");
    const ts = now();
    if (existing) {
      db.prepare(`
        UPDATE projects SET brief_text = ?, brief_filename = ?, brief_box_id = ?,
          feedback_text = ?, feedback_filename = ?, feedback_box_id = ?, updated_at = ?
        WHERE id = ?
      `).run(
        group.brief.text,
        group.brief.name,
        group.brief.id,
        group.feedback?.text || existing.feedback_text,
        group.feedback?.name || existing.feedback_filename,
        group.feedback?.id || existing.feedback_box_id,
        ts,
        id,
      );
    } else {
      upsert.run(
        id,
        group.slug,
        title,
        title,
        group.brief.text,
        group.brief.name,
        group.brief.id,
        group.feedback?.text || null,
        group.feedback?.name || null,
        group.feedback?.id || null,
        ts,
        ts,
      );
    }
    synced.push(getProject(db, id));
  }

  return { folderId, count: synced.length, projects: synced, connector };
}
