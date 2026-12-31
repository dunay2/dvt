/** Compare every painted frame of a selected Canvas graph with its final layout. */
function frameSignature(window: Window, target: string): string {
  const node = window.document.querySelector<HTMLElement>(target);
  const graph = node?.closest<HTMLElement>('.react-flow__viewport');
  if (!node || !graph) return 'missing destination';
  return [
    window.getComputedStyle(node).visibility,
    graph.style.transform,
    node.querySelector('[data-slot="graph-node-card-header-rail"]')?.getBoundingClientRect().width,
    graph.querySelectorAll('.react-flow__node').length,
    graph.querySelectorAll('.react-flow__edge-path').length,
  ].join(' ');
}

export function sampleFrames(window: Window, selected: () => boolean, target: string): () => void {
  const frames = new Set<string>();
  const record = (): void => {
    if (selected()) frames.add(frameSignature(window, target));
    handle = window.requestAnimationFrame(record);
  };
  let handle = window.requestAnimationFrame(record);
  return () => {
    window.cancelAnimationFrame(handle);
    expect(
      [...frames],
      'first paint through settled layout ' + JSON.stringify([...frames])
    ).to.have.length(1);
    expect([...frames][0]).to.match(/^visible /);
  };
}
