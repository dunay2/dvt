/** Resolve a theme value in the tested document, using the browser's own CSS serialization. */
export function resolvedToken(window: Window, property: string, token: string): string {
  const { document } = window;
  expect(window.getComputedStyle(document.body).getPropertyValue(token).trim(), token).not.to.equal(
    ''
  );
  const probe = document.createElement('span');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;display:block';
  probe.style.setProperty(property, `var(${token})`);
  document.body.append(probe);
  try {
    return window.getComputedStyle(probe).getPropertyValue(property);
  } finally {
    probe.remove();
  }
}
