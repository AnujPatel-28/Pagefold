import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cookieFrom, jsonFetch, startMockBox, startTestApp } from "./helpers.js";

const mockGrok = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "mock-grok.js");
chmodSync(mockGrok, 0o755);

async function waitJob(baseUrl, jobId, cookie) {
  for (let i = 0; i < 40; i += 1) {
    const { body } = await jsonFetch(`${baseUrl}/api/jobs/${jobId}`, {
      headers: cookie ? { Cookie: cookie } : {},
    });
    if (body.job?.status === "done" || body.job?.status === "error") return body.job;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("job timed out");
}

test("unauthenticated visitors only see demo projects and cannot sync Box", async () => {
  const app = await startTestApp();
  try {
    const projects = await jsonFetch(`${app.baseUrl}/api/projects`);
    assert.equal(projects.response.status, 200);
    assert.equal(projects.body.demo, true);
    assert.ok(projects.body.projects.length >= 3);
    assert.ok(projects.body.projects.every((project) => project.source === "demo"));

    const sync = await jsonFetch(`${app.baseUrl}/api/box/sync`, { method: "POST", body: "{}" });
    assert.equal(sync.response.status, 401);

    const status = await jsonFetch(`${app.baseUrl}/api/status`);
    assert.equal(status.body.owner, false);
    assert.equal(status.body.box.match, "locked");
    assert.equal(status.body.grok.locked, true);
  } finally {
    await app.close();
  }
});

test("demo generate, revise, compare history, reject, and approve stay off Box", async () => {
  const app = await startTestApp();
  try {
    const projects = await jsonFetch(`${app.baseUrl}/api/projects`);
    const project = projects.body.projects.find((item) => item.slug === "northline-ceramics");
    const generated = await jsonFetch(`${app.baseUrl}/api/projects/${project.id}/generate`, {
      method: "POST",
      body: "{}",
    });
    assert.equal(generated.response.status, 202);
    const firstJob = await waitJob(app.baseUrl, generated.body.job.id);
    assert.equal(firstJob.status, "done");

    const revised = await jsonFetch(`${app.baseUrl}/api/projects/${project.id}/revise`, {
      method: "POST",
      body: "{}",
    });
    const secondJob = await waitJob(app.baseUrl, revised.body.job.id);
    assert.equal(secondJob.status, "done");

    const detail = await jsonFetch(`${app.baseUrl}/api/projects/${project.id}`);
    assert.equal(detail.body.versions.length, 2);
    assert.match(detail.body.versions[0].html, /Clay, fired slowly on the lake/);
    assert.equal(detail.body.versions[1].comments.some((item) => item.status === "needs_clarification"), true);
    assert.ok(detail.body.versions[0].decisions[0].briefQuote);

    const rejected = await jsonFetch(`${app.baseUrl}/api/versions/${detail.body.versions[1].id}/reject`, {
      method: "POST",
      body: "{}",
    });
    assert.equal(rejected.body.version.status, "rejected");

    const approved = await jsonFetch(`${app.baseUrl}/api/versions/${detail.body.versions[0].id}/approve`, {
      method: "POST",
      body: "{}",
    });
    assert.equal(approved.response.status, 200);
    assert.equal(approved.body.demo, true);
    assert.equal(approved.body.uploaded, null);
  } finally {
    await app.close();
  }
});

test("owner can sync mock Box, generate with mock Grok, and approve new files only", async () => {
  const box = await startMockBox();
  const briefId = box.seedFile({
    parentPath: "Pagefold/Inbox",
    name: "studio-brief.md",
    content: "A quiet studio site with a Shop section.",
  });
  box.seedFile({
    parentPath: "Pagefold/Inbox",
    name: "studio-feedback.md",
    content: "Please add a workshop sentence.",
  });

  const app = await startTestApp({
    PAGEFOLD_BOX_GATEWAY: box.baseUrl,
    PAGEFOLD_GROK_BIN: mockGrok,
  });

  try {
    const login = await jsonFetch(`${app.baseUrl}/api/auth/login`, {
      method: "POST",
      body: JSON.stringify({ secret: "test-owner-secret" }),
    });
    assert.equal(login.response.status, 200);
    const cookie = cookieFrom(login.response);

    const sync = await jsonFetch(`${app.baseUrl}/api/box/sync`, {
      method: "POST",
      body: "{}",
      headers: { Cookie: cookie },
    });
    assert.equal(sync.response.status, 200);
    assert.equal(sync.body.count, 1);

    const live = sync.body.projects[0];
    const hidden = await jsonFetch(`${app.baseUrl}/api/projects/${live.id}`);
    assert.equal(hidden.response.status, 401);

    const generated = await jsonFetch(`${app.baseUrl}/api/projects/${live.id}/generate`, {
      method: "POST",
      body: "{}",
      headers: { Cookie: cookie },
    });
    const job = await waitJob(app.baseUrl, generated.body.job.id, cookie);
    assert.equal(job.status, "done", job.error);

    const detail = await jsonFetch(`${app.baseUrl}/api/projects/${live.id}`, {
      headers: { Cookie: cookie },
    });
    const versionId = detail.body.versions[0].id;
    const approved = await jsonFetch(`${app.baseUrl}/api/versions/${versionId}/approve`, {
      method: "POST",
      body: "{}",
      headers: { Cookie: cookie },
    });
    assert.equal(approved.response.status, 200);
    assert.ok(approved.body.uploaded.htmlFile.id);
    assert.ok(approved.body.uploaded.logFile.id);
    assert.equal(box.files.get(briefId).content, "A quiet studio site with a Shop section.");
    assert.equal(box.uploads.length, 2);
  } finally {
    await app.close();
    await box.close();
  }
});

test("demo-only mode refuses owner login", async () => {
  const app = await startTestApp({ PAGEFOLD_DEMO_ONLY: "1" });
  try {
    const login = await jsonFetch(`${app.baseUrl}/api/auth/login`, {
      method: "POST",
      body: JSON.stringify({ secret: "test-owner-secret" }),
    });
    assert.equal(login.response.status, 403);
  } finally {
    await app.close();
  }
});
