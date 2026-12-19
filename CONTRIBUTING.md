# Contributing to Antifirm

Start with the [project overview](README.md), [local setup](docs/local-development.md) and [source map](docs/architecture.md). For a documentation change, you can check the relevant links and examples without running the interview services.

## Choose a change

- [Report a bug](https://github.com/YATIN-K8/Interview-copilot/issues/new?template=bug_report.md) with steps someone can repeat using fictional data. Describe where the workflow stopped.
- [Suggest a feature](https://github.com/YATIN-K8/Interview-copilot/issues/new?template=feature_request.md) by naming the person it helps, the task and the expected outcome.
- [Report security concerns privately](SECURITY.md). Never include API keys, invite links, session cookies, candidate documents, audio or real transcripts in a public issue or pull request.

## Work locally

Fork the repository, branch from an up-to-date `main` and keep each pull request focused on one change. Use Node.js 24 and `npm ci` to match [CI](.github/workflows/ci.yml). Follow the [setup guide](docs/local-development.md) for local credentials and services. Use a development database and synthetic test data.

Follow the surrounding TypeScript and React conventions. For bug fixes, add a test that reproduces the failure. For configuration changes, update the relevant guide and keep [.env.example](.env.example) free of live values.

## Verify your change

For web changes, run the checks below from the repository root. The browser suite uses Chromium. On Linux you may need `npx playwright install --with-deps chromium`.

```sh
npm run lint
npx tsc --noEmit
npm run test:web
npm run build
npx playwright install chromium
npm run test:functional
```

| Area | Additional evidence to include |
| --- | --- |
| Voice and transcription | Reproduce with spoken test audio. Verify the last answer persists after ending the interview. Separate transcription, text generation and playback timings. |
| Human interview | Check the host and candidate views independently, including who sees suggestions. Reopen the saved report as the host. |
| Evaluation | Compare cited evidence with the original answers. Check missing evidence and unanswered questions as well as high-scoring answers. |
| Coding practice | Run `npm run coding:check` and use `npm run coding:verify` with a local Judge0 installation. Follow the [fixture guide](docs/practice-workspace.md) for new exercises. |
| UI | Check a narrow and a wide viewport, keyboard navigation and both themes. Use screenshots with fictional data. |

## Submit a pull request

Explain the user-visible change, link any relevant issue and include the checks you ran. State which services you tested locally and which checks remain unverified. Document any migrations, new settings or rollback steps. Review the diff for accidental local files and remove sensitive information from screenshots and logs.

Contributions are licensed under the [MIT license](LICENSE). Preserve attribution and include the relevant license for any third-party content you add.
