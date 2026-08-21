import type { Plugin } from "@opencode-ai/plugin"

const WRITE_TOOLS = new Set(["write", "edit", "apply_patch"])
const SKIP_PREFIXES = ["node_modules", ".git", "graphify-out", ".next"]

let pending = false

const inScope = (p: string) =>
  (p.replace(/\\/g, "/").split("/").find(Boolean) ?? "") === "src" ||
  (p.replace(/\\/g, "/").split("/").find(Boolean) ?? "") === "apps"

export const GraphifyPlugin: Plugin = async ({ $, directory }) => {
  return {
    "tool.execute.after": async (input) => {
      const file = (input as { args?: { file_path?: string } }).args?.file_path
      if (!file) return
      if (WRITE_TOOLS.has(input.tool) && inScope(file) && !SKIP_PREFIXES.some((s) => file.includes(s))) {
        pending = true
      }
    },
    event: async ({ event }) => {
      if (event.type !== "session.idle" || !pending) return
      pending = false
      try {
        await $`graphify update ${directory}`.quiet()
      } catch {
        // best-effort: hooks + commit-time rebuild still cover it
      }
    },
  }
}
