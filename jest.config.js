const preset = require('jest-expo/jest-preset')

// packages published as ES modules only, which Jest has to compile like the app's own code
const ES_MODULES = ['@bible-engine', 'bible-passage-reference-parser', 'kysely', 'mobx-react']

module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/tests/**/*.test.{ts,tsx}'],
  setupFilesAfterEnv: ['<rootDir>/src/tests/support/setup.ts'],
  // nothing waits on a real clock: debounced searches, prefetching, the first-launch progress bar
  fakeTimers: { enableGlobally: true },
  moduleNameMapper: {
    ...preset.moduleNameMapper,
    // their React Native builds, which Metro picks; the default ones need react-dom
    '^mobx-react$': '<rootDir>/node_modules/mobx-react/dist/mobxreact.esm.js',
    '^mobx-react-lite$': '<rootDir>/node_modules/mobx-react-lite/es/index.js',
    // the real databases are too big for git, so tests build small ones (see support/bibles.ts)
    '\\.db$': '<rootDir>/src/tests/support/databaseAsset.js',
  },
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('(.pnpm|', `(.pnpm|${ES_MODULES.join('|')}|`)
  ),
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/tests/**', '!src/types.ts'],
}
