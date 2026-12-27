# pipeproof

Find out if your command line tool loses output when it goes through a pipe, and which line cuts it.

[![CI](https://github.com/marden-melo/pipeproof/actions/workflows/ci.yml/badge.svg)](https://github.com/marden-melo/pipeproof/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/pipeproof)](https://www.npmjs.com/package/pipeproof)

[Português](https://github.com/marden-melo/pipeproof/blob/main/README.pt-BR.md)

```js
console.log(JSON.stringify(orders))
process.exit(0)
```

In a terminal and in a file, this is right. In `node list.js --json | jq`, on Linux and macOS, only the first 64 KB arrive, the JSON is broken, and the exit code is 0. With a small list it always works, so nobody notices until a customer has a big one, or a script or an AI agent reads half of the answer as if it were all.

It is [in the documentation of Node.js](https://nodejs.org/api/process.html#processexitcode): writes to a pipe don't wait, and `process.exit()` doesn't wait for them either. pipeproof tells you if your command has this problem:

```sh
npx pipeproof -- node examples/list.js --json
```

```
pipeproof  node examples/list.js --json
214,146 bytes to a file, exit code 0

The output is cut when the reader is slow
  65,536 of 214,146 bytes arrived, and the exit code was 0
  process.exit at examples/list.js:10
```

## You don't need a big output

pipeproof starts your command with a pipe that is already full, as if the reader still had a lot to read. So it finds the problem with 12 bytes too:

```
pipeproof  node examples/list.js
12 bytes to a file, exit code 0

The output will be cut when it grows
  12 bytes still fit in the pipe. What does not fit is lost, with exit code 0
  process.exit at examples/list.js:10
```

This means that a test with little data is enough. If an output can never pass 64 KB, as the one of `--version`, you can ignore it.

## What it finds

| It says                              | It means                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| The output is cut                    | A part doesn't arrive when the reader is slow                                  |
| The output will be cut when it grows | Today it fits in the pipe, and what doesn't fit is lost                        |
| It crashes when the reader leaves    | `your-command \| head` ends with an `EPIPE` error. Skip this with `--only-cut` |
| The exit code changes                | All arrives, but the command ends in another way when the reader is slow       |
| It never ends                        | It stays running when the reader is slow or leaves                             |

When a library is the one that calls `process.exit`, it shows that line and the one of your project that led there. With source maps, the lines are the ones of your source, also in bundled commands.

## How to fix it

**Let the process end by itself.** Set the exit code, and Node.js ends when all is written:

```diff
- process.exit(main())
+ process.exitCode = main()
```

**If something keeps it open**, such as a connection that you can't close, wait for the output before you leave:

```js
await new Promise((resolve) => process.stdout.write('', resolve))
process.exit(code)
```

**If the reader leaves**, there is nobody to write to, and you can leave too:

```js
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') throw error
  process.exit(0)
})
```

The first two pass in the [tests](https://github.com/marden-melo/pipeproof/blob/main/test/apps/waits.js) of pipeproof, and [examples/fixed.js](https://github.com/marden-melo/pipeproof/blob/main/examples/fixed.js) is the command above without the problem.

## In CI

It ends with 1 when there is a problem, so one line is enough. Use Linux or macOS:

```yaml
- run: npx pipeproof -- node dist/cli.js list --json
```

| Option           |                                                                 |
| ---------------- | --------------------------------------------------------------- |
| `--input <file>` | What the command reads from stdin. It gets nothing without this |
| `--timeout <s>`  | How long each run can take, in seconds. 60 if you don't say     |
| `--only-cut`     | Don't test a reader that leaves before the end                  |
| `--json`         | Print the report as JSON                                        |

Exit code: 0 when all arrives, 1 when there is a problem, and 2 when the command could not be tested, such as when it printed nothing.

## How it knows

It runs your command twice into a file, where nothing can be lost, then into a full pipe that is read slowly, and then into one that nobody reads. If something is lost, it runs once more with an empty pipe, to tell you how much arrives. It uses real pipes, as a shell does. The ones that `child_process` makes are sockets, which hold more and hide the problem.

A small file loaded through `NODE_OPTIONS` asks each Node.js process, when it ends, how much it still had to write and who ended it. This gives the line. It is also what tells a cut from an output that only changes at each run.

## Limits

- **Your command runs 4 or 5 times.** Use one that can be repeated, and not one that charges or deletes.
- **Linux and macOS.** On Windows, Node.js waits for each write to a pipe, so its commands are not cut there, and pipeproof says so and ends with 2.
- **Only stdout is tested**, and not stderr.
- **The line is only shown for Node.js.** Commands in other languages are tested too, by what arrives. If their output changes a lot in size at each run, a cut can be missed.
- **It tests the path that you run.** An error message or another option can end in another way.

It sends nothing anywhere, and the temporary files are deleted at the end.

It needs Node.js 22.18 or newer and has no dependencies. The tests run on Node.js 22.18, 24 and 26.

There is also [an issue about this in Node.js](https://github.com/nodejs/node/issues/19218), open since 2018.

## Contributing

[CONTRIBUTING.md](https://github.com/marden-melo/pipeproof/blob/main/CONTRIBUTING.md) shows where things are. If pipeproof accuses a command that loses nothing, [open an issue](https://github.com/marden-melo/pipeproof/issues) with it.

## Support

pipeproof is free and will stay free. If it helped you, you can [support it on GitHub Sponsors](https://github.com/sponsors/marden-melo), from any country, or [through Mercado Pago](https://link.mercadopago.com.br/hangup) if you are in Brazil.

## License

[MIT](https://github.com/marden-melo/pipeproof/blob/main/LICENSE)
