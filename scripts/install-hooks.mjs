import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

if (!process.env.CI && existsSync(new URL('../.git', import.meta.url))) {
  const run = (...args) =>
    spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  const configured = run('config', '--get', 'core.hooksPath')
  if (configured.status === 1) {
    const installed = run('config', '--local', 'core.hooksPath', '.githooks')
    if (installed.status !== 0)
      throw new Error(installed.stderr || 'Could not install Git hooks.')
  }
  if (configured.status === 1 || configured.stdout?.trim() === '.githooks') {
    chmodSync(new URL('../.githooks/pre-push', import.meta.url), 0o755)
  }
}
