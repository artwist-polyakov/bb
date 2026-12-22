import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { codexBridgePlugin } from "./codex-build.mjs";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
for (const [agent, displayName] of [
  ["codex", "Codex Multi"],
  ["dsh", "DSH ACP Multi"],
]) {
  const id = `${agent}-multi`;
  const outdir = join("dist", id);
  await mkdir(outdir, { recursive: true });
  await copyFile("../../../LICENSE", join(outdir, "LICENSE"));
  await copyFile("README.md", join(outdir, "README.md"));
  const manifest = {
    name: `bb-plugin-${id}`,
    version,
    license: "MIT",
    type: "module",
    private: true,
    engines: { bb: ">=0.52.0", bbPluginSdk: ">=0.6.255" },
    keywords: ["bb-plugin"],
    bb: {
      name: displayName,
      branding: { icon: "Layers" },
      description: `${displayName} reads instructions and skills from the active project folders.`,
      server: "./server.js",
      host: "./host.js",
      experimental_providers: [{ kind: "agent", id, displayName }],
    },
  };
  await writeFile(
    join(outdir, "package.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  await build({
    entryPoints: { server: `${agent}-server.ts`, host: `${agent}-host.ts` },
    outdir,
    bundle: true,
    platform: "node",
    target: "node22",
    format: "esm",
    plugins: agent === "codex" ? [codexBridgePlugin] : [],
  });
  execFileSync("bb", ["plugin", "build", outdir], { stdio: "inherit" });
}
