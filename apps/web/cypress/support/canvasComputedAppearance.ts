/** Verify the rendered Canvas theme, scale-independent geometry and CSS cascade. */
import { revealCanvasSourceCard } from './canvasNodeInteraction';
import { getE2eApiCalls } from './e2eApiStub';

function readRegisteredCssLayers(document: Document): string[] {
  const layers = new Set<string>();
  for (const stylesheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(stylesheet.cssRules)) {
      const names = rule.cssText.match(/^@layer\s+([^;{]+)/u)?.[1];
      for (const name of names?.split(',') ?? []) layers.add(name.trim());
    }
  }
  return Array.from(layers);
}

export function resolveComputedPaletteColor(value: string): string {
  if (!/^#[\da-f]{6}$/iu.test(value)) return value;
  const channels = [1, 3, 5].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
  return `rgb(${channels.join(', ')})`;
}

export function assertComputedColorRole({
  selector,
  property,
  token,
}: {
  selector: string;
  property: string;
  token: string;
}): void {
  cy.get(selector).should(($element) => {
    const element = $element[0]!;
    const style = element.ownerDocument.defaultView!.getComputedStyle(element);
    expect(style.getPropertyValue(property), `${selector} ${property}`).to.equal(
      resolveComputedPaletteColor(style.getPropertyValue(token).trim())
    );
  });
}

export function assertCanvasComputedAppearance(): void {
  revealCanvasSourceCard('src_orders');
  const sourceCard = '.react-flow__node[data-id="src_orders"] [data-slot="graph-node-card"]';
  cy.get(sourceCard)
    .should('be.visible')
    .and('have.css', 'font-size', '14px')
    .and('have.css', 'line-height', '20px')
    .and('have.css', 'border-top-width', '1px')
    .and('have.css', 'border-top-style', 'solid');
  cy.get(sourceCard).should(assertCanvasSourceCardGeometry);
  assertComputedColorRole({
    selector: sourceCard,
    property: 'background-color',
    token: '--surface-elevated',
  });
  cy.get(sourceCard)
    .children()
    .first()
    .should('have.css', 'padding-left', '16px')
    .and('have.css', 'padding-right', '16px')
    .and('have.css', 'padding-top', '12px')
    .and('have.css', 'padding-bottom', '12px');
  cy.get(sourceCard)
    .find('[data-slot="graph-node-card-title"], [data-slot="graph-node-source-identity-trigger"]')
    .should('have.length', 1)
    .and('have.css', 'font-size', '14px')
    .and('have.css', 'line-height', '20px')
    .and('have.css', 'font-weight', '600');
  cy.get(sourceCard)
    .find('[data-slot="graph-node-tag"]')
    .first()
    .should('have.css', 'font-size', '12px')
    .and('have.css', 'line-height', '16px')
    .and('have.css', 'padding-left', '8px')
    .and('have.css', 'padding-top', '2px')
    .and('have.css', 'border-top-width', '1px');
  cy.get(sourceCard).find('button[data-slot="graph-node-tag"]').first().focus();
  cy.press(Cypress.Keyboard.Keys.TAB);
  cy.get(sourceCard).find('button[data-slot="graph-node-tag"]').first().focus();
  cy.get(sourceCard)
    .should('have.css', 'outline-style', 'solid')
    .and('have.css', 'outline-width', '2px')
    .and('have.css', 'outline-offset', '2px');
  assertComputedColorRole({
    selector: sourceCard,
    property: 'outline-color',
    token: '--focus-ring',
  });
  cy.get('[data-testid="canvas-viewport"]').should(assertCanvasControlsPalette);
  cy.document().should((document) => {
    expect(readRegisteredCssLayers(document), 'actual browser cascade-layer order').to.deep.equal([
      'properties',
      'theme',
      'base',
      'components',
      'utilities',
    ]);
  });
  cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
}

function assertCanvasControlsPalette($viewport: JQuery<HTMLElement>): void {
  const viewport = $viewport.get(0);
  const window = viewport.ownerDocument.defaultView!;
  const palette = window.getComputedStyle(viewport);
  for (const [selector, property, token] of [
    ['.react-flow__controls', 'background-color', '--canvas-controls-surface'],
    ['.react-flow__controls-button', 'background-color', '--canvas-controls-button-surface'],
    ['.react-flow__controls-button', 'color', '--canvas-controls-foreground'],
    ['.react-flow__minimap', 'background-color', '--canvas-minimap-surface'],
    ['.react-flow__minimap', 'border-top-color', '--canvas-minimap-border'],
  ] as const) {
    const surface = viewport.querySelector(selector);
    expect(surface, selector).not.to.be.null;
    const expectedColor = palette.getPropertyValue(token).trim();
    expect(expectedColor, token).not.to.equal('');
    expect(
      window.getComputedStyle(surface!).getPropertyValue(property),
      `${selector} ${property}`
    ).to.equal(resolveComputedPaletteColor(expectedColor));
  }
}

function assertCanvasSourceCardGeometry($card: JQuery<HTMLElement>): void {
  const card = $card[0]!;
  const window = card.ownerDocument.defaultView!;
  const style = window.getComputedStyle(card);
  // jQuery's dimension getter includes React Flow's fit-view scale; the design width does not.
  expect(style.width).to.equal('384px');
  const viewport = card.closest('.react-flow__viewport')!;
  const scale = new window.DOMMatrixReadOnly(window.getComputedStyle(viewport).transform).a;
  expect(
    card.getBoundingClientRect().width / scale,
    'rendered card width in graph units'
  ).to.be.closeTo(384, 1);
  expect(style.fontFamily).to.contain('IBM Plex Sans');
  expect(style.boxShadow, 'raised cards retain low elevation').not.to.equal('none');
}
