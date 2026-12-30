import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { createApp } from "../server/index.js";

export function tempDir() {
  return mkdtempSync(join(tmpdir(), "pagefold-test-"));
}

export async function startTestApp(extraEnv = {}) {
  const dataDir = tempDir();
  const created = await createApp({
    env: {
      ...process.env,
      PAGEFOLD_DATA_DIR: dataDir,
      PAGEFOLD_DB_PATH: join(dataDir, "test.sqlite"),
      PAGEFOLD_OWNER_SECRET: "test-owner-secret",
      PORT: "0",
      HOST: "127.0.0.1",
      ...extraEnv,
    },
  });
  const server = await new Promise((resolve) => {
    const listener = created.app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  const { port } = server.address();
  return {
    ...created,
    server,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export async function jsonFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

export function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() || [];
  return raw.map((item) => item.split(";")[0]).join("; ");
}

export async function startMockBox() {
  const files = new Map();
  const folders = new Map([["0", { id: "0", name: "root", parent: null }]]);
  let nextId = 100;
  const uploads = [];

  function list(folderId) {
    const entries = [];
    for (const folder of folders.values()) {
      if (folder.parent === folderId) entries.push({ id: folder.id, type: "folder", name: folder.name });
    }
    for (const file of files.values()) {
      if (file.parent === folderId) entries.push({ id: file.id, type: "file", name: file.name });
    }
    return entries;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const path = url.pathname.replace(/^\/+/, "");

    if (req.headers.authorization) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "gateway calls must not send Authorization" }));
      return;
    }

    const folderItems = path.match(/^2\.0\/folders\/([^/]+)\/items$/);
    if (req.method === "GET" && folderItems) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ entries: list(folderItems[1]), next_marker: null }));
      return;
    }

    const download = path.match(/^2\.0\/files\/([^/]+)\/content$/);
    if (req.method === "GET" && download) {
      const file = files.get(download[1]);
      if (!file) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end(file.content);
      return;
    }

    if (req.method === "POST" && path === "2.0/folders") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const id = String(nextId++);
      folders.set(id, { id, name: body.name, parent: String(body.parent.id) });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id, name: body.name, type: "folder" }));
      return;
    }

    if (req.method === "POST" && path === "upload/files/content") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      const attrMatch = raw.match(/name="attributes"\r\n\r\n([\s\S]*?)\r\n--/);
      const fileMatch = raw.match(/name="file"; filename="([^"]+)"\r\nContent-Type:[^\r]+\r\n\r\n([\s\S]*?)\r\n--/);
      if (!attrMatch || !fileMatch || raw.indexOf('name="attributes"') > raw.indexOf('name="file"')) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ code: "metadata_after_file_contents" }));
        return;
      }
      const attributes = JSON.parse(attrMatch[1]);
      const id = String(nextId++);
      files.set(id, {
        id,
        name: attributes.name,
        parent: String(attributes.parent.id),
        content: fileMatch[2],
      });
      uploads.push({ id, name: attributes.name, parent: String(attributes.parent.id) });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ entries: [{ id, name: attributes.name, type: "file" }] }));
      return;
    }

    if (req.method === "POST" && path.includes("/content") && path.startsWith("upload/files/")) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Pagefold must upload new files, not new versions of originals" }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: `unhandled ${req.method} ${path}` }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    files,
    folders,
    uploads,
    seedFile({ parentPath, name, content }) {
      const parts = parentPath.split("/").filter(Boolean);
      let parent = "0";
      for (const part of parts) {
        let found = [...folders.values()].find((folder) => folder.parent === parent && folder.name === part);
        if (!found) {
          const id = String(nextId++);
          found = { id, name: part, parent };
          folders.set(id, found);
        }
        parent = found.id;
      }
      const id = String(nextId++);
      files.set(id, { id, name, parent, content });
      return id;
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
