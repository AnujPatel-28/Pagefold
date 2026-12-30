#!/usr/bin/env node
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
if (args.includes("version")) {
  process.stdout.write("grok mock 0.0.0\n");
  process.exit(0);
}

const promptIndex = args.indexOf("--prompt-file");
if (promptIndex === -1) {
  process.stderr.write("mock grok requires --prompt-file\n");
  process.exit(1);
}

const prompt = readFileSync(args[promptIndex + 1], "utf8");
const revise = prompt.includes("FEEDBACK:");
const payload = revise
  ? {
      status: "final",
      title: "Mock revision",
      html: "<!DOCTYPE html><html><head><title>Revised</title></head><body><h1>Revised prototype</h1><button type='button'>Open</button></body></html>",
      steps: ["Read the feedback.", "Revised the prototype."],
      decisions: [
        {
          decision: "Keep the layout calm.",
          briefQuote: "quiet studio",
        },
      ],
      comments: [
        {
          comment: "Please add a workshop sentence.",
          status: "addressed",
          note: "Added the sentence.",
        },
      ],
    }
  : {
      status: "final",
      title: "Mock prototype",
      html: "<!DOCTYPE html><html><head><title>Mock</title></head><body><h1>Mock prototype</h1><a href='#shop'>Shop</a></body></html>",
      steps: ["Read the brief.", "Built a first prototype."],
      decisions: [
        {
          decision: "Use a quiet studio layout.",
          briefQuote: "quiet studio",
        },
      ],
    };

process.stdout.write(
  JSON.stringify({
    text: JSON.stringify(payload),
    structuredOutput: payload,
    stopReason: "end_turn",
    sessionId: "mock-session",
  }),
);
