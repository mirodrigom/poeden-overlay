import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HEADING = /^## (\S+).*$/gm

/** The text under `## <version>`, or an empty string */
export function notesOf(changelog, version) {
  const headings = [...changelog.matchAll(HEADING)]
  const i = headings.findIndex(([, name]) => name === version)
  if (i < 0) return ''
  const start = headings[i].index + headings[i][0].length
  return changelog.slice(start, headings[i + 1]?.index).trim()
}

/** Turns the "Unreleased" notes into the ones of a version */
export function startVersion(changelog, version, date) {
  return changelog.replace(/^## Unreleased.*$/m, `## Unreleased\n\n## ${version} (${date})`)
}

// `node build/changelog.mjs 0.2.0` prints the notes for the release.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.resolve(import.meta.dirname, '../../CHANGELOG.md')
  const notes = notesOf(readFileSync(file, 'utf8'), process.argv[2])
  if (!notes) {
    console.error(`CHANGELOG.md has no notes for ${process.argv[2]}.`)
    process.exit(1)
  }
  console.log(notes)
}
