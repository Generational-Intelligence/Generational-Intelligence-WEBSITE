import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const database = process.argv.includes("--database");
const outfile = path.resolve(dir, "../../generated-artifacts/phase1", database ? "integration.cjs" : "unit.cjs");
await build({
  entryPoints: [path.join(dir, "src/__tests__", database ? "enquiry.integration.ts" : "enquiry.test.ts")],
  outfile, bundle: true, platform: "node", format: "cjs", target: "node22",
  external: ["express", "pg", "pg-native", "@replit/connectors-sdk"],
});
const result = spawnSync(process.execPath, ["--test", outfile], {
  stdio: "inherit", env: {
    ...process.env,
    NODE_PATH: [path.join(dir, "node_modules"), path.resolve(dir, "../../lib/db/node_modules")].join(path.delimiter),
  },
});
process.exitCode = result.status ?? 1;
