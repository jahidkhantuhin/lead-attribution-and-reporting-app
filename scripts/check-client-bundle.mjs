import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = '.output/public'
const signatures = [
  ['server Ask tool', /LEADLENS_ASK_TOOL/],
  [
    'server Inbox storage',
    /leadlens_leakage_inbox|inboxMongoUri|inboxMongoDatabase|mongodb(?:\+srv)?:\/\//,
  ],
  [
    'server findings engine',
    /leadlens\.findings\.cache|LEADLENS_BRIEF_INPUT_LIMIT/,
  ],
  [
    'server insights provider',
    /LEADLENS_INSIGHTS_PROVIDER|insightsLiveScopeVerified/,
  ],
  ['private runtime marker', /LEADLENS_PRIVATE_RUNTIME/],
  [
    'private runtime setting',
    /NUXT_LLM_API_KEY|NUXT_LLM_MODEL|NUXT_AI_ENABLED|\bllmApiKey\b|llmDailyBudgetMicros|llmAttemptCeilingMicros/,
  ],
  ['server route logger', /leadlens\.route_error/],
  [
    'server LLM SDK',
    /@anthropic-ai\/sdk|@google\/genai|LEADLENS_GEMINI_(?:ASK|BRIEF)/,
  ],
  [
    'credential pattern',
    /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\bsk-ant-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bAKIA[A-Z0-9]{16}/,
  ],
]
const privateValues = [
  process.env.NUXT_LLM_API_KEY,
  process.env.NUXT_INBOX_MONGO_URI,
].filter(Boolean)
let scripts = 0
const violations = []

for (const entry of await readdir(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile() || !/\.(?:m?js|json|map|html|css|txt)$/i.test(entry.name))
    continue
  const path = join(entry.parentPath, entry.name)
  if (/\.m?js$/i.test(entry.name)) scripts++
  const contents = await readFile(path, 'utf8')
  for (const [label, pattern] of signatures) {
    if (pattern.test(contents)) violations.push(`${path}: ${label}`)
  }
  if (privateValues.some((value) => contents.includes(value)))
    violations.push(`${path}: private runtime value`)
}

if (!scripts || violations.length) {
  console.error(violations.join('\n') || 'No public JavaScript bundle found.')
  process.exitCode = 1
} else {
  console.log(
    `Checked ${scripts} public JavaScript files for private runtime code and secret patterns.`,
  )
}
