import {
  type BridgeExecutionOptions,
  type ProviderBridgeDefinition,
  createBridgeIo,
  experimental_defineProviderBridge,
  threadStartParamsSchema,
  turnStartParamsSchema,
  runBridgeRequest,
} from "@get-bb/plugin-sdk/provider-bridge";
import { z } from "zod";
import { collectContext, type FolderContext } from "./context.js";
import { resolveFolders } from "./folders.js";

type Prepare = (
  options: BridgeExecutionOptions,
  context: FolderContext,
  tempDir: string,
) => BridgeExecutionOptions | Promise<BridgeExecutionOptions>;

const request = z
  .object({
    id: z.union([z.number(), z.string()]),
    method: z.string(),
    params: z.unknown(),
  })
  .passthrough();
const opening = new Set(["thread/start", "thread/resume", "thread/fork"]);
const stop = z.object({ threadId: z.string(), intent: z.string().optional() });

export function withFolderContext(
  bridge: ProviderBridgeDefinition,
  prepare: Prepare,
  prepareOnTurn: boolean,
) {
  let tempDir: string;
  const sessions = new Map<string, FolderContext>();
  const { sendError } = createBridgeIo();

  async function handleRequest(message: z.infer<typeof request>) {
    if (message.method === "turn/start") {
      const params = turnStartParamsSchema.parse(message.params);
      const context = sessions.get(params.threadId);
      if (!context)
        throw new Error("Multi-repo context is missing. Reopen the session.");
      params.options = await prepare(params.options, context, tempDir);
      bridge.handleLine(JSON.stringify({ ...message, params }));
      return;
    }
    const params = threadStartParamsSchema.parse(message.params);
    sessions.delete(params.threadId);
    const context = await collectContext(await resolveFolders(params), tempDir);
    params.options = await prepare(params.options, context, tempDir);
    if (prepareOnTurn) sessions.set(params.threadId, context);
    bridge.handleLine(JSON.stringify({ ...message, params }));
  }

  return experimental_defineProviderBridge({
    ...bridge,
    start(context) {
      tempDir = context.tempDir;
      bridge.start?.(context);
    },
    handleLine(line) {
      let payload: unknown;
      try {
        payload = JSON.parse(line);
      } catch {
        return bridge.handleLine(line);
      }
      const decoded = request.safeParse(payload);
      if (!decoded.success) return bridge.handleLine(line);
      const message = decoded.data;
      if (
        message.method === "thread/stop" ||
        message.method === "thread/discard"
      ) {
        const params = stop.safeParse(message.params);
        if (params.success && params.data.intent !== "interrupt")
          sessions.delete(params.data.threadId);
      }
      if (
        opening.has(message.method) ||
        (message.method === "turn/start" && prepareOnTurn)
      )
        runBridgeRequest({ request: message, sendError, handleRequest });
      else bridge.handleLine(line);
    },
  });
}
