module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  env: { browser: true, es2022: true, node: true },
  extends: ['eslint:recommended'],
  ignorePatterns: ['dist/'],
  // TypeScript checks identifiers and unused variables, including type-only imports.
  rules: { 'no-undef': 'off', 'no-unused-vars': 'off', 'no-redeclare': 'off' },
};
