import { randomBytes } from "node:crypto";

export function newId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

export function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "project";
}
