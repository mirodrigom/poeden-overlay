import assert from "node:assert/strict";
import test from "node:test";
import { notesOf, startVersion } from "../build/changelog.mjs";

const TEXT = `# Changelog

## Unreleased

- New thing

## 0.1.0 (2026-12-29)

- First
`;

test("notes of a version, without the ones of the others", () => {
  assert.equal(notesOf(TEXT, "0.1.0"), "- First");
  assert.equal(notesOf(TEXT, "Unreleased"), "- New thing");
  assert.equal(notesOf(TEXT, "0.1"), "");
});

test("a release takes the notes that were not released", () => {
  const next = startVersion(TEXT, "0.2.0", "2027-01-05");
  assert.equal(notesOf(next, "0.2.0"), "- New thing");
  assert.equal(notesOf(next, "Unreleased"), "");
  assert.equal(notesOf(next, "0.1.0"), "- First");
});
