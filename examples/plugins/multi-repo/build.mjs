import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import toolbox from "@hugeicons/core-free-icons/ToolboxIcon";
import { build } from "esbuild";
import { codexBridgePlugin } from "./codex-build.mjs";

const codex = await readFile(
  "../../../plugins/provider-codex/icons/codex.svg",
  "utf8",
);
const omp = await readFile(
  "../../../plugins/provider-acp/icons/omp.svg",
  "utf8",
);
const dsh = `<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  ${toolbox.map(([, { d }]) => `<path d="${d}"/>`).join("\n  ")}
</g>`;

function multiIcon(base) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
  <clipPath id="base"><path d="M0 0H24V13.5L18 10.5L10.5 14.25V24H0Z"/></clipPath>
  <g clip-path="url(#base)">${base}</g>
  <path d="M12 16L18 13L24 16L18 19ZM12 18L18 21L24 18V20.5L18 23.5L12 20.5Z"/>
</svg>\n`;
}

const { version } = JSON.parse(await readFile("package.json", "utf8"));
for (const [agent, displayName, icon] of [
  ["codex", "Codex Multi", codex],
  ["dsh", "DSH ACP Multi", dsh],
  [
    "omp",
    "OMP Multi",
    `<g transform="translate(-3 0) scale(.83 1)">${omp}</g>`,
  ],
]) {
  const id = `${agent}-multi`;
  const outdir = join("dist", id);
  await mkdir(outdir, { recursive: true });
  await copyFile("../../../LICENSE", join(outdir, "LICENSE"));
  await copyFile("README.md", join(outdir, "README.md"));
  if (agent === "dsh")
    await copyFile(
      "node_modules/@hugeicons/core-free-icons/LICENSE.md",
      join(outdir, "LICENSE-Hugeicons.md"),
    );
  await writeFile(join(outdir, "icon.svg"), multiIcon(icon));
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
      branding: { icon: "./icon.svg" },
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
