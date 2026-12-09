// Every MCP tool the AI assistant can call, and the gate in front of them:
// a PDF must be open for most tools, and tools that send page content run
// only when the user allowed it in the AI connection window.
import { CONTENT_TOOL_SET, CONTENT_TOOLS } from "./content-tools";
import { MARK_TOOLS } from "./mark-tools";
import { PAGE_TOOLS } from "./page-tools";
import { TEXT_TOOLS } from "./text-tools";
import { ToolError, type Args, type Tool, type McpContext } from "./tool-kit";

export { withMargin } from "./page-tools";
export { ToolError, type McpContext } from "./tool-kit";

const TOOLS: Record<string, Tool> = { ...PAGE_TOOLS, ...CONTENT_TOOL_SET, ...MARK_TOOLS, ...TEXT_TOOLS };
const WITHOUT_PDF: ReadonlySet<string> = new Set(["get_status", "open_pdf", "list_stamps"]);

export const CONTENT_BLOCKED =
  "the user has not allowed sending page text and pictures; ask them to turn on " +
  "'Let the assistant read page text and pictures' in PDFiner's AI connection window";

/** Runs one tool; ToolError messages are meant for the assistant. */
export async function runTool(ctx: McpContext, tool: string, args: unknown): Promise<unknown> {
  const run = TOOLS[tool];
  if (!run) throw new ToolError(`unknown tool ${tool}`);
  const given = typeof args === "object" && args !== null ? (args as Args) : {};
  if (!WITHOUT_PDF.has(tool) && ctx.pages().length === 0) throw new ToolError("no PDF is open; use open_pdf first");
  if (CONTENT_TOOLS.has(tool) && !ctx.contentAllowed()) throw new ToolError(CONTENT_BLOCKED);
  return run(ctx, given);
}

/** Names of all tools (kept equal to the Rust tool list by a test). */
export const TOOL_NAMES: readonly string[] = Object.keys(TOOLS);
