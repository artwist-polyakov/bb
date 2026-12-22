import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BridgeExecutionOptions } from "@get-bb/plugin-sdk/provider-bridge";
import { experimental_acpLaunchSpecSchema } from "@get-bb/plugin-sdk/provider-bridge/acp";
import type { FolderContext } from "./context.js";

const sectionModule = `
  export const inject = ["systemPrompt"];
  export function apply(ctx, { text }) {
    ctx.systemPrompt.section({
      name: "bb:multi-repo", order: 10300, text, interpolate: false,
    });
    ctx.on("system-prompt/assemble", (assembly, _context, next) => {
      if (assembly.sections.some(section => section.complete)) {
        throw new Error("DSH's complete system prompt excludes the multi-repo instructions.");
      }
      return next();
    });
    ctx.provide("bbWorkspaceReady", { ready: true });
  }
`;

export async function prepareDsh(
  options: BridgeExecutionOptions,
  context: FolderContext,
  tempDir: string,
): Promise<BridgeExecutionOptions> {
  const { instructions, skillDirs } = context;
  if (!instructions && skillDirs.length === 0) return options;
  const launch = experimental_acpLaunchSpecSchema.parse(
    options.providerOptions?.acpLaunchSpec,
  );
  const patch = [];
  if (instructions) {
    patch.push(
      {
        insert: [
          {
            id: "bb-multi-repo",
            name: `data:text/javascript,${encodeURIComponent(sectionModule)}`,
            config: { text: instructions },
          },
        ],
      },
      { id: "acp", inject: ["acpAppStartup", "bbWorkspaceReady"] },
    );
  }
  if (skillDirs.length > 0) {
    patch.push({
      insert: [
        {
          id: "bb-multi-skills",
          name: "@deepseek-ai/dsh-skill-filesystem",
          config: {
            providerName: "bb-multi",
            includeDefaultRoots: false,
            customSkillDirs: skillDirs,
          },
        },
      ],
    });
  }
  const file = join(tempDir, `dsh-${randomUUID()}.yml`);
  await writeFile(file, JSON.stringify(patch), { mode: 0o600, flag: "wx" });
  return {
    ...options,
    providerOptions: {
      ...options.providerOptions,
      acpLaunchSpec: { ...launch, args: [...launch.args, "--patch", file] },
    },
  };
}
