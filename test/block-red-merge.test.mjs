import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findMerge, judgeChecks } from '../.claude/hooks/block-red-merge.mjs';

test('the merge hook recognizes gh merges and ignores everything else', () => {
  assert.equal(findMerge('git status'), null);
  assert.equal(findMerge('gh pr checks 12 --watch'), null);
  assert.equal(findMerge('gh pr view 12'), null);
  assert.deepEqual(findMerge('gh pr merge 160 --squash --delete-branch'), { pr: '160', repo: null });
  assert.deepEqual(findMerge('cd /c/x && gh pr merge --squash 161'), { pr: '161', repo: null });
  assert.deepEqual(findMerge('gh pr merge -R YourMagicGenie/ymg-atlas-website 7 --squash'), { pr: '7', repo: 'YourMagicGenie/ymg-atlas-website' });
  assert.deepEqual(findMerge('gh pr merge --squash'), { pr: null, repo: null }, 'no number means the current branch');
  assert.deepEqual(findMerge('gh pr merge --subject "Fix thing" 9'), { pr: '9', repo: null });
  assert.deepEqual(findMerge('gh api -X PUT repos/o/r/pulls/42/merge'), { pr: '42', repo: null });
  assert.deepEqual(findMerge('& gh pr merge 5 --squash'), { pr: '5', repo: null }, 'PowerShell call operator');
  assert.deepEqual(findMerge('if true; then gh pr merge 6; fi'), { pr: '6', repo: null });
});

test('the merge hook ignores the merge command when it is only text', () => {
  assert.equal(findMerge('git commit -m "Deny `gh pr merge` unless green"'), null);
  assert.equal(findMerge("echo 'run gh pr merge 3 later'"), null);
  assert.equal(findMerge("git commit -q -F - <<'EOF'\nThe hook denies `gh pr merge` calls.\ngh pr merge 7\nEOF\ngit push"), null);
  assert.equal(findMerge("git commit -m @'\ngh pr merge 8\n'@"), null);
  assert.equal(findMerge('grep -n "gh pr merge" docs/*.md'), null);
  assert.equal(findMerge('npx ghost gh-pr-merge'), null);
  assert.deepEqual(findMerge("git commit -m 'x' && gh pr merge 9 --squash"), { pr: '9', repo: null }, 'a real merge after quoted text');
});

test('the merge hook allows only a passing test check with nothing failing or pending', () => {
  assert.equal(judgeChecks([{ name: 'test', bucket: 'pass' }, { name: 'performance', bucket: 'skipping' }]), null);
  assert.match(judgeChecks([]), /no checks/);
  assert.match(judgeChecks([{ name: 'test', bucket: 'pending' }]), /test=pending/);
  assert.match(judgeChecks([{ name: 'test', bucket: 'fail' }]), /test=fail/);
  assert.match(judgeChecks([{ name: 'test', bucket: 'pass' }, { name: 'performance', bucket: 'fail' }]), /performance=fail/);
  assert.match(judgeChecks([{ name: 'test', bucket: 'skipping' }]), /did not pass/);
  assert.match(judgeChecks([{ name: 'lint', bucket: 'pass' }]), /has not reported/);
});

test('the merge hook is wired for Bash and PowerShell and fails closed', () => {
  const settings = JSON.parse(readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8'));
  const entry = settings.hooks.PreToolUse.find(e => e.matcher === 'Bash|PowerShell');
  assert.ok(entry, 'PreToolUse entry for Bash|PowerShell');
  assert.match(entry.hooks[0].command, /block-red-merge\.mjs/);
  assert.equal(entry.hooks[0].onFailure, 'block');
});
