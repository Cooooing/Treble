import { defineConfig } from "@soybeanjs/eslint-config-vue";

export default defineConfig({
  overrides: {
    "vue/html-closing-bracket-newline": "off",
    "vue/html-indent": "off",
    "vue/component-name-in-template-casing": [
      "warn",
      "PascalCase",
      {
        registeredComponentsOnly: false,
        ignores: ["/^icon-/"],
      },
    ],
  },
});
