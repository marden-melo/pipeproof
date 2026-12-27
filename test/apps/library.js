// The library is the one that calls process.exit.
import { program } from 'commander'

program.name('library').option('-a', 'something')
program.parse(['node', 'library', '--help'])
