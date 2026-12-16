/* Rregullat qe kapin gabimet qe thyejne panelin ne kohe ekzekutimi.
   no-undef kapi me 16.12.2026 defektin qe i kishte prishur check-out-in
   dhe shtimin e pikes ne prodhim — nje gabim qe asnje test i bazes
   nuk do ta kapte dot. */
export default [
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: {
        window: "readonly", document: "readonly", navigator: "readonly",
        localStorage: "readonly", location: "readonly", console: "readonly",
        fetch: "readonly", crypto: "readonly", setTimeout: "readonly",
        clearTimeout: "readonly", setInterval: "readonly", Blob: "readonly",
        URL: "readonly", Response: "readonly", Event: "readonly",
        CustomEvent: "readonly", FormData: "readonly", Intl: "readonly",
        DecompressionStream: "readonly", TextEncoder: "readonly",
        requestAnimationFrame: "readonly", history: "readonly",
        self: "readonly", caches: "readonly", atob: "readonly", btoa: "readonly",
        HTMLInputElement: "readonly", getComputedStyle: "readonly",
        URLSearchParams: "readonly", caches: "readonly", clients: "readonly",
        PointerEvent: "readonly", AbortController: "readonly"
      }
    },
    rules: {
      // Kapi me 16.12.2026 nje const qe mbulonte nje funksion te modulit:
      // emri bllokohej per gjithe bllokun dhe thirrja me siper plaste me
      // ReferenceError. Pa kete rregull, deshtimi ishte krejt i heshtur.
      "no-use-before-define": ["error", { functions: false, variables: true }],

      "no-undef": "error",
      "no-unused-vars": ["warn", { args: "none", varsIgnorePattern: "^_" }],
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-unreachable": "error",
      "no-const-assign": "error",
      "no-redeclare": "error",
      "no-self-assign": "error",
      "no-constant-condition": "warn",
      "no-empty": ["warn", { allowEmptyCatch: true }]
    }
  }
];
