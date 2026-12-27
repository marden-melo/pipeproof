/** The folder where the processes of the command write what they saw. */
export const DIR_VARIABLE = 'PIPEPROOF_DIR'

export interface Frame {
  file: string
  line: number
  column: number
}

/** What a Node.js process of the command knew at its end about the pipe that is being tested. */
export interface Note {
  /** How much it had printed that was not in the pipe yet, and is lost. */
  pending: number
  /** What ended it with that. */
  by: 'process.exit' | 'error'
  /** From the innermost call outwards. */
  frames: Frame[]
}
