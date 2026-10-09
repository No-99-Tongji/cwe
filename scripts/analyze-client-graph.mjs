import { readFileSync, writeFileSync } from "node:fs";

const graphPath = "/tmp/client-module-graph.json";
const outputPath = "/tmp/client-graph-cycles.txt";
const modules = JSON.parse(readFileSync(graphPath, "utf8"));
const byId = new Map(modules.map((module) => [module.id, module]));
const indexById = new Map();
const lowLinkById = new Map();
const stack = [];
const onStack = new Set();
const components = [];
let nextIndex = 0;

function visit(id) {
  indexById.set(id, nextIndex);
  lowLinkById.set(id, nextIndex);
  nextIndex += 1;
  stack.push(id);
  onStack.add(id);

  for (const target of byId.get(id)?.importedIds ?? []) {
    if (!byId.has(target)) continue;
    if (!indexById.has(target)) {
      visit(target);
      lowLinkById.set(id, Math.min(lowLinkById.get(id), lowLinkById.get(target)));
    } else if (onStack.has(target)) {
      lowLinkById.set(id, Math.min(lowLinkById.get(id), indexById.get(target)));
    }
  }

  if (lowLinkById.get(id) !== indexById.get(id)) return;
  const component = [];
  let member;
  do {
    member = stack.pop();
    onStack.delete(member);
    component.push(member);
  } while (member !== id);
  components.push(component);
}

for (const { id } of modules) {
  if (!indexById.has(id)) visit(id);
}

const selfCycles = components.filter(([id]) => (byId.get(id)?.importedIds ?? []).includes(id));
const cycles = components.filter((component) => component.length > 1 || selfCycles.includes(component));
const projectCycles = cycles.filter((component) => component.some((id) => /(?:\/src\/|virtual:vite-rsc|vinext|next\/)/.test(id)));
const lines = [
  `MODULE_COUNT: ${modules.length}`,
  `SCC_COUNT: ${components.length}`,
  `CYCLE_COUNT: ${cycles.length}`,
  `SELF_CYCLE_COUNT: ${selfCycles.length}`,
  `PROJECT_RELATED_CYCLES: ${projectCycles.length}`,
  "",
];

for (const [index, component] of cycles.entries()) {
  const related = projectCycles.includes(component) ? " project-related" : "";
  lines.push(`CYCLE ${index + 1}${related}:`);
  lines.push(...component.map((id) => `  ${id}`));
  lines.push("");
}

writeFileSync(outputPath, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
