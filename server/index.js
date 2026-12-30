import express from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import {
  clearSessionCookie,
  createSession,
  destroySession,
  ensureOwnerSecret,
  readSession,
  sessionCookie,
  sessionFromRequest,
  verifyOwnerSecret,
} from "./auth.js";
import {
  approveVersion,
  getJob,
  getProject,
  getVersion,
  listProjects,
  listVersions,
  rejectVersion,
  seedDemoProjects,
  startGeneration,
  syncBoxInbox,
} from "./agent.js";
import { discoverBoxConnector } from "./box.js";
import { grokAvailable } from "./grok.js";

export async function createApp(overrides = {}) {
  const config = { ...loadConfig(overrides.env || process.env), ...overrides.config };
  const db = overrides.db || openDb(config.dbPath);
  seedDemoProjects(db);
  const owner = ensureOwnerSecret(db, config);

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));

  function isOwner(req) {
    return Boolean(readSession(db, sessionFromRequest(req)));
  }

  function requireOwner(req, res, next) {
    if (config.demoOnly) {
      res.status(403).json({ error: "This Pagefold instance is running in demo-only mode." });
      return;
    }
    if (!isOwner(req)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    next();
  }

  function projectOr404(req, res) {
    const project = getProject(db, req.params.id);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return null;
    }
    if (project.source === "box" && !isOwner(req)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return null;
    }
    return project;
  }

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, name: "pagefold" });
  });

  app.get("/api/status", async (req, res) => {
    const ownerSession = isOwner(req);
    let box = { match: "locked", gatewayBaseUrl: null };
    let grok = { available: false };
    if (ownerSession && !config.demoOnly) {
      box = await discoverBoxConnector({ gatewayOverride: config.boxGateway });
      grok = { available: await grokAvailable(config.grokBin), bin: config.grokBin };
    }
    res.json({
      demoOnly: config.demoOnly,
      owner: ownerSession,
      demoLabel: "Demo data — fictional client briefs, not from Box.",
      box: ownerSession ? box : { match: "locked" },
      grok: ownerSession ? grok : { available: false, locked: true },
    });
  });

  app.post("/api/auth/login", (req, res) => {
    if (config.demoOnly) {
      res.status(403).json({ error: "Demo-only mode keeps live Box and Grok locked." });
      return;
    }
    const secret = String(req.body?.secret || "");
    if (!verifyOwnerSecret(db, secret)) {
      res.status(401).json({ error: "That owner secret did not match." });
      return;
    }
    const token = createSession(db, config.sessionTtlMs);
    res.setHeader("Set-Cookie", sessionCookie(token, Math.floor(config.sessionTtlMs / 1000)));
    res.json({ ok: true });
  });

  app.post("/api/auth/logout", (req, res) => {
    destroySession(db, sessionFromRequest(req));
    res.setHeader("Set-Cookie", clearSessionCookie());
    res.json({ ok: true });
  });

  app.get("/api/demo/projects", (_req, res) => {
    res.json({
      demo: true,
      label: "Demo data — fictional client briefs, not from Box.",
      projects: listProjects(db, { source: "demo" }),
    });
  });

  app.get("/api/projects", (req, res) => {
    if (!isOwner(req) || config.demoOnly) {
      res.json({
        demo: true,
        projects: listProjects(db, { source: "demo" }),
      });
      return;
    }
    res.json({
      demo: false,
      projects: listProjects(db),
    });
  });

  app.get("/api/projects/:id", (req, res) => {
    const project = projectOr404(req, res);
    if (!project) return;
    res.json({ project, versions: listVersions(db, project.id) });
  });

  app.post("/api/projects/:id/generate", async (req, res) => {
    const project = projectOr404(req, res);
    if (!project) return;
    const live = project.source === "box";
    if (live && (!isOwner(req) || config.demoOnly)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    try {
      const job = await startGeneration({
        db,
        config,
        projectId: project.id,
        kind: "generate",
        live,
      });
      res.status(202).json({ job });
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  app.post("/api/projects/:id/revise", async (req, res) => {
    const project = projectOr404(req, res);
    if (!project) return;
    const live = project.source === "box";
    if (live && (!isOwner(req) || config.demoOnly)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    try {
      const job = await startGeneration({
        db,
        config,
        projectId: project.id,
        kind: "revise",
        live,
      });
      res.status(202).json({ job });
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  app.get("/api/jobs/:id", (req, res) => {
    const job = getJob(db, req.params.id);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    const project = getProject(db, job.projectId);
    if (project?.source === "box" && !isOwner(req)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    res.json({ job });
  });

  app.post("/api/versions/:id/reject", (req, res) => {
    const version = getVersion(db, req.params.id);
    if (!version) {
      res.status(404).json({ error: "Version not found" });
      return;
    }
    const project = getProject(db, version.projectId);
    if (project?.source === "box" && !isOwner(req)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    res.json({ version: rejectVersion(db, version.id) });
  });

  app.post("/api/versions/:id/approve", async (req, res) => {
    const version = getVersion(db, req.params.id);
    if (!version) {
      res.status(404).json({ error: "Version not found" });
      return;
    }
    const project = getProject(db, version.projectId);
    if (project?.source === "box" && (!isOwner(req) || config.demoOnly)) {
      res.status(401).json({ error: "Owner sign-in required for live Box files and Grok usage." });
      return;
    }
    try {
      const result = await approveVersion({
        db,
        config,
        versionId: version.id,
        liveBox: project.source === "box",
      });
      res.json(result);
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  app.post("/api/box/sync", requireOwner, async (_req, res) => {
    try {
      const result = await syncBoxInbox({ db, config });
      res.json(result);
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  const dist = join(config.root, "dist");
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(join(dist, "index.html"));
    });
  }

  return { app, db, config, owner };
}

export async function startServer(overrides = {}) {
  const created = await createApp(overrides);
  const server = created.app.listen(created.config.port, created.config.host, () => {
    const url = `http://${created.config.host}:${created.config.port}`;
    console.log(`Pagefold listening on ${url}`);
    if (created.config.demoOnly) {
      console.log("Demo-only mode: live Box files and Grok stay locked.");
    } else if (created.owner.secret) {
      console.log("Owner secret generated. Unlock live Box and Grok with this value:");
      console.log(created.owner.secret);
      console.log(`Also stored in ${created.config.dataDir}/owner-secret`);
    } else {
      console.log("Owner secret loaded. Demo mode stays available without signing in.");
    }
  });
  return { ...created, server };
}

const isDirect = process.argv[1] && fileURLToPathSafe(process.argv[1]).endsWith("/server/index.js");
if (isDirect) {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

function fileURLToPathSafe(value) {
  return value.startsWith("file:") ? new URL(value).pathname : value;
}
