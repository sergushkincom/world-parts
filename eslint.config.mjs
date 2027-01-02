// Next.js recommended ESLint setup.
// core-web-vitals = React, React Hooks, accessibility (jsx-a11y) and Next.js rules
// typescript      = typescript-eslint rules
// Docs: https://nextjs.org/docs/app/api-reference/config/eslint
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Rules for the React Compiler, new in eslint-config-next 16. This app does not
    // use the compiler, so they stay off until the components are written for it.
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
