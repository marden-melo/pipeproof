# Security

Please report vulnerabilities in private, through [Report a vulnerability](https://github.com/marden-melo/pipeproof/security/advisories/new), and not in a public issue.

Fixes go into the latest version.

pipeproof is a development tool that runs the command you give it, many times, with your permissions. What the command prints goes to a temporary folder that only your user can read and that is deleted at the end. The report has sizes, exit codes, places in your code and, when something goes wrong, one line of what the command wrote to stderr. It sends nothing anywhere.
