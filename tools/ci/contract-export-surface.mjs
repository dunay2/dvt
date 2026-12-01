/** Resolve the package's public names against the declarations in a single committed producer. */
import { posix as path } from 'node:path';
import { ts } from './architecture-dependency-guard/typescript-source.mjs';

function snapshotProgram(reader, files, options) {
  const contents = new Map(files.map((file) => ['/' + file, reader.readSource(file)]));
  const directories = new Set(['/']);
  for (const file of contents.keys()) {
    let parent = path.dirname(file);
    while (!directories.has(parent)) {
      directories.add(parent);
      parent = path.dirname(parent);
    }
  }
  const host = {
    ...ts.createCompilerHost(options),
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (file) => file,
    useCaseSensitiveFileNames: () => true,
    directoryExists: (name) => directories.has(name),
    realpath: (file) => file,
    fileExists: (file) => contents.has(file),
    readFile: (file) => contents.get(file),
    getSourceFile: (file, target) =>
      contents.has(file) ? ts.createSourceFile(file, contents.get(file), target, true) : undefined,
  };
  const program = ts.createProgram([...contents.keys()], options, host);
  const cache = ts.createModuleResolutionCache('/', (name) => name, options);
  return {
    program,
    resolve: (name, importer) =>
      ts.resolveModuleName(name, '/' + importer, options, host, cache).resolvedModule
        ?.resolvedFileName,
  };
}

function compilerOptions(reader) {
  const config = ts.parseConfigFileTextToJson('tsconfig.json', reader.readSource('tsconfig.json'));
  if (config.error) throw new Error('Invalid committed tsconfig.json');
  const mappings = config.config.compilerOptions?.paths ?? {};
  return {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.Latest,
    allowJs: true,
    paths: Object.fromEntries(
      Object.entries(mappings).map(([name, values]) => [
        name,
        values.map((value) => path.resolve('/', value)),
      ])
    ),
    types: [],
    noLib: true,
  };
}

function declaredIn(checker, symbol, file) {
  const resolved = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  return resolved.declarations?.some((node) => node.getSourceFile().fileName === file);
}

function exportsFrom(program, contractPath) {
  const checker = program.getTypeChecker();
  const modules = new Map();
  const producerFiles = new Set([contractPath]);
  for (const source of program.getSourceFiles()) {
    if (source.parseDiagnostics.length)
      throw new Error('Invalid committed package source: ' + source.fileName);
    const module = checker.getSymbolAtLocation(source);
    if (!module) continue;
    const names = checker
      .getExportsOfModule(module)
      .filter((symbol) => declaredIn(checker, symbol, '/' + contractPath))
      .map((symbol) => symbol.getName());
    if (!names.length) continue;
    modules.set(source.fileName, new Set(names));
    if (source.statements.every(ts.isExportDeclaration))
      producerFiles.add(source.fileName.slice(1));
  }
  return { modules, producerFiles };
}

export function contractExportSurface(reader, paths, contractPath, packageName) {
  const prefix = contractPath.split('/src/')[0] + '/';
  const entryFiles = new Set([prefix + 'index.ts', prefix + 'index.d.ts', prefix + 'index.js']);
  const sourceFiles = paths.filter(
    (file) => file.startsWith(prefix + 'src/') || entryFiles.has(file)
  );
  reader.readSources(sourceFiles);
  const { program, resolve } = snapshotProgram(reader, sourceFiles, compilerOptions(reader));
  const { modules, producerFiles } = exportsFrom(program, contractPath);
  const publicFile = resolve(packageName, 'index.ts');
  return {
    exportedSymbols: [...(modules.get(publicFile) ?? [])].sort(),
    namesFrom(specifier, importer) {
      if (specifier === packageName) return modules.get(publicFile);
      return modules.get(resolve(specifier, importer));
    },
    isProducerSource: (file) => producerFiles.has(file),
  };
}
