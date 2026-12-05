# Contributing to MindFerry

Thanks for helping! 中文贡献者同样欢迎，issue 和 PR 用中文写完全没问题。

## The one rule

**Never put real personal data in an issue, PR, test or sample** — not your own chat exports, not anyone else's. Describe the problem, or reproduce it with the made-up samples in `examples/`. If a bug only shows with a real export, describe its *structure* (field names, nesting), not its contents.

## Good first contributions

- A new importer for an AI's export format — see [docs/en/ADAPTERS.md](docs/en/ADAPTERS.md).
- Better extraction: a sentence about yourself that MindFerry missed, or a request it wrongly kept as a fact. Add it as a test case in `test/extract-classify.test.mjs`.
- Updated export steps when an AI changes its menus.
- Translations and wording that's clearer for non-technical people.

## Development

```bash
git clone https://github.com/cmy515006420/mindferry.git
cd mindferry
npm test                 # zero dependencies, nothing to install
npm run hooks            # optional: pre-push privacy scan
node bin/mindferry.mjs demo   # the UI with a made-up person
```

- Node.js ≥ 22, ES modules, no runtime dependencies, no build step.
- User-facing text in **both** English and Chinese.
- User-facing errors via `FriendlyError` with a concrete next step.
- Tests that touch AI app configs must use a temporary `HOME` / `CODEX_HOME`.
- `npm run scan` must pass (it looks for emails, phone numbers, ID/card numbers, keys and home paths).

## Pull requests

Keep them focused, include tests, and describe what a user will notice. By contributing you agree your work is released under the MIT license.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
