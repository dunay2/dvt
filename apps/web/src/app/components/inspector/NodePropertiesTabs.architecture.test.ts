import { describe, expect, it } from 'vitest';

import NodePropertiesTabsSource from './NodePropertiesTabs.tsx?raw';
import NodePropertyTabsNavigationSource from './NodePropertyTabsNavigation.tsx?raw';

describe('NodePropertiesTabs architecture', () => {
  it('leaves standard section copy in the existing read model', () => {
    // A renderer-owned Source label catalog caused Source/Model naming divergence.
    expect(NodePropertiesTabsSource).toContain('<NodePropertyTabsNavigation');
    expect(NodePropertiesTabsSource).toContain('model={model}');
    expect(NodePropertiesTabsSource).toContain('model.sections.map');
    expect(NodePropertyTabsNavigationSource).toContain('sections: model.sections');
    for (const source of [NodePropertiesTabsSource, NodePropertyTabsNavigationSource]) {
      expect(source).not.toContain('SOURCE_OVERVIEW_LABEL');
      expect(source).not.toContain('resolvePresentedSection');
      expect(source).not.toContain('source.overviewLabel');
    }
  });

  it('delegates section body markup to the node property section presentation view', () => {
    expect(NodePropertiesTabsSource).toContain('NodePropertySectionView');
    expect(NodePropertiesTabsSource).not.toContain('function renderSectionBody');
    expect(NodePropertiesTabsSource).not.toContain('<table');
    expect(NodePropertiesTabsSource).not.toContain('<dl');
    expect(NodePropertiesTabsSource).not.toContain('<pre');
  });
});
