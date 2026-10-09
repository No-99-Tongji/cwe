import { appendFileSync, writeFileSync } from "node:fs";

const traceFile = "/tmp/client-build-trace.log";
const moduleTraceFile = "/tmp/client-module-trace.log";
const moduleGraphFile = "/tmp/client-module-graph.json";

function write(label, environment, hook, phase, startedAt) {
  const duration = startedAt ? ` ${Date.now() - startedAt}ms` : "";
  appendFileSync(traceFile, `[TRACE ${label}][${environment}] ${hook} ${phase}${duration}\n`);
}

function writeModule(hook, phase, environment, id) {
  if (environment !== "client") return;
  appendFileSync(moduleTraceFile, `[${hook}] ${phase} ${id}\n`);
}

function asArray(value) {
  return Array.isArray(value) ? value : value ? [...value] : [];
}

function writeClientModuleGraph(pluginContext) {
  const modules = [];
  for (const id of pluginContext.getModuleIds()) {
    const info = pluginContext.getModuleInfo(id);
    if (!info) continue;
    modules.push({
      id,
      isEntry: Boolean(info.isEntry),
      isExternal: Boolean(info.isExternal),
      importedIds: asArray(info.importedIds),
      dynamicallyImportedIds: asArray(info.dynamicallyImportedIds),
      importers: asArray(info.importers),
      dynamicImporters: asArray(info.dynamicImporters),
      exports: asArray(info.exports ?? info.exportedBindings),
      moduleSideEffects: info.moduleSideEffects ?? null,
      metaKeys: Object.keys(info.meta ?? {}),
    });
  }
  writeFileSync(moduleGraphFile, `${JSON.stringify(modules, null, 2)}\n`);
}

export function buildTracePlugin(label, enforce) {
  const around = (hook) => function tracedHook() {
    const environment = this.environment?.name ?? "unknown";
    const startedAt = Date.now();
    write(label, environment, hook, "START");
    write(label, environment, hook, "END", startedAt);
  };
  return {
    name: `build-trace-${label.toLowerCase()}`,
    enforce,
    buildStart: around("buildStart"),
    renderStart: around("renderStart"),
    renderChunk: around("renderChunk"),
    generateBundle: around("generateBundle"),
    writeBundle: around("writeBundle"),
    closeBundle: around("closeBundle"),
    buildEnd(error) {
      const environment = this.environment?.name ?? "unknown";
      const startedAt = Date.now();
      write(label, environment, "buildEnd", "START");
      if (!error && label === "PRE" && environment === "client") {
        writeClientModuleGraph(this);
      }
      write(label, environment, "buildEnd", "END", startedAt);
    },
    async resolveId(source, importer) {
      const environment = this.environment?.name ?? "unknown";
      const id = `${source} <- ${importer ?? "<entry>"}`;
      writeModule("resolveId", "START", environment, id);
      writeModule("resolveId", "END", environment, id);
      return null;
    },
    load(id) {
      const environment = this.environment?.name ?? "unknown";
      writeModule("load", "START", environment, id);
      writeModule("load", "END", environment, id);
      return null;
    },
    transform(_code, id) {
      const environment = this.environment?.name ?? "unknown";
      writeModule("transform", "START", environment, id);
      writeModule("transform", "END", environment, id);
      return null;
    },
  };
}

export function clientFinalizationProbe(mode) {
  return {
    name: `debug-client-finalization-${mode}`,
    configEnvironment(name) {
      if (name !== "client" || mode === "none") return;

      const rolldownOptions = {};
      if (mode === "tree-shake-off" || mode === "both-off") {
        rolldownOptions.treeshake = false;
      }
      if (mode === "code-splitting-off" || mode === "both-off") {
        rolldownOptions.output = { codeSplitting: false };
      }

      return { build: { rolldownOptions } };
    },
  };
}
