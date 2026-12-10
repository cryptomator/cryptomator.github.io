import js from '@eslint/js';
import configPrettier from 'eslint-config-prettier';
import astro from 'eslint-plugin-astro';
import pluginVue from 'eslint-plugin-vue';
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Safari drops the list role of a list styled `list-style: none`, so such lists restore it with `role="list"`.
const listRoles = { ul: ['list'], ol: ['list'] };

export default defineConfig(
  // `.claude/` and `.turbo/` hold local agent state, including other worktrees of this repository.
  globalIgnores(['dist/', '.astro/', 'public/', '.claude/', '.turbo/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  astro.configs['jsx-a11y-recommended'],
  pluginVue.configs['flat/recommended'],
  // The plugin's setup block carries browser globals but no `files`, which would leak them into build-time code.
  pluginVueA11y.configs['flat/recommended'].map((config) => ({ ...config, files: ['**/*.vue'] })),
  {
    files: ['**/*.{js,mjs}'],
    ignores: ['src/scripts/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.vue', 'src/scripts/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Frontmatter runs at build time, `<script>` tags in the browser.
    files: ['**/*.astro'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/*.astro'],
    rules: {
      'astro/jsx-a11y/no-redundant-roles': ['error', listRoles],
      // An icon with `role="img"` and a tooltip takes focus, so keyboard users reach the tooltip that describes it.
      'astro/jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel', 'img'], allowExpressionValues: true }],
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // HTML associates a label by nesting or by `for`; the default demands both.
      'vuejs-accessibility/label-has-for': ['error', { required: { some: ['nesting', 'id'] } }],
      'vuejs-accessibility/no-redundant-roles': ['error', listRoles],
      // Islands bind build-time i18n and Markdown output with `v-html`, never user input.
      'vue/no-v-html': 'off',
      // Island names follow their page or widget, not the multi-word rule.
      'vue/multi-word-component-names': ['error', { ignores: ['Captcha', 'Checkbox', 'Webinar'] }],
    },
  },
  {
    // Classic scripts configure or call the globals of the third-party scripts they run beside.
    files: ['src/scripts/*.js'],
    languageOptions: {
      globals: { umami: 'readonly', DiscourseEmbed: 'writable', MathJax: 'writable' },
    },
  },
  configPrettier,
);
