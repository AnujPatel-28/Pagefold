async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  status: () => request("/api/status"),
  login: (secret) => request("/api/auth/login", { method: "POST", body: JSON.stringify({ secret }) }),
  logout: () => request("/api/auth/logout", { method: "POST", body: "{}" }),
  projects: () => request("/api/projects"),
  project: (id) => request(`/api/projects/${id}`),
  generate: (id) => request(`/api/projects/${id}/generate`, { method: "POST", body: "{}" }),
  revise: (id) => request(`/api/projects/${id}/revise`, { method: "POST", body: "{}" }),
  job: (id) => request(`/api/jobs/${id}`),
  approve: (id) => request(`/api/versions/${id}/approve`, { method: "POST", body: "{}" }),
  reject: (id) => request(`/api/versions/${id}/reject`, { method: "POST", body: "{}" }),
  sync: () => request("/api/box/sync", { method: "POST", body: "{}" }),
};

export async function waitForJob(jobId, onUpdate) {
  for (;;) {
    const { job } = await api.job(jobId);
    onUpdate?.(job);
    if (job.status === "done" || job.status === "error") return job;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
