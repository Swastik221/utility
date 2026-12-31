// Publishes installers that were built and tested on GitHub to the public downloads page. Usage: npm run release [run id] [folder with installers already downloaded from that run]
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const REPO = 'Swastik221/stoic-releases', gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const { version } = JSON.parse(readFileSync('package.json', 'utf8')), tag = `v${version}`, head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const run = process.argv[2] ?? gh('run', 'list', '--workflow', 'build.yml', '--commit', head, '--status', 'success', '--limit', '1', '--json', 'databaseId', '-q', '.[0].databaseId')
if (!run) throw new Error('No successful build for this commit. Run the "Build and test" workflow first.')
const info = JSON.parse(gh('run', 'view', run, '--json', 'headSha,conclusion'))
if (info.conclusion !== 'success') throw new Error(`Build ${run} did not succeed`)
if (info.headSha !== head) throw new Error(`Build ${run} is for ${info.headSha.slice(0, 7)}, but this folder is at ${head.slice(0, 7)}`)
const dir = mkdtempSync(join(tmpdir(), 'stoic-release-')), out = join(dir, 'out'); mkdirSync(out)
const pick = from => { for (const f of readdirSync(from, { recursive: true })) if (/Stoic-[\w-]+\.(?:dmg|exe)$/.test(String(f))) copyFileSync(join(from, String(f)), join(out, String(f).split(/[\\/]/).at(-1))) }
if (process.argv[3]) pick(process.argv[3])
else for (const os of ['macos-latest', 'windows-latest']) for (let i = 1; ; i++) { try { gh('run', 'download', run, '-n', `installers-${os}`, '-D', join(dir, `${os}-${i}`)); pick(join(dir, `${os}-${i}`)); break } catch (e) { if (i === 4) throw e; console.log(`retrying ${os}`) } }
const want = ['Stoic-mac-arm64.dmg', 'Stoic-mac-x64.dmg', 'Stoic-windows-setup.exe'], have = readdirSync(out).sort()
if (JSON.stringify(have) !== JSON.stringify(want)) throw new Error(`Expected ${want}, found ${have}`)
for (const f of have) if (statSync(join(out, f)).size < 50e6) throw new Error(`${f} looks too small`)
// The Android app is added by its own script. Until then the last one stays available, so its download link never breaks.
try { gh('release', 'download', '--repo', REPO, '-p', 'Stoic-android.apk', '-D', out); have.push('Stoic-android.apk') } catch { console.log('No Android app to carry over') }
writeFileSync(join(out, 'SHA256SUMS.txt'), have.map(f => `${createHash('sha256').update(readFileSync(join(out, f))).digest('hex')}  ${f}`).join('\n') + '\n')
console.log(readFileSync(join(out, 'SHA256SUMS.txt'), 'utf8'))
const notes = readFileSync('RELEASE_NOTES.md', 'utf8')
writeFileSync(join(dir, 'notes.md'), notes)
gh('release', 'create', tag, '--repo', REPO, '--title', `Stoic ${version}`, '--notes-file', join(dir, 'notes.md'), ...[...have, 'SHA256SUMS.txt'].map(f => join(out, f)))
console.log(`Published https://github.com/${REPO}/releases/tag/${tag}`)
