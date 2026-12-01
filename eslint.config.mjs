// ESLint voor Open E-lab (flat config, ESLint 9). De regels komen van eslint-config-next:
// React, hooks, toegankelijkheid en de Next.js-valkuilen. Draait lokaal met `npm run lint`
// en in CI (.github/workflows/ci.yml).
import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Onze afbeeldingen zijn QR-codes en uploads als data-URL; next/image brengt daar niets.
      "@next/next/no-img-element": "off",
    },
  },
  // De lagen van de app, van onder naar boven: lib, werkvormen en components, app.
  // Een lagere laag kent de hogere niet. Zie docs/ARCHITECTUUR.md.
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/components/*", "@/app/*"],
              message: "src/lib kent geen schermen: verplaats dit naar een werkvorm of een onderdeel.",
            },
            {
              // Het register en zijn types mogen wel: daar staat wat elke werkvorm kan.
              regex: "^@/werkvormen/(?!register$|soorten$)",
              message: "src/lib gebruikt van de werkvormen alleen het register (@/werkvormen/register).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/werkvormen/**", "src/components/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/app/*"], message: "Een onderdeel of werkvorm importeert niets uit een pagina." }] },
      ],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      ".claude/**",
      "playwright-report/**",
      "test-results/**",
      // Gegenereerd door Next.js; niet van ons.
      "next-env.d.ts",
    ],
  },
];

export default config;
