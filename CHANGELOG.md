# Changelog

## 0.1.0

First version.

- Test if any command loses output when a slow program reads it: `pipeproof -- node cli.js list --json`.
- Find it with a small output too, before it grows.
- See the line that called `process.exit`, and the one of your project when a library did it.
- See the commands that crash or never end when the reader leaves before the end, as in `| head`.
