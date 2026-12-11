// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSourceImportWizardHarness } from './SourceImportWizard.testHarness';
import { useApplicationLanguageStore } from '../stores/applicationLanguageStore';

describe('Connection form discard', () => {
  const harness = createSourceImportWizardHarness();
  afterEach(async () => harness.cleanup());

  it('keeps entered connection details until the user confirms discard', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
    const onClose = vi.fn();
    await harness.renderWizard({ entry: { intent: 'manage-connections' }, onClose });
    await harness.clickButtonContaining('New connection');
    await harness.fillInputByLabel('Connection name', 'Analytics proof');
    expect(harness.findButtonContaining('Done')).toBeUndefined();
    await harness.clickButtonContaining('Cancel');
    await harness.clickButtonContaining('Keep editing');
    const name = '[data-slot="source-import-create-connection-name"]';
    expect(harness.container.querySelector<HTMLInputElement>(name)?.value).toBe('Analytics proof');
    await harness.clickButtonContaining('Cancel');
    await harness.clickButtonContaining('Discard');
    expect(onClose).not.toHaveBeenCalled();
    await harness.clickButtonContaining('New connection');
    expect(harness.container.querySelector<HTMLInputElement>(name)?.value).toBe('');
  });
});
