#!/usr/bin/env node
// Never merge on red (owner rule, 4 December 2026).
//
// Claude Code PreToolUse hook for the Bash and PowerShell tools. On a private
// repository on GitHub Free, branch protection is not enforced, so GitHub
// itself no longer stops a merge while the required `test` check is red,
// pending or missing. This hook stops Claude Code from doing it: a
// `gh pr merge` (or a REST merge call through `gh api`) is denied unless the
// pull request's checks include a passing `test` and no check is failing,
// pending or cancelled. Skipped checks (for example `performance` on a
// docs-only change) are fine.
//
// It fails closed: if the pull request or its checks cannot be read, the merge
// is denied with the reason. It does not cover merges made in the GitHub web UI.
import { execFileSync } from 'node:child_process';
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
  return { pr, repo: repoFlag(command) };
}

function repoFlag(command) {
  const m = command.match(/(?:^|\s)(?:-R|--repo)[\s=]+["']?([\w.-]+\/[\w.-]+)/);
  return m ? m[1] : null;
}

export function judgeChecks(checks) {
  if (!Array.isArray(checks) || checks.length === 0) return `no checks have reported, so \`${REQUIRED_CHECK}\` has not passed`;
  const bad = checks.filter(c => ['fail', 'pending', 'cancel'].includes(c.bucket));
  if (bad.length) return `checks not green: ${bad.map(c => `${c.name}=${c.bucket}`).join(', ')}`;
  const required = checks.filter(c => c.name === REQUIRED_CHECK);
  if (!required.length) return `the \`${REQUIRED_CHECK}\` check has not reported`;
  if (!required.every(c => c.bucket === 'pass')) return `the \`${REQUIRED_CHECK}\` check did not pass (${required.map(c => c.bucket).join(', ')})`;
  return null;
}

function readChecks({ pr, repo }, cwd) {
  const args = ['pr', 'checks'];
  if (pr) args.push(pr);
  if (repo) args.push('--repo', repo);
  args.push('--json', 'name,bucket');
  try {
    return JSON.parse(execFileSync('gh', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }));
  } catch (error) {
    // `gh pr checks` exits non-zero when checks fail or are pending, but still prints JSON.
    const out = error.stdout?.toString().trim();
    if (out) { try { return JSON.parse(out); } catch { /* fall through */ } }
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
  let checks;
  try {
    checks = readChecks(merge, payload.cwd || process.cwd());
  } catch (error) {
    deny(`could not read the pull request's checks (${error.message})`);
    return;
  }
  const problem = judgeChecks(checks);
  if (problem) deny(problem);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
