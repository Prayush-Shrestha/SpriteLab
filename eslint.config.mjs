import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });
const config = [...compat.extends("next/core-web-vitals", "next/typescript"), { ignores: [".next/**", ".next-dev/**", ".next-build/**", "node_modules/**", "next-env.d.ts", "electron-dist/**", "out/**", "release/**"] }, { files: ["scripts/*.cjs", "tests/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } }];
export default config;
