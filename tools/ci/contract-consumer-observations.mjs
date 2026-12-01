/** Observe direct contract imports in an immutable revision, including type-only dependencies. */
import { FeatureMechanizationGitDiffReader } from '../../scripts/lib/feature-mechanization-git-diff.cjs';
import { contractExportSurface } from './contract-export-surface.mjs';
import { observeModuleReferences } from './contract-import-evidence.mjs';

const sourceExtension = /\.[cm]?[jt]sx?$/u;

export function observeContractConsumers({ repoRootPath, revision, packageName, contractPath }) {
  if (!revision) throw new Error('A committed revision is required');
  const reader = new FeatureMechanizationGitDiffReader({
    repoRootPath,
    baseRef: revision,
    headRef: revision,
    includeWorktree: false,
  });
  const files = reader.readCurrentFiles().filter((file) => sourceExtension.test(file));
  const report = {
    revision: reader.resolveComparison().headSha,
    exportedSymbols: [],
    consumers: [],
    uncertainties: [],
  };
  if (!files.includes(contractPath)) {
    report.uncertainties.push({ path: contractPath, reason: 'missing-contract' });
    return report;
  }
  const surface = contractExportSurface(reader, files, contractPath, packageName);
  report.exportedSymbols = surface.exportedSymbols;
  if (!report.exportedSymbols.length) {
    report.uncertainties.push({ path: contractPath, reason: 'unresolved-public-contract' });
    return report;
  }
  const candidates = files.filter((file) => !surface.isProducerSource(file));
  reader.readSources(candidates);
  for (const path of candidates) {
    const contents = reader.readSource(path);
    const { symbols, reasons } = observeModuleReferences(path, contents, surface);
    if (symbols.length) report.consumers.push({ path, symbols });
    for (const reason of reasons) report.uncertainties.push({ path, reason });
  }
  return report;
}
