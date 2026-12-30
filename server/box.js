import { spawn } from "node:child_process";

function joinUrl(base, path) {
  return `${String(base).replace(/\/+$/, "")}/${String(path).replace(/^\/+/, "")}`;
}

async function readJsonSafe(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export async function discoverBoxConnector({ gatewayOverride, fetchImpl = fetch } = {}) {
  if (gatewayOverride) {
    return {
      match: "connected",
      gatewayBaseUrl: gatewayOverride.replace(/\/+$/, ""),
      source: "override",
    };
  }

  const fromCli = await discoverFromSpriteEnv();
  if (fromCli) return fromCli;

  for (const listUrl of [
    "http://sprite.internal/v1/gateway/list",
    "https://api.sprites.dev/v1/gateway/list",
  ]) {
    try {
      const response = await fetchImpl(listUrl);
      if (!response.ok) continue;
      const body = await response.json();
      const found = pickBoxConnection(body);
      if (found) return found;
    } catch {
      // Not running on a Sprite, or this gateway generation is absent.
    }
  }

  return {
    match: "none",
    gatewayBaseUrl: null,
    source: "unavailable",
    nextStep:
      "Connect Box in the Fly.io dashboard under Sprites → Connectors, then grant this Sprite access.",
  };
}

function pickBoxConnection(body) {
  const pools = [body?.connections, body?.connected, body?.items, Array.isArray(body) ? body : null];
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    const hit = pool.find((item) => {
      const provider = String(item.provider || item.name || item.id || "").toLowerCase();
      return provider.includes("box");
    });
    if (hit?.gateway_base_url || hit?.gatewayBaseUrl) {
      return {
        match: "connected",
        gatewayBaseUrl: String(hit.gateway_base_url || hit.gatewayBaseUrl).replace(/\/+$/, ""),
        source: "gateway-list",
        connectionId: hit.connection_id || hit.id || null,
      };
    }
  }
  if (Array.isArray(body?.restricted)) {
    const restricted = body.restricted.find((item) =>
      String(item.provider || item.name || "").toLowerCase().includes("box"),
    );
    if (restricted) {
      return {
        match: "restricted",
        gatewayBaseUrl: null,
        source: "gateway-list",
        nextStep: restricted.access_reason || restricted.next_step || "Grant this Sprite access to the Box connector.",
      };
    }
  }
  return null;
}

function discoverFromSpriteEnv() {
  return new Promise((resolve) => {
    const child = spawn("sprite-env", ["connectors", "find", "box"], {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    child.on("error", () => resolve(null));
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.on("close", () => {
      try {
        const parsed = JSON.parse(stdout);
        if (parsed.match === "connected" && parsed.connector?.gateway_base_url) {
          resolve({
            match: "connected",
            gatewayBaseUrl: String(parsed.connector.gateway_base_url).replace(/\/+$/, ""),
            source: "sprite-env",
            connectionId: parsed.connector.connection_id || parsed.connector.id || null,
            usageSnippet: parsed.connector.usage_snippet || null,
          });
          return;
        }
        if (parsed.match) {
          resolve({
            match: parsed.match,
            gatewayBaseUrl: null,
            source: "sprite-env",
            nextStep: parsed.next_step || parsed.connector?.access_reason || null,
          });
          return;
        }
      } catch {
        // Fall through to HTTP discovery.
      }
      resolve(null);
    });
  });
}

export class BoxClient {
  constructor({ gatewayBaseUrl, fetchImpl = fetch }) {
    if (!gatewayBaseUrl) throw new Error("Box gateway URL is required");
    this.gatewayBaseUrl = gatewayBaseUrl.replace(/\/+$/, "");
    this.fetchImpl = fetchImpl;
  }

  url(path) {
    return joinUrl(this.gatewayBaseUrl, path);
  }

  async request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    delete headers.Authorization;
    delete headers.authorization;
    const response = await this.fetchImpl(this.url(path), {
      ...options,
      headers,
      redirect: "follow",
    });
    return response;
  }

  async listFolder(folderId) {
    const entries = [];
    let marker = "";
    do {
      const query = new URLSearchParams({
        limit: "1000",
        fields: "id,type,name,sha1,modified_at,size",
        usemarker: "true",
      });
      if (marker) query.set("marker", marker);
      const response = await this.request(`2.0/folders/${encodeURIComponent(folderId)}/items?${query}`);
      if (!response.ok) {
        throw new Error(`Box list folder failed (${response.status})`);
      }
      const body = await response.json();
      entries.push(...(body.entries || []));
      marker = body.next_marker || "";
    } while (marker);
    return entries;
  }

  async downloadText(fileId) {
    const response = await this.request(`2.0/files/${encodeURIComponent(fileId)}/content`);
    if (!response.ok) {
      throw new Error(`Box download failed (${response.status})`);
    }
    return response.text();
  }

  async createFolder(name, parentId) {
    const response = await this.request("2.0/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parent: { id: String(parentId) } }),
    });
    const body = await readJsonSafe(response);
    if (response.status === 409 && body?.context_info?.conflicts?.[0]?.id) {
      return { id: String(body.context_info.conflicts[0].id), name };
    }
    if (!response.ok) {
      throw new Error(`Box create folder failed (${response.status})`);
    }
    return { id: String(body.id), name: body.name };
  }

  async ensureFolderPath(path) {
    const parts = String(path)
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean);
    let parentId = "0";
    for (const part of parts) {
      const items = await this.listFolder(parentId);
      const existing = items.find((item) => item.type === "folder" && item.name === part);
      if (existing) {
        parentId = String(existing.id);
      } else {
        const created = await this.createFolder(part, parentId);
        parentId = created.id;
      }
    }
    return parentId;
  }

  async uploadNewFile({ folderId, name, content, contentType = "text/plain; charset=utf-8" }) {
    const boundary = `pagefold${Date.now().toString(16)}`;
    const attributes = JSON.stringify({ name, parent: { id: String(folderId) } });
    const filename = name.replace(/"/g, "");
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="attributes"\r\n\r\n${attributes}\r\n`,
      ),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
      ),
      Buffer.isBuffer(content) ? content : Buffer.from(String(content), "utf8"),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const response = await this.request("upload/files/content", {
      method: "POST",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body,
    });
    const payload = await readJsonSafe(response);
    if (!response.ok) {
      throw new Error(`Box upload failed (${response.status})`);
    }
    const entry = payload?.entries?.[0] || payload;
    return { id: String(entry.id), name: entry.name };
  }
}

export function classifyInboxFile(name) {
  const lower = name.toLowerCase();
  const brief = lower.match(/^(.*?)[-_ ]brief\.(txt|md|markdown)$/);
  if (brief) return { kind: "brief", slug: brief[1] };
  const feedback = lower.match(/^(.*?)[-_ ]feedback\.(txt|md|markdown)$/);
  if (feedback) return { kind: "feedback", slug: feedback[1] };
  return null;
}
