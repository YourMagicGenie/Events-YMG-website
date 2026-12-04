#!/usr/bin/env node
// Never merge on red (owner rule, 4 December 2026).
//
// Claude Code PreToolUse hook for the Bash and PowerShell tools. On a private
// repository on GitHub Free, branch protection is not enforced, so GitHub
// itself no longer stops a merge while the required `test` check is red,
// pending or missing. This hook stops Claude Code from doing it: a
// `gh pr merge` (or a REST merge call through `gh api`) is denied unless no
// check is failing, pending or cancelled and the repository's required check
// passed (`test` here; in other repositories at least one check must pass).
// Skipped checks (for example `performance` on a docs-only change) are fine.
// The PR is read in the folder the command `cd`s into, or the `-R` repo.
//
// It fails closed: if the pull request or its checks cannot be read, the merge
// is denied with the reason. It does not cover merges made in the GitHub web UI.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_CHECK = 'test';
// `gh` only counts where a command starts: line start, after ; & | ( or a
// shell keyword, optionally behind `&` (PowerShell call operator).
const START = String.raw`(?:^|[;&|(\n{]|\b(?:then|do|else)\b)\s*&?\s*`;
const MERGE = new RegExp(`${START}gh(?:\\.exe)?\\s+pr\\s+merge\\b`, 'i');
const API_MERGE = new RegExp(`${START}gh(?:\\.exe)?\\s+api\\b[^\\n;|&]*\\/pulls\\/(\\d+)\\/merge\\b`, 'i');

// Text that is data, not a command: heredoc and here-string bodies, and
// quoted strings (kept as a placeholder so argument positions survive).
export function stripData(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, '<<HEREDOC')
    .replace(/@'[\s\S]*?\n'@|@"[\s\S]*?\n"@/g, 'HERESTRING')
    .replace(/"(?:[^"\\]|\\.)*"|'[^']*'|`[^`\n]*`/g, 'QUOTED');
}

export function findMerge(rawCommand) {
  if (typeof rawCommand !== 'string') return null;
  const command = stripData(rawCommand);
  const api = command.match(API_MERGE);
  if (api) return { pr: api[1], repo: repoFlag(command) };
  const match = command.match(MERGE);
  if (!match) return null;
  // The pull request is the first argument after `merge` that is not a flag.
  const rest = command.slice(match.index + match[0].length).split(/[;|&\n]/)[0];
  const tokens = rest.match(/\S+/g) ?? [];
  let pr = null;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.startsWith('-')) {
      // Flags that take a value: skip the value too.
      if (/^-(R|t|b|F|A|-repo|-subject|-body|-body-file|-author-email|-match-head-commit)$/.test(token)) i++;
      continue;
    }
    pr = token;
    break;
  }
  return { pr, repo: repoFlag(command), dir: cdTarget(rawCommand) };
}

function repoFlag(command) {
  const m = command.match(/(?:^|\s)(?:-R|--repo)[\s=]+["']?([\w.-]+\/[\w.-]+)/);
  return m ? m[1] : null;
}

// The folder the merge runs in: the last `cd`, `pushd` or `Set-Location`
// before the merge, so `cd <other repo> && gh pr merge 7` reads that repo's PR.
export function cdTarget(rawCommand) {
  const at = rawCommand.search(/\bgh(?:\.exe)?\s+(?:pr\s+merge|api)\b/i);
  const before = at === -1 ? rawCommand : rawCommand.slice(0, at);
  const cds = [...before.matchAll(/(?:^|[;&|(\n]\s*)(?:cd|pushd|Set-Location|sl)\s+(?:-Path\s+|-LiteralPath\s+)?(?:"([^"]+)"|'([^']+)'|([^\s;&|)]+))/gi)];
  if (!cds.length) return null;
  const last = cds.at(-1);
  return last[1] ?? last[2] ?? last[3];
}

// Git Bash spells C:\x as /c/x; Node needs the Windows form.
function nativePath(dir, base) {
  const drive = dir.match(/^\/([a-z])(\/.*)?$/i);
  const native = drive ? `${drive[1].toUpperCase()}:${drive[2] ?? '/'}` : dir;
  return resolve(base, native);
}

// Required checks by repository. Elsewhere at least one check must pass.
const REQUIRED_CHECKS = { 'YourMagicGenie/Events-YMG-website': REQUIRED_CHECK };

export function judgeChecks(checks, required = REQUIRED_CHECK) {
  if (!Array.isArray(checks) || checks.length === 0) return 'no checks have reported';
  const bad = checks.filter(c => ['fail', 'pending', 'cancel'].includes(c.bucket));
  if (bad.length) return `checks not green: ${bad.map(c => `${c.name}=${c.bucket}`).join(', ')}`;
  if (!required) return checks.some(c => c.bucket === 'pass') ? null : 'no check has passed';
  const named = checks.filter(c => c.name === required);
  if (!named.length) return `the \`${required}\` check has not reported`;
  if (!named.every(c => c.bucket === 'pass')) return `the \`${required}\` check did not pass (${named.map(c => c.bucket).join(', ')})`;
  return null;
}

function gh(args, cwd) {
  return execFileSync('gh', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
}

function readChecks({ pr, repo }, cwd) {
  const name = repo || gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], cwd).trim();
  const args = ['pr', 'checks'];
  if (pr) args.push(pr);
  if (repo) args.push('--repo', repo);
  args.push('--json', 'name,bucket');
  try {
    return { repo: name, checks: JSON.parse(gh(args, cwd)) };
  } catch (error) {
    // `gh pr checks` exits non-zero when checks fail or are pending, but still prints JSON.
    const out = error.stdout?.toString().trim();
    if (out) { try { return { repo: name, checks: JSON.parse(out) }; } catch { /* fall through */ } }
    throw new Error((error.stderr?.toString() || error.message).trim().split('\n')[0]);
  }
}

function deny(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `Never merge on red: ${reason}. Wait for the checks to pass (watch them once with \`gh pr checks <n> --watch\`), fix the failure, or ask the owner.`,
    },
  }));
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  let payload;
  try { payload = JSON.parse(input); } catch { return; }
  const merge = findMerge(payload?.tool_input?.command);
  if (!merge) return;
  const base = payload.cwd || process.cwd();
  let result;
  try {
    result = readChecks(merge, merge.dir ? nativePath(merge.dir, base) : base);
  } catch (error) {
    deny(`could not read the pull request's checks (${error.message})`);
    return;
  }
  const problem = judgeChecks(result.checks, REQUIRED_CHECKS[result.repo] ?? null);
  if (problem) deny(`${result.repo}: ${problem}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
