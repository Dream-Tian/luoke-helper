const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

module.exports = function createLoader(globals = {}, overrides = {}) {
  const loaded = new Map();
  function load(name) {
    const file = path.resolve(__dirname, '../../src', name);
    const resolved = [file, `${file}.ts`, `${file}.tsx`].find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
    if (!resolved) throw new Error(`load-source: cannot resolve "${name}" from ${path.dirname(file)}`);
    if (resolved.endsWith('.json')) return JSON.parse(fs.readFileSync(resolved, 'utf8'));
    if (loaded.has(resolved)) return loaded.get(resolved).exports;
    const sourceModule = { exports: {} };
    loaded.set(resolved, sourceModule);
    const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(source, {
      URL, URLSearchParams, AbortController, Date, setTimeout, clearTimeout, ...globals,
      module: sourceModule, exports: sourceModule.exports,
      require: (dependency) => dependency in overrides ? overrides[dependency]
        : dependency.startsWith('.') ? load(path.relative(path.resolve(__dirname, '../../src'), path.resolve(path.dirname(resolved), dependency))) : require(dependency),
    }, { filename: resolved });
    return sourceModule.exports;
  }
  return load;
};
