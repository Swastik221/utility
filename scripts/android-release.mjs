// Signs the Android app that was built and tested on GitHub, and adds it to this version's release. The key stays on this computer.
// Usage: npm run android:release <run id> [--check]   (--check signs and verifies, but publishes nothing)
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
const REPO = 'Swastik221/stoic-releases', KEY = process.env.STOIC_SIGNING ?? join(homedir(), 'stoic-signing'), NAME = 'Stoic-android.apk'
const TOOL = 'https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/9.4.1/apksig-9.4.1.jar', TOOL_SUM = '7ae2e5980c77d853e3513074ee7c822bbdcdcde1668889d17faa7fe8bc8aa821'
const run = (cmd, ...a) => execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(), sum = b => createHash('sha256').update(b).digest('hex')
const [id, flag] = process.argv.slice(2), { version } = JSON.parse(readFileSync('package.json', 'utf8')), head = run('git', 'rev-parse', 'HEAD')
if (!id) throw new Error('Say which build: npm run android:release <run id>')
if (!existsSync(join(KEY, 'stoic-android.p12'))) throw new Error(`The signing key is not in ${KEY}. Without it, people who have the app could not update.`)
const info = JSON.parse(run('gh', 'run', 'view', id, '--json', 'headSha,conclusion,workflowName'))
if (info.workflowName !== 'Android' || info.conclusion !== 'success') throw new Error(`Build ${id} is not a successful Android build`)
if (info.headSha !== head) throw new Error(`Build ${id} is for ${info.headSha.slice(0, 7)}, but this folder is at ${head.slice(0, 7)}`)
const dir = mkdtempSync(join(tmpdir(), 'stoic-android-')), out = join(dir, 'out'); mkdirSync(out)
const jar = join(dir, 'apksig.jar'); writeFileSync(jar, Buffer.from(await (await fetch(TOOL)).arrayBuffer()))
if (sum(readFileSync(jar)) !== TOOL_SUM) throw new Error('The signing tool is not the one that was checked')
run('gh', 'run', 'download', id, '-n', 'apk', '-D', join(dir, 'apk'))
const apk = join(out, NAME)
console.log(run('java', '-cp', jar, 'scripts/SignApk.java', KEY, join(dir, 'apk/release/app-release.apk'), apk))
if (statSync(apk).size < 1e6) throw new Error('The app looks too small')
console.log(sum(readFileSync(apk)), NAME, `${(statSync(apk).size / 1e6).toFixed(1)} MB`, apk)
if (flag === '--check') process.exit(0)
const sums = run('gh', 'release', 'download', `v${version}`, '--repo', REPO, '-p', 'SHA256SUMS.txt', '-O', '-').split('\n').filter(l => l && !l.endsWith(NAME))
writeFileSync(join(out, 'SHA256SUMS.txt'), [...sums, `${sum(readFileSync(apk))}  ${NAME}`].join('\n') + '\n')
run('gh', 'release', 'upload', `v${version}`, '--repo', REPO, '--clobber', apk, join(out, 'SHA256SUMS.txt'))
console.log(`Added to https://github.com/${REPO}/releases/tag/v${version}`)
