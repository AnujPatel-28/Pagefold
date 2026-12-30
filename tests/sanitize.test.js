import test from "node:test";
import assert from "node:assert/strict";
import { IFRAME_SANDBOX, sanitizePrototypeHtml } from "../server/sanitize.js";

test("sanitizePrototypeHtml strips nested frames and injects CSP", () => {
  const dirty = `<!DOCTYPE html><html><head><title>x</title></head><body>
    <iframe src="https://evil.example"></iframe>
    <script src="https://evil.example/x.js"></script>
    <a href="javascript:alert(1)">x</a>
    <p onclick="alert(1)">hi</p>
  </body></html>`;
  const clean = sanitizePrototypeHtml(dirty);
  assert.equal(clean.includes("<iframe"), false);
  assert.equal(clean.includes("evil.example"), false);
  assert.equal(clean.includes("javascript:"), false);
  assert.equal(clean.includes("onclick"), false);
  assert.match(clean, /Content-Security-Policy/);
});

test("iframe sandbox allows scripts and forms only", () => {
  assert.equal(IFRAME_SANDBOX.includes("allow-same-origin"), false);
  assert.equal(IFRAME_SANDBOX.includes("allow-scripts"), true);
});
