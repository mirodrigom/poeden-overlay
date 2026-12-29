/**
 * `npm run release -- 0.2.0`: takes the "Unreleased" notes of CHANGELOG.md,
 * sets the version, commits, tags and pushes. The CI does the rest: it builds,
 * checks the app on Windows and publishes the release.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { notesOf, startVersion } from './changelog.mjs'

const main = path.resolve(import.meta.dirname, '..')
const root = path.resolve(main, '..')
const changelog = path.join(root, 'CHANGELOG.md')
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

function fail(message) {
  console.error(message)
  process.exit(1)
}

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) fail('Usage: npm run release -- 0.2.0')
const tag = `v${version}`

if (git('status', '--porcelain')) fail('There are changes without a commit.')
try {
  git('var', 'GIT_COMMITTER_IDENT')
} catch {
  fail('Git does not know who you are: set user.name and user.email first.')
}
git('fetch', '--tags', 'origin', 'main')
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) {
  fail('Releases are made from the last commit of origin/main.')
}
if (git('tag', '--list', tag)) fail(`${tag} already exists.`)

let text = readFileSync(changelog, 'utf8')
if (!notesOf(text, version)) {
  if (!notesOf(text, 'Unreleased')) fail('Write what changed under "## Unreleased" in CHANGELOG.md.')
  text = startVersion(text, version, new Date().toISOString().slice(0, 10))
  writeFileSync(changelog, text)
}

const setVersion = (file, edit) => {
  const json = JSON.parse(readFileSync(file, 'utf8'))
  edit(json)
  writeFileSync(file, JSON.stringify(json, null, 2) + '\n')
}
setVersion(path.join(main, 'package.json'), (json) => { json.version = version })
setVersion(path.join(main, 'package-lock.json'), (json) => {
  json.version = version
  json.packages[''].version = version
})

if (git('status', '--porcelain')) {
  git('add', 'CHANGELOG.md', 'main/package.json', 'main/package-lock.json')
  git('commit', '-m', `chore: release ${tag}`)
}
git('tag', '-a', tag, '-m', `PoEden Overlay ${version}`)
git('push', '--atomic', 'origin', 'HEAD:main', tag)
console.log(`${tag} is on its way. Follow it with: gh run watch`)
