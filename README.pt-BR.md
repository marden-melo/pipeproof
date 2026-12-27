# pipeproof

Descubra se o seu comando de terminal perde saída quando passa por um pipe, e qual linha corta.

[![CI](https://github.com/marden-melo/pipeproof/actions/workflows/ci.yml/badge.svg)](https://github.com/marden-melo/pipeproof/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/pipeproof)](https://www.npmjs.com/package/pipeproof)

[English](https://github.com/marden-melo/pipeproof/blob/main/README.md)

```js
console.log(JSON.stringify(orders))
process.exit(0)
```

No terminal e em um arquivo, isso está certo. Em `node list.js --json | jq`, no Linux e no macOS, só os primeiros 64 KB chegam, o JSON vem quebrado e o código de saída é 0. Com uma lista pequena sempre funciona, então ninguém percebe até um cliente ter uma grande, ou até um script ou um agente de IA ler metade da resposta como se fosse tudo.

Está [na documentação do Node.js](https://nodejs.org/api/process.html#processexitcode): a escrita em um pipe não espera, e o `process.exit()` também não espera por ela. O pipeproof diz se o seu comando tem esse problema:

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

Ou seja: só 65.536 dos 214.146 bytes chegaram, com código de saída 0, por causa do `process.exit` da linha 10.

## Não precisa de uma saída grande

O pipeproof começa o seu comando com um pipe que já está cheio, como se quem lê ainda tivesse muito para ler. Assim, ele acha o problema até com 12 bytes:

```
pipeproof  node examples/list.js
12 bytes to a file, exit code 0

The output will be cut when it grows
  12 bytes still fit in the pipe. What does not fit is lost, with exit code 0
  process.exit at examples/list.js:10
```

Por isso, um teste com poucos dados basta. Se a saída nunca vai passar de 64 KB, como a de `--version`, você pode ignorar.

## O que ele encontra

| Ele diz                              | O que significa                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| The output is cut                    | Uma parte não chega quando quem lê é lento                                    |
| The output will be cut when it grows | Hoje cabe no pipe, e o que não couber se perde                                |
| It crashes when the reader leaves    | `seu-comando \| head` termina com um erro `EPIPE`. Pule isso com `--only-cut` |
| The exit code changes                | Tudo chega, mas o comando termina de outro jeito quando quem lê é lento       |
| It never ends                        | Ele continua rodando quando quem lê é lento ou vai embora                     |

Quando é uma biblioteca que chama `process.exit`, ele mostra essa linha e a do seu projeto que levou até ela. Com source maps, as linhas são as do seu código, mesmo em comandos empacotados.

## Como corrigir

**Deixe o processo terminar sozinho.** Defina o código de saída, e o Node.js termina quando tudo estiver escrito:

```diff
- process.exit(main())
+ process.exitCode = main()
```

**Se algo o mantém aberto**, como uma conexão que você não consegue fechar, espere a saída antes de ir embora:

```js
await new Promise((resolve) => process.stdout.write('', resolve))
process.exit(code)
```

**Se quem lê vai embora**, não há mais para quem escrever, e você pode sair também:

```js
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') throw error
  process.exit(0)
})
```

Os dois primeiros passam nos [testes](https://github.com/marden-melo/pipeproof/blob/main/test/apps/waits.js) do pipeproof, e o [examples/fixed.js](https://github.com/marden-melo/pipeproof/blob/main/examples/fixed.js) é o comando de cima sem o problema.

## No CI

Ele termina com 1 quando há um problema, então uma linha basta. Use Linux ou macOS:

```yaml
- run: npx pipeproof -- node dist/cli.js list --json
```

| Opção            |                                                             |
| ---------------- | ----------------------------------------------------------- |
| `--input <file>` | O que o comando lê de stdin. Sem isso, ele não recebe nada  |
| `--timeout <s>`  | Quanto cada execução pode levar, em segundos. O padrão é 60 |
| `--only-cut`     | Não testa o caso em que quem lê vai embora antes do fim     |
| `--json`         | Mostra o relatório em JSON                                  |

Código de saída: 0 quando tudo chega, 1 quando há um problema e 2 quando não deu para testar o comando, como quando ele não imprimiu nada.

## Como ele sabe

Ele roda o seu comando duas vezes para um arquivo, onde nada se perde, depois para um pipe cheio que é lido devagar, e depois para um que ninguém lê. Se algo se perde, roda mais uma vez com um pipe vazio, para dizer quanto chega. São pipes de verdade, como os do shell. Os que o `child_process` cria são sockets, em que cabe mais, e escondem o problema.

Um arquivo pequeno, carregado por `NODE_OPTIONS`, pergunta a cada processo do Node.js, no fim, quanto ele ainda tinha para escrever e quem o encerrou. É daí que vem a linha. É também o que separa um corte de uma saída que só muda a cada execução.

## Limites

- **O seu comando roda 4 ou 5 vezes.** Use um que possa ser repetido, e não um que cobra ou apaga.
- **Linux e macOS.** No Windows, o Node.js espera cada escrita em um pipe, então os comandos dele não são cortados lá. O pipeproof avisa isso e termina com 2.
- **Só stdout é testado**, e não stderr.
- **A linha só aparece para Node.js.** Comandos em outras linguagens também são testados, pelo que chega. Se o tamanho da saída deles muda muito a cada execução, um corte pode passar.
- **Ele testa o caminho que você roda.** Uma mensagem de erro ou outra opção pode terminar de outro jeito.

Nada é enviado a lugar nenhum, e os arquivos temporários são apagados no fim.

Precisa do Node.js 22.18 ou mais novo e não tem dependências. Os testes rodam no Node.js 22.18, 24 e 26.

Também existe [uma issue sobre isso no Node.js](https://github.com/nodejs/node/issues/19218), aberta desde 2018.

## Como contribuir

O [CONTRIBUTING.md](https://github.com/marden-melo/pipeproof/blob/main/CONTRIBUTING.md) mostra onde fica cada coisa. Se o pipeproof acusar um comando que não perde nada, [abra uma issue](https://github.com/marden-melo/pipeproof/issues) com ele.

## Apoio

O pipeproof é gratuito e vai continuar gratuito. Se ele ajudou você, dá para [apoiar pelo GitHub Sponsors](https://github.com/sponsors/marden-melo), de qualquer país, ou [pelo Mercado Pago](https://link.mercadopago.com.br/hangup), se você está no Brasil.

## Licença

[MIT](https://github.com/marden-melo/pipeproof/blob/main/LICENSE)
