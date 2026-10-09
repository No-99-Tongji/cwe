import { rmSync, writeFileSync, appendFileSync } from "node:fs";
import { createBuilder } from "vite";

const trace = "/tmp/client-build-trace.log";
const plugins = "/tmp/client-plugin-order.log";
const moduleTrace = "/tmp/client-module-trace.log";
const moduleGraph = "/tmp/client-module-graph.json";
rmSync(trace, { force: true });
rmSync(moduleTrace, { force: true });
rmSync(moduleGraph, { force: true });
process.env.CWE_CLIENT_BUILD_DIAGNOSTIC = "1";

const builder = await createBuilder();
const environments = Object.keys(builder.environments);
console.log("CLIENT_ENVIRONMENTS", environments.join(", "));
const client = builder.environments.client;
if (!client) throw new Error("CLIENT_ENVIRONMENT_MISSING");
writeFileSync(plugins, client.config.plugins.map((plugin, index) => `${String(index + 1).padStart(2, "0")} ${plugin.name}`).join("\n") + "\n");

const timeout = new Promise((_, reject) => setTimeout(() => {
  const handles = process._getActiveHandles().map((handle) => handle.constructor?.name ?? typeof handle);
  const requests = process._getActiveRequests().map((request) => request.constructor?.name ?? typeof request);
  appendFileSync(trace, `CLIENT_BUILD_TIMEOUT\nACTIVE_HANDLES ${handles.join(", ")}\nACTIVE_REQUESTS ${requests.join(", ")}\n`);
  reject(new Error("CLIENT_BUILD_TIMEOUT"));
}, 120_000));

await Promise.race([builder.build(client), timeout]);
console.log("CLIENT_BUILD_PASS");
