import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import parser from '@babel/eslint-parser';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
const files = walk(path.join(root, 'src')).filter(
  (file) => /\.[jt]sx?$/.test(file) && !file.endsWith('.d.ts'),
);
const known = new Set(files);
const graph = new Map();
const failures = [];
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const { ast } = parser.parseForESLint(source, {
    filePath: file,
    sourceType: 'module',
    requireConfigFile: false,
    babelOptions: { parserOpts: { plugins: ['typescript', 'jsx'] } },
  });
  if (file.endsWith('.js')) {
    const directive = ast.comments?.find((comment) => /@ts-check\b/.test(comment.value));
    if (directive && directive.start > (ast.body[0]?.start ?? Infinity))
      failures.push(`${path.relative(root, file)}: @ts-check must precede all statements.`);
  }
  const imports = ast.body.filter(
    (node) =>
      node.source?.value?.startsWith('.') &&
      node.importKind !== 'type' &&
      node.exportKind !== 'type' &&
      !(
        node.specifiers?.length &&
        node.specifiers.every((item) => item.importKind === 'type' || item.exportKind === 'type')
      ),
  );
  const dependencies = imports.flatMap((node) => {
    const target = path.resolve(path.dirname(file), node.source.value);
    return [
      target,
      ...['.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js'].map(
        (suffix) => target + suffix,
      ),
    ].filter((candidate) => known.has(candidate));
  });
  graph.set(file, [...new Set(dependencies)]);
}
// Tarjan SCCs: source-level value edges, including comparison/preview paths.
let next = 0;
const indices = new Map(),
  low = new Map(),
  stack = [],
  active = new Set(),
  components = [];
function visit(file) {
  indices.set(file, next);
  low.set(file, next++);
  stack.push(file);
  active.add(file);
  for (const target of graph.get(file)) {
    if (!indices.has(target)) {
      visit(target);
      low.set(file, Math.min(low.get(file), low.get(target)));
    } else if (active.has(target)) low.set(file, Math.min(low.get(file), indices.get(target)));
  }
  if (low.get(file) === indices.get(file)) {
    const component = [];
    let item;
    do {
      item = stack.pop();
      active.delete(item);
      component.push(item);
    } while (item !== file);
    if (component.length > 1 || graph.get(file).includes(file)) components.push(component);
  }
}
for (const file of files) if (!indices.has(file)) visit(file);
const cycles = components
  .flatMap((component) => {
    const members = new Set(component);
    return component.flatMap((from) =>
      graph
        .get(from)
        .filter((to) => members.has(to))
        .map((to) => `${path.relative(root, from)} -> ${path.relative(root, to)}`),
    );
  })
  .sort();
if (process.argv.includes('--report')) {
  console.log(
    JSON.stringify(
      {
        files: files.length,
        edges: [...graph.values()].reduce((n, values) => n + values.length, 0),
        components: components.map((c) => c.map((f) => path.relative(root, f)).sort()),
        cycles,
      },
      null,
      2,
    ),
  );
} else {
  const baseline = JSON.parse(
    fs.readFileSync(path.join(root, 'scripts/architecture-cycles.json'), 'utf8'),
  );
  const allowed = new Set(baseline);
  for (const edge of cycles)
    if (!allowed.has(edge)) failures.push(`New cyclic dependency: ${edge}`);
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  } else
    console.log(
      `Architecture: ${files.length} modules; ${components.length} retained cyclic group(s), ${cycles.length} known cyclic edges; checked-JS directives precede code.`,
    );
}
