import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],

  bundle: true,

  platform: "node",

  target: "node22",

  format: ["esm"],

  outDir: "dist",

  splitting: false,

  clean: true,

  treeshake: true,

  sourcemap: true,

  minify: false,

  dts: false,

  skipNodeModulesBundle: true,

  shims: false,

  // tsconfig `paths` (@/*, @repo/types/*) are resolved by esbuild itself. Do not add
  // esbuild-plugin-tsconfig-paths back: it ran ts.createProgram per file (451 s builds).
});