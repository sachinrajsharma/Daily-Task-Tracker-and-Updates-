## What and why

<!-- What does this change, and what problem does it solve? Link the issue: Fixes #123 -->

## How to check it

<!-- Steps a reviewer can follow. Screenshots help for visual changes (light and dark). -->

## Checklist

- [ ] `npm run ci` passes
- [ ] I added or updated tests for the behaviour I changed
- [ ] Rules that decide who may do what are enforced in SQL, not only in the interface
- [ ] New SQL is in a new numbered file and is safe to run twice
- [ ] All user text is escaped with `esc()`
- [ ] I updated the docs and `CHANGELOG.md` (under Unreleased)
- [ ] No secrets, personal emails or real project URLs are included
