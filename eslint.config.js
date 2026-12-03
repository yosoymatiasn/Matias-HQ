import babelParser from '@babel/eslint-parser';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    files: ['src/**/*.{js,ts,tsx}'],
    ignores: ['src/**/*.d.ts'],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { parserOpts: { plugins: ['typescript', 'jsx'] } },
      },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: ['src/{features,components}/**/*.{js,ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(runtime|compat)(/|$)',
              allowTypeImports: true,
              message:
                'UI uses typed state/services; browser controllers belong at the adapter boundary.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{js,ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(runtime|compat)(/|$)',
              allowTypeImports: true,
              message: 'Shared components cannot depend on browser controllers.',
            },
            {
              regex: '(^|/)features(/|$)',
              message: 'Shared components cannot depend on feature implementations.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'src/domain/**/*.{js,ts,tsx}',
      'src/persistence/media-validation.ts',
      'src/persistence/legacy-starters.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(runtime|compat|features|components|state)(/|$)',
              allowTypeImports: true,
              message:
                'Keep extracted pure logic independent of UI, state and browser controllers.',
            },
          ],
        },
      ],
    },
  },
];
