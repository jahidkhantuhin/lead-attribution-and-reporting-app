import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  { ignores: ['.cache/**', 'dist/**', 'coverage/**'] },
  {
    files: ['app/**/*.{ts,vue}'],
    rules: { 'no-console': 'error' },
  },
)
