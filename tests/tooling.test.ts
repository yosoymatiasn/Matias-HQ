import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import stylelint from 'stylelint';
import styleConfig from '../stylelint.config.js';

test('import guards reject controller back-edges while allowing pure helpers and type contracts', async () => {
  const eslint = new ESLint();
  const cases = [
    ['src/features/dev/probe.ts', "import { state } from '../../runtime/app.js';", true],
    ['src/components/probe.ts', "export { DevPanel } from '../features/dev/DevPanel';", true],
    ['src/domain/probe.ts', "import { state } from '../runtime/app.js';", true],
    ['src/persistence/media-validation.ts', "import { state } from '../runtime/app.js';", true],
    [
      'src/domain/probe.ts',
      "import type { WorkspaceV1 } from '../persistence/workspace-v1';",
      false,
    ],
    ['src/features/dev/probe.ts', "import { uid } from '../../domain/id';", false],
  ] as const;
  for (const [filePath, code, rejected] of cases) {
    const [result] = await eslint.lintText(code, { filePath });
    assert.equal(
      result.messages.some((m) => m.ruleId === 'no-restricted-imports'),
      rejected,
      filePath,
    );
    assert.equal(result.fatalErrorCount, 0);
  }
});

test('CSS guards reject invalid declarations, selectors, duplicates and unscoped feature defaults', async () => {
  for (const code of [
    '.dev-note { colour: red }',
    '.dev-note { width: banana }',
    '.dev-note { color: red; color: blue }',
    '.dev-note:hovr { color: red }',
    'button { color: red }',
  ]) {
    const result = await stylelint.lint({
      code,
      codeFilename: 'src/features/dev/probe.css',
      config: styleConfig,
    });
    assert.equal(result.errored, true, code);
  }
  const result = await stylelint.lint({
    code: '.dev-note button { color: var(--ink) }',
    codeFilename: 'src/features/dev/probe.css',
    config: styleConfig,
  });
  assert.equal(result.errored, false);
});
