/** Owned concern: verify protected route startup waits for runtime capability and context readiness in browser. */
import { stubCanvasDraftRead } from '../../support/canvasDraftAuthoring';
import {
  installE2eApiFetchStub,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { visitCanvasWithPendingCapabilities } from '../../support/startupReadiness';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const tabSizes = ['16x16', '32x32', '48x48'];

function relativeLuminance(red: number, green: number, blue: number): number {
  const [linearRed, linearGreen, linearBlue] = [red, green, blue].map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return linearRed! * 0.2126 + linearGreen! * 0.7152 + linearBlue! * 0.0722;
}

function measureRavenContrastArea(
  mark: HTMLElement,
  surface: HTMLElement,
  style: CSSStyleDeclaration,
  artwork: HTMLImageElement
): number {
  const canvas = mark.ownerDocument.createElement('canvas');
  const { width, height } = mark.getBoundingClientRect();
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = surface.ownerDocument.defaultView!.getComputedStyle(surface).backgroundColor;
  context.fillRect(0, 0, width, height);
  const background = context.getImageData(0, 0, 1, 1).data;
  const base = relativeLuminance(background[0]!, background[1]!, background[2]!);
  const size = width * (Number.parseFloat(style.backgroundSize) / 100);
  const top = (height - size) * (Number.parseFloat(style.backgroundPositionY) / 100);
  context.globalCompositeOperation = 'screen';
  context.globalAlpha = Number(style.opacity);
  context.drawImage(artwork, (width - size) / 2, top, size, size);
  const pixels = context.getImageData(0, 0, width, height).data;
  let contrasting = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const luminance = relativeLuminance(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    if ((luminance + 0.05) / (base + 0.05) >= 4.5) contrasting += 1;
  }
  return contrasting / (pixels.length / 4);
}

async function assertOriginalRavenMark(mark: HTMLElement, surface: HTMLElement): Promise<void> {
  const { ownerDocument } = mark;
  const window = ownerDocument.defaultView!;
  const markStyle = window.getComputedStyle(mark);
  expect(markStyle.backgroundImage).to.include('/favicon/raven-mark.png');
  expect(markStyle.mixBlendMode).to.equal('screen');
  expect(markStyle.maskImage).to.equal('none');
  expect(markStyle.transform, 'Raven faces left').to.equal('matrix(-1, 0, 0, 1, 0, 0)');
  const artwork = new window.Image();
  artwork.src = '/favicon/raven-mark.png';
  await artwork.decode();
  expect(
    measureRavenContrastArea(mark, surface, markStyle, artwork),
    'area with 4.5:1 contrast'
  ).to.be.greaterThan(0.25);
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
    assertRavenPng('raven-mark.png', 256);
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
    cy.get('#app-loading-logo').then(($mark) => {
      const mark = $mark[0]!;
      expect(mark.getBoundingClientRect().width).to.be.at.least(72);
      expect(Number($mark.css('opacity'))).to.be.within(0.5, 0.8);
      return assertOriginalRavenMark(mark, mark.closest<HTMLElement>('#app-loading-status')!);
    });
    cy.get('#app-loading-screen').should('not.have.attr', 'data-state', 'complete');
    cy.get('#app-loading-build-date')
      .should('be.visible')
      .invoke('text')
      .should('match', /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} UTC$/u);
    cy.get('#app-loading-meta').next('#app-loading-progress').should('be.visible');
    cy.get('#app-loading-progress progress').should('have.length', 1).and('have.prop', 'value', 40);
    cy.get('[data-app-loading-progress-percent]').should('have.text', '40%');
    cy.get('[data-bootstrap-step="capabilities"]').should('be.visible');
    cy.get('[data-bootstrap-step="route"]').should('have.attr', 'data-status', 'pending');
    cy.get('#app-loading-status').screenshot('raven-original-startup');

    waitForE2eApiCall('/capabilities', 'GET');
    cy.then(() => {
      releaseCapabilities();
    });

    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    cy.contains('Sales canvas').should('be.visible');
    cy.get('[data-slot="shell-brand-identity"] .raven-brand-mark').then(($mark) => {
      const mark = $mark[0]!;
      const bar = mark.closest<HTMLElement>('[data-slot="shell-top-bar"]')!;
      return assertOriginalRavenMark(mark, bar);
    });
    cy.get('[data-slot="shell-top-bar"]').screenshot('raven-original-header');
    cy.get('#app-loading-screen').should('not.exist');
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

  it('recovers from a fatal module error before the application mounts', () => {
    stubE2eJsonApi('GET', '/capabilities', {
      apiVersion: '1.0.0',
      minFrontendVersion: '0.0.1',
      plugins: { dvt: { available: true } },
    });
    stubE2eJsonApi('GET', '/workspace/context', {
      defaultWorkspace: E2E_PROJECT_WORKSPACE,
      availableWorkspaces: [E2E_PROJECT_WORKSPACE],
    });
    stubCanvasDraftRead();
    cy.intercept(
      { method: 'GET', url: /\/assets\/mountRaven-[^/]+\.js$/u, times: 1 },
      {
        statusCode: 200,
        body: 'throw new Error("Invalid Substrait capability catalog");',
        headers: { 'content-type': 'application/javascript', 'cache-control': 'no-store' },
      }
    );
    visitWithE2eWorkspaceSession('/canvas', {
      onBeforeLoad(window) {
        window.localStorage.setItem(
          'dvt-web-application-language',
          '{"state":{"language":"es"},"version":0}'
        );
      },
    });
    cy.get('#app-loading-screen').should('have.attr', 'data-state', 'error');
    cy.get('#app-loading-title').should('contain.text', 'Raven no pudo terminar el arranque');
    cy.contains('summary', 'Ver detalle técnico').click();
    cy.get('#app-loading-detail')
      .should('be.visible')
      .and('contain.text', 'Invalid Substrait capability catalog');
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.contains('button', 'Reintentar').click();
    cy.get('#app-loading-screen', { timeout: 20_000 }).should('not.exist');
  });
});
