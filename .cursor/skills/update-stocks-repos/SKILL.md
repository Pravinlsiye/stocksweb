---
name: update-stocks-repos
description: >-
  Update stocksweb and StocksAOI, open a pull request, and stop before merge.
  Use when changing either repo, creating a PR, refreshing CSV data, editing
  the news column, or shipping a new or major UI screen.
---

# Update stocksweb and StocksAOI

Web: `Pravinlsiye/stocksweb`.
API: `Pravinlsiye/StocksAOI`.

## Delivery

1. Branch from `main`. Never push a commit onto `main`.
2. Keep the existing git author. The message must not contain a `Co-authored-by` line.
3. Push the branch and open a pull request. Stop. Do not run `gh pr merge`. The owner reviews and merges.

`stocksweb` `main` rejects a direct push. `StocksAOI` cannot enable that protection while it stays private on the free plan. Use a pull request there anyway.

If a commit command adds a `Co-authored-by` line, do not use that command. Stage the files, run `git write-tree`, invoke `commit-tree` through a shell variable, then `git update-ref HEAD`. Do not change git config. Do not force-push.

```powershell
git push -u origin HEAD
gh pr create --repo Pravinlsiye/stocksweb --base main --title "..." --body "..."
```

Use `--repo Pravinlsiye/StocksAOI` for the API.

## Checks

- stocksweb: `npm test`, then `npm run test:e2e` when the UI or client behavior changes.
- StocksAOI: from `stockapi`, `python -m pytest -q <paths>`.

## CSV data

Weekday bars are refreshed by `StocksAOI/.github/workflows/update-data.yml` (16:00 IST, Monday to Friday, or a manual run). It appends Yahoo 5-minute rows to `data/<SYMBOL>_5minute.csv` and pushes `data/` to `main` itself. Do not hand-commit those files.

Sync in the web app writes the same CSV names on the API server. That write does not update git.

## News column

Show headlines only beside an intraday report and a live monitor: title, source, and time. Scanner, next session, and next bar stay full width. News and the evidence chat collapse separately, and each choice stays in the browser.

Do not label a video, do not show an article description, and do not send either to the chat prompt. `GET /news/{symbol}` returns title, url, source, and published_at.

## Major UI change

A new screen, or a major change to an existing screen, needs a short recording in the pull request description under `## Recording`. Pause for about a second after every step so each result is readable. The recording is only for the description. Do not show a video in the app, do not commit the video file, and do not add that recording to the e2e suite.

When a recording is more than the change needs, add a few screenshots of the changed states to the pull request description instead. Do not commit those screenshots.
