// Correctness first. Intentional cascade overrides and reduced-motion !important stay valid.
export default {
  overrides: [
    {
      files: ['src/features/**/*.css'],
      rules: {
        // Feature sheets may refine named controls; app-wide element defaults stay in base.
        'selector-disallowed-list': [
          '/^(?:html|body|:root|\\*|button|input|textarea|select|a|dialog)(?:$|[\\s.#:[>])/',
        ],
      },
    },
  ],
  rules: {
    'property-no-unknown': true,
    'declaration-property-value-no-unknown': true,
    'declaration-block-no-duplicate-properties': [
      true,
      { ignore: ['consecutive-duplicates-with-different-syntaxes'] },
    ],
    'color-no-invalid-hex': true,
    'unit-no-unknown': true,
    'at-rule-no-unknown': true,
    'selector-type-no-unknown': true,
    'selector-pseudo-class-no-unknown': true,
    'selector-pseudo-element-no-unknown': true,
  },
};
