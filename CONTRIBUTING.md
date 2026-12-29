# Contributing

Thanks for helping. Problems and ideas go in [issues](https://github.com/mirodrigom/poeden-overlay/issues/new/choose); this page is about code.

## Before you write code

- For a small fix, open the pull request directly.
- For something larger, open an issue first, so nobody works on something that cannot go in.

## Rules that do not change

- One key press or click does one thing in the game. No timers, and nothing sends a message for the player.
- No reading of the game's memory, and no changes to its files.
- The trade site is called only from `main/src/trade.ts`, on the player's computer, with its three routes. `main/specs/rules.test.mjs` checks it.
- The API key stays in the main process.

## Steps

1. Fork the repository and make a branch from `main`.
2. Set it up as in [Development](./README.md#development).
3. Run the tests, the types and the lint of the part that you changed.
4. Write what changes for the player under "Unreleased" in [CHANGELOG.md](./CHANGELOG.md).
5. Open the pull request against `main`. Say what the problem was and how you checked it. For something visible, add a screenshot.

The checks build the app for Windows and Linux, and try it on Windows over a fake game.

Text for the player goes in `renderer/public/data/en/app_i18n.json` and, if you can, in `es`.
