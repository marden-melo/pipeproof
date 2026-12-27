import type { Finding, Problem, Report } from './check.ts'

const TITLES: Record<Problem, string> = {
  cut: 'The output is cut when the reader is slow',
  'will-be-cut': 'The output will be cut when it grows',
  code: 'The exit code changes when the reader is slow',
  closed: 'It crashes when the reader leaves before the end, as in "| head"',
  stuck: 'It never ends',
}

export function formatReport(report: Report, { color = false } = {}): string {
  const paint = (code: number, text: string) => (color ? `\x1b[${code}m${text}\x1b[0m` : text)
  const { command, bytes, exitCode, findings } = report
  const lines = [
    `${paint(1, 'pipeproof')}  ${command.join(' ')}`,
    `${count(bytes)} to a file, exit code ${exitCode}`,
  ]
  for (const finding of findings) {
    lines.push('', paint(31, TITLES[finding.problem]))
    lines.push(...describe(finding, report).map((line) => `  ${line}`))
  }
  if (!findings.length) lines.push('', paint(32, 'All of it arrives, however slow the reader is.'))
  return lines.join('\n')
}

function describe(finding: Finding, { bytes, exitCode }: Report): string[] {
  const { problem, received, message } = finding
  switch (problem) {
    case 'cut':
      return [
        `${number(received ?? 0)} of ${count(bytes)} arrived, and the exit code was ${finding.exitCode}`,
        ...reason(finding),
      ]
    case 'will-be-cut':
      return [
        `${count(bytes)} still fit in the pipe. What does not fit is lost, with exit code ${finding.exitCode}`,
        ...reason(finding),
      ]
    case 'code':
      return [`${finding.exitCode} instead of ${exitCode}`, ...(message ? [message] : [])]
    case 'closed':
      return message ? [message] : []
    case 'stuck':
      return [
        received !== null
          ? `${number(received)} of ${count(bytes)} arrived until then`
          : 'when the reader leaves before the end',
      ]
  }
}

function reason({ by, place, from }: Finding): string[] {
  if (by === 'error') return ['an error ended the process before it had written all']
  if (!by) return ['the process ended before it had written all']
  if (!place) return ['process.exit was called before it had written all']
  return [`process.exit at ${place}${from ? `, called from ${from}` : ''}`]
}

const number = (value: number) => value.toLocaleString('en-US')
const count = (bytes: number) => `${number(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`
