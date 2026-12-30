import test from "node:test";
import assert from "node:assert/strict";
import { BoxClient, classifyInboxFile } from "../server/box.js";
import { startMockBox } from "./helpers.js";

test("classifyInboxFile recognizes brief and feedback names", () => {
  assert.deepEqual(classifyInboxFile("northline-ceramics-brief.md"), {
    kind: "brief",
    slug: "northline-ceramics",
  });
  assert.deepEqual(classifyInboxFile("marigold-rye-feedback.txt"), {
    kind: "feedback",
    slug: "marigold-rye",
  });
  assert.equal(classifyInboxFile("notes.pdf"), null);
});

test("BoxClient lists, downloads, and uploads new files without Authorization", async () => {
  const box = await startMockBox();
  try {
    box.seedFile({
      parentPath: "Pagefold/Inbox",
      name: "studio-brief.md",
      content: "A quiet studio brief",
    });
    const client = new BoxClient({ gatewayBaseUrl: box.baseUrl });
    const folderId = await client.ensureFolderPath("Pagefold/Inbox");
    const items = await client.listFolder(folderId);
    const brief = items.find((item) => item.name === "studio-brief.md");
    assert.ok(brief);
    const text = await client.downloadText(brief.id);
    assert.equal(text, "A quiet studio brief");

    const approvedId = await client.ensureFolderPath("Pagefold/Approved");
    const uploaded = await client.uploadNewFile({
      folderId: approvedId,
      name: "studio-v1-approved.html",
      content: "<html>ok</html>",
      contentType: "text/html",
    });
    assert.ok(uploaded.id);
    assert.equal(box.uploads.length, 1);
    assert.equal(box.files.get(brief.id).content, "A quiet studio brief");
  } finally {
    await box.close();
  }
});
