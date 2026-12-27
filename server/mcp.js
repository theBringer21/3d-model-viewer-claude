// Minimal MCP server over stdin/stdout: one JSON message per line.
import { createInterface } from "node:readline";

const METHOD_NOT_FOUND = -32601;

export function serveTools({ name, version, tools }) {
  const methods = {
    initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version } }),
    ping: () => ({}),
    "tools/list": () => ({ tools: tools.map(({ run, ...description }) => description) }),
    "tools/call": async ({ name: wanted, arguments: args = {} }) => {
      const tool = tools.find((t) => t.name === wanted);
      const reply = (text, isError = false) => ({ content: [{ type: "text", text }], isError });
      if (!tool) return reply(`Unknown tool: ${wanted}`, true);
      return tool.run(args).then((text) => reply(text), (error) => reply(error.message, true));
    },
  };
  const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

  const input = createInterface({ input: process.stdin });
  input.on("line", async (line) => {
    if (!line.trim()) return;
    const { id, method, params = {} } = JSON.parse(line);
    if (id === undefined) return; // a notification, needs no answer
    const run = methods[method];
    if (!run) return send({ id, error: { code: METHOD_NOT_FOUND, message: `Unknown method: ${method}` } });
    send({ id, result: await run(params) });
  });
  input.on("close", () => process.exit(0)); // Claude closed: free the address
}
