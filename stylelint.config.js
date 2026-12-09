/**
 * Style rules that come from the project's own rules, not from taste:
 *
 *  - nothing loops (no `infinite` animations);
 *  - no left-side accent bars, whether drawn as a border or as an inset shadow;
 *  - every colour comes from design/tokens.css, so the palette stays the one in the design.
 */
export default {
  rules: {
    'property-disallowed-list': [
      ['/^border-left/', '/^border-inline-start/'],
      { message: 'No left-side accent bars or left-border highlights (project rule).' },
    ],
    'declaration-property-value-disallowed-list': [
      {
        '/^animation/': ['/infinite/'],
        'box-shadow': ['/inset\\s+-?[1-9][\\d.]*px\\s+0(px)?\\s+0(px)?/'],
      },
      { message: 'Nothing loops, and no left-side accent bars (project rules).' },
    ],
    'color-no-hex': [true, { message: 'Use a colour from design/tokens.css.' }],
    'color-named': ['never', { message: 'Use a colour from design/tokens.css.' }],
    'color-no-invalid-hex': true,
    'block-no-empty': true,
    'declaration-block-no-duplicate-properties': true,
    'no-duplicate-selectors': true,
    'unit-no-unknown': true,
    'property-no-unknown': true,
  },
  overrides: [
    {
      files: ['**/design/tokens.css'],
      rules: { 'color-no-hex': null },
    },
  ],
};
