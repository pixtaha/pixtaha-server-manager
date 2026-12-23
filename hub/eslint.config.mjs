import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...next,
  ...nextTs,
  { ignores: [".next/**", "node_modules/**", "public/sw.js", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  {
    rules: {
      // A 401 from the live poll must leave the app with a full page load (drops every cached
      // server component), so window.location is used on purpose there.
      "@next/next/no-location-assign-relative-destination": "off",
      // The hub restores browser-only state after mount (theme, drafts, route-change close) to keep
      // server and client HTML identical. These two rules flag that pattern; kept visible as warnings.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
];

export default config;
