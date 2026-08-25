/**
 * Enforces Conventional Commits (feat:, fix:, test:, chore:, docs:, refactor:)
 * so history/changelogs stay meaningful — checked by the commit-msg hook and
 * again in CI as a defense-in-depth check.
 */
module.exports = { extends: ['@commitlint/config-conventional'] };
