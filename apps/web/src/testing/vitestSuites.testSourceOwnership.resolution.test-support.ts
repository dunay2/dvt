/** Resolve module requests and distinguish verified Vite text assets from opaque imports. */
import { statSync } from 'node:fs';
import { createRequire, isBuiltin } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { isWebDbtRecipe } from '../../vitest/paths';
import {
  moduleQueryKind,
  type TestSourceFacts,
} from './vitestSuites.testSourceOwnership.moduleReferences.test-support';

const webRoot = process.cwd();
const normalized = (value: string) => value.replaceAll('\\', '/');
const code = /\.(?:[cm]?[jt]sx?)$/;

const config = ts.readConfigFile(resolve(webRoot, 'tsconfig.json'), ts.sys.readFile);
if (config.error) throw new Error('Cannot acquire current Web TypeScript configuration');
const compilerOptions = ts.parseJsonConfigFileContent(config.config, ts.sys, webRoot).options;

type Request = Readonly<{ file: string; ref: string }>;
type Signals = Readonly<{ seeds: Set<string>; uncertainties: Set<string> }>;

function isTemplateAsset({ file, ref }: Request, target: string): boolean {
  if (!/^\.\.?\//u.test(ref)) return false;
  if (target !== resolve(dirname(file), ref)) return false;
  if (!normalized(target).startsWith(normalized(webRoot) + '/')) return false;
  return /\.(?:sql|ya?ml)$/iu.test(ref) || isWebDbtRecipe(normalized(relative(webRoot, target)));
}

function isResolvedDataFile(request: Request, rawTemplate = false): boolean {
  try {
    const target = createRequire(request.file).resolve(request.ref);
    if (rawTemplate && !isTemplateAsset(request, target)) return false;
    return !code.test(target) && statSync(target).isFile();
  } catch {
    return false;
  }
}

type Sources = ReadonlyMap<string, TestSourceFacts>;
function moduleResolver(sources: Sources) {
  const cache = ts.createModuleResolutionCache(webRoot, normalized, compilerOptions);
  const host: ts.ModuleResolutionHost = {
    ...ts.sys,
    fileExists: (file) => sources.has(normalized(resolve(file))) || ts.sys.fileExists(file),
    readFile: (file) =>
      sources.get(normalized(resolve(file)))?.source.text ?? ts.sys.readFile(file),
  };
  return ({ ref, file }: Request) => {
    const result = ts.resolveModuleName(ref, file, compilerOptions, host, cache).resolvedModule;
    return result && normalized(resolve(result.resolvedFileName));
  };
}

function observe(
  { seeds, uncertainties }: Signals,
  { file, ref }: Request,
  query: ReturnType<typeof moduleQueryKind>
) {
  if (query === 'source' || query === 'uncertain') seeds.add(file);
  if (/^(?:node:)?(?:fs(?:\/promises)?|child_process|worker_threads|vm)$/.test(ref))
    seeds.add(file);
  if (query === 'uncertain' || /^(?:node:)?module$/.test(ref)) uncertainties.add(file);
}

function resolvedTarget(
  request: Request,
  context: Readonly<{
    sources: Sources;
    resolveModule: ReturnType<typeof moduleResolver>;
    uncertainties: Set<string>;
  }>
) {
  const { sources, resolveModule, uncertainties } = context;
  const target = resolveModule(request);
  if (!target) {
    if (!isResolvedDataFile(request)) uncertainties.add(request.file);
    return;
  }
  if (sources.has(target)) return target;
  if (target.startsWith(normalized(webRoot) + '/') && code.test(target))
    uncertainties.add(request.file);
}

export function createImportResolver(sources: Sources, signals: Signals) {
  const { uncertainties } = signals;
  const resolveModule = moduleResolver(sources);

  return (request: Request) => {
    const { file, ref } = request;
    const query = moduleQueryKind(ref);
    const reference = ref.split('?', 1)[0] ?? '';
    const path = { file, ref: reference };
    if (query === 'source' && isResolvedDataFile(path, true)) return;
    observe(signals, request, query);
    if (isBuiltin(ref)) return;
    if (!reference) {
      uncertainties.add(file);
      return;
    }
    return resolvedTarget(path, { sources, resolveModule, uncertainties });
  };
}
