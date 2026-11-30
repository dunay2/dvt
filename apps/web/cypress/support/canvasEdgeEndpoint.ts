/** Compare the rendered dependency or field line to its anchor in viewport coordinates. */
export function assertCanvasEdgeEndpoint(
  path: SVGPathElement,
  anchor: Element,
  side: 'left' | 'right',
  tolerance: number
): void {
  const rect = anchor.getBoundingClientRect();
  const distance = side === 'right' ? 0 : path.getTotalLength();
  const matrix = path.getScreenCTM();
  expect(matrix, 'edge has a screen transform').to.exist;
  const endpoint = path.getPointAtLength(distance).matrixTransform(matrix!);
  expect(endpoint.x, `edge at ${side} border`).to.be.closeTo(rect[side], tolerance);
  expect(endpoint.y, 'edge at anchor midline').to.be.closeTo(rect.top + rect.height / 2, tolerance);
}
