# Contributing

Thanks for helping. Issues and pull requests are welcome in English or Portuguese.

- Did pipeproof accuse a command that loses nothing, or miss one that does? Open an issue with the smallest command that shows it. That is the most useful report for this project.
- For a small fix, open the pull request directly. For a new option or a change in behavior, open an issue first.

## Set up

You need Linux or macOS, Node.js 22.18 or newer and [pnpm](https://pnpm.io/installation).

```sh
git clone https://github.com/YOUR-NAME/pipeproof
cd pipeproof
pnpm install
pnpm run check
```

`pnpm run check` runs the types, the lint and the tests, the same as CI. To try a change: `node src/cli.ts -- node examples/list.js --json`.

## Where things are

| File                  | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `src/cli.ts`          | The command line                                                     |
| `src/check.ts`        | Decides which runs to do and what they prove                         |
| `src/run.ts`          | Runs the command into a file, a slow reader or nobody                |
| `src/pipe.ts`         | A real pipe that can start full and is read slowly                   |
| `src/preload.cts`     | What `NODE_OPTIONS` loads in each process. Looks at what was pending |
| `src/at-exit.ts`      | Writes down who ended the process, with `frames.ts`                  |
| `src/places.ts`       | The place in the project, with `source-maps.ts`                      |
| `src/evidence.ts`     | What the processes write and the command line reads                  |
| `src/node-options.ts` | Adds the preload to `NODE_OPTIONS`                                   |
| `src/format.ts`       | The text it prints                                                   |

## Rules that keep it trustworthy

- **The command must not notice.** An error of ours never reaches it.
- **No accusation without proof.** A cut needs bytes that did not arrive or a process that knew it still had some to write.
- **When it can't tell, it says so** and ends with 2, never with 0.
- pipeproof has no runtime dependencies and should stay that way.

## Pull requests

- One change per pull request.
- Fixing a bug? Add a test that fails without your fix.
