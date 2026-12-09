/** Owned concern: verify protected route startup waits for runtime capability and context readiness in browser. */
import { stubCanvasDraftRead } from '../../support/canvasDraftAuthoring';
import { stubE2eApi, stubE2eJsonApi, waitForE2eApiCall } from '../../support/e2eApiStub';
import { visitCanvasWithPendingCapabilities } from '../../support/startupReadiness';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const tabSizes = ['16x16', '32x32', '48x48'];

function relativeLuminance(context: CanvasRenderingContext2D, color: string): number {
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const rgba = context.getImageData(0, 0, 1, 1).data;
  const [red, green, blue] = Array.from(rgba.slice(0, 3), (channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return red! * 0.2126 + green! * 0.7152 + blue! * 0.0722;
}

function assertRavenMarkContrast(mark: HTMLElement, surface: HTMLElement): void {
  const { ownerDocument } = mark;
  const window = ownerDocument.defaultView!;
  const markStyle = window.getComputedStyle(mark);
  expect(markStyle.maskImage).to.include('/favicon/raven-mark.png');
  expect(markStyle.maskImage).to.include('radial-gradient');
  expect(markStyle.maskComposite).to.include('intersect');
  expect(markStyle.transform, 'Raven faces left').to.equal('matrix(-1, 0, 0, 1, 0, 0)');
  const context = ownerDocument.createElement('canvas').getContext('2d')!;
  const foreground = relativeLuminance(context, markStyle.backgroundColor);
  const background = relativeLuminance(context, window.getComputedStyle(surface).backgroundColor);
  const contrast =
    (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  expect(contrast, 'Raven mark contrast against its rendered surface').to.be.at.least(4.5);
}

function assertRavenIco(url: string): void {
  cy.request<string>({ url, encoding: 'binary' }).then(({ body, headers }) => {
    expect(headers['content-type']).to.include('image/x-icon');
    const bytes = Cypress.Buffer.from(body, 'binary');
    expect(bytes.readUInt32LE(0)).to.equal(0x00010000);
    const sizes = Array.from({ length: bytes.readUInt16LE(4) }, (_, index) => {
      const start = 6 + index * 16;
      return `${bytes[start]}x${bytes[start + 1]}`;
    });
    expect(sizes).to.deep.equal(tabSizes);
  });
}

function assertRavenPng(name: string, size: number): void {
  cy.request<string>({ url: `/favicon/${name}`, encoding: 'binary' }).then(({ body, headers }) => {
    expect(headers['content-type']).to.include('image/png');
    const bytes = Cypress.Buffer.from(body, 'binary');
    expect(bytes.readUInt32BE(0)).to.equal(0x89504e47);
    expect(bytes.readUInt32BE(16)).to.equal(size);
    expect(bytes.readUInt32BE(20)).to.equal(size);
  });
}

describe('Startup route readiness', () => {
  beforeEach(() => {
    cy.viewport(1400, 900);
    stubShellBootstrapApis();
  });

  it('settles the startup gate for the public login route', () => {
    // Hidden frames may pause painting; a committed React tree must still acknowledge mounting.
    cy.visit('/login?returnTo=%2F', {
      onBeforeLoad(window) {
        cy.stub(window, 'requestAnimationFrame').returns(0);
      },
    });

    cy.contains('Login required').should('be.visible');
    cy.get('#app-loading-screen').should('have.attr', 'data-state', 'complete');
    cy.get('#app-loading-screen').should('not.be.visible');
  });

  it('declares a fallback Raven favicon and a variant for dark browser chrome', () => {
    cy.visit('/login?returnTo=%2F');

    cy.document().then((document) => {
      const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
      expect(icons.map(({ href, media }) => [new URL(href).pathname, media])).to.deep.equal([
        ['/favicon/favicon.ico', ''],
        ['/favicon/favicon-dark.ico', '(prefers-color-scheme: dark)'],
      ]);
      icons.forEach((icon) => {
        expect(icon.type).to.equal('image/x-icon');
        expect(Array.from(icon.sizes)).to.deep.equal(tabSizes);
      });
      expect(
        document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href
      ).to.include('/favicon/raven-maskable-192.png');
      expect(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href).to.include(
        '/favicon/site.webmanifest'
      );
    });

    assertRavenIco('/favicon/favicon.ico');
    assertRavenIco('/favicon/favicon-dark.ico');
    assertRavenPng('raven-mark.png', 64);
  });

  it('serves the declared Raven install sizes as PNG images', () => {
    cy.request('/favicon/site.webmanifest')
      .its('body.icons')
      .should('deep.equal', [
        {
          src: '/favicon/raven-icon.png',
          sizes: '1254x1254',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/favicon/raven-maskable-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'maskable',
        },
        {
          src: '/favicon/raven-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ]);
    assertRavenPng('raven-icon.png', 1254);
    assertRavenPng('raven-maskable-192.png', 192);
    assertRavenPng('raven-maskable-512.png', 512);
  });

  it('keeps the fifth startup check pending until capabilities settle', () => {
    const releaseCapabilities = visitCanvasWithPendingCapabilities();

    cy.get('#app-loading-screen').should('be.visible');
    cy.get('#app-loading-logo').should(($mark) => {
      const mark = $mark[0]!;
      assertRavenMarkContrast(mark, mark.closest<HTMLElement>('#app-loading-status')!);
    });
    cy.get('#app-loading-screen').should('not.have.attr', 'data-state', 'complete');
    cy.contains('Preparing initial route').should('be.visible');
    cy.contains(/2\/5 startup checks settled|2\/5 comprobaciones de arranque resueltas/).should(
      'be.visible'
    );
    cy.contains(/5\/5 startup checks settled|5\/5 comprobaciones de arranque resueltas/).should(
      'not.exist'
    );

    waitForE2eApiCall('/capabilities', 'GET');
    cy.then(() => {
      releaseCapabilities();
    });

    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    cy.contains('Sales canvas').should('be.visible');
    cy.get('[data-slot="shell-brand-identity"] .raven-brand-mark').should(($mark) => {
      const mark = $mark[0]!;
      const bar = mark.closest<HTMLElement>('[data-slot="shell-top-bar"]')!;
      assertRavenMarkContrast(mark, bar);
    });
    cy.get('#app-loading-screen').should('have.attr', 'data-state', 'complete');
    cy.get('#app-loading-screen').should('not.be.visible');
  });

  it('keeps startup usable while recording a privacy-safe capabilities failure', () => {
    const operabilityEvents: unknown[] = [];
    stubE2eApi('GET', '/capabilities', () => ({
      statusCode: 503,
      body: { error: 'private upstream detail' },
    }));
    stubE2eJsonApi('GET', '/workspace/context', {
      defaultWorkspace: E2E_PROJECT_WORKSPACE,
      availableWorkspaces: [E2E_PROJECT_WORKSPACE],
    });
    stubCanvasDraftRead();

    visitWithE2eWorkspaceSession('/canvas', {
      onBeforeLoad(window) {
        window.console.warn = (marker: unknown, event: unknown) => {
          if (marker === '[frontend-operability]') {
            operabilityEvents.push(event);
          }
        };
      },
    });

    cy.contains('Sales canvas').should('be.visible');
    cy.get('#app-loading-screen').should('have.attr', 'data-state', 'complete');
    cy.wrap(operabilityEvents).should('deep.equal', [
      {
        type: 'frontend.bootstrap.failed',
        phase: 'capabilities',
        reasonCode: 'capabilities-query-failed',
      },
    ]);
  });
});
