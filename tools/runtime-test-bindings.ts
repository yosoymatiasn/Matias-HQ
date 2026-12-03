import type { Plugin } from 'vite';

/** Existing behavioral tests need mutable runtime access. Never enable in production. */
export function runtimeTestBindings(): Plugin {
  return {
    name: 'hq-runtime-test-bindings',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/runtime\/[^/]+\.js$/.test(id)) return;
      const ast = this.parse(code);
      const bindings: { name: string; writable: boolean }[] = [];
      for (const statement of ast.body) {
        if (statement.type !== 'ExportNamedDeclaration' || !statement.declaration) continue;
        const declaration = statement.declaration;
        if (declaration.type === 'FunctionDeclaration' && declaration.id) {
          if (!/^initialize.*Module$/.test(declaration.id.name))
            bindings.push({ name: declaration.id.name, writable: true });
        } else if (declaration.type === 'VariableDeclaration') {
          for (const item of declaration.declarations)
            if (item.id.type === 'Identifier')
              bindings.push({ name: item.id.name, writable: declaration.kind !== 'const' });
        }
      }
      const properties = bindings.map(
        ({ name, writable }) =>
          `${JSON.stringify(name)}: { configurable: true, get: () => ${name}${writable ? `, set: next => ${name} = next` : ''} }`,
      );
      return {
        code: `${code}\nObject.defineProperties(globalThis, {${properties.join(',\n')}});\n`,
        map: null,
      };
    },
  };
}
