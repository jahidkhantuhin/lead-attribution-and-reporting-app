import { ESLint } from 'eslint'

try {
  const eslint = new ESLint()
  const results = await eslint.lintFiles(['.'])
  const formatter = await eslint.loadFormatter('stylish')
  const output = await formatter.format(results)
  if (output) process.stdout.write(output)
  if (results.some(({ errorCount }) => errorCount > 0)) process.exitCode = 1
} catch (error) {
  console.error(
    `ESLint failed under ${process.execPath} (${process.version}, ${process.platform}/${process.arch}).`,
  )
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    console.error(cause.stack)
  }
  if (!(error instanceof Error)) console.error(error)
  process.exitCode = 1
}
