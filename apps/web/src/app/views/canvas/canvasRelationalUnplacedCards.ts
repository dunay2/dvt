/** Reserve anchored rectangles and place only unanchored cards without disturbing manual layout. */
type Rectangle = { width: number; height: number; x: number; y: number };

export function placeCanvasCardInViewport(
  frame: Rectangle,
  { width: cardWidth, height: cardHeight }: Pick<Rectangle, 'width' | 'height'>,
  occupied: readonly Rectangle[]
): Pick<Rectangle, 'x' | 'y'> {
  const width = Math.max(0, frame.width - cardWidth);
  const height = Math.max(0, frame.height - cardHeight);
  const insetX = Math.min(16, width / 2);
  const insetY = Math.min(16, height / 2);
  const xs = [width / 2, insetX, width - insetX];
  const ys = [height / 2, insetY, height - insetY];
  const candidates = ys.flatMap((dy) => xs.map((dx) => ({ x: frame.x + dx, y: frame.y + dy })));
  return (
    candidates.find((point) => {
      const candidate = { ...point, width: cardWidth, height: cardHeight };
      return !occupied.some((card) => intersects(card, candidate));
    }) ?? candidates[0]!
  );
}

function intersects(first: Rectangle, second: Rectangle): boolean {
  return (
    first.x < second.x + second.width + 24 &&
    second.x < first.x + first.width + 24 &&
    first.y < second.y + second.height + 24 &&
    second.y < first.y + first.height + 24
  );
}

export function placeUnanchoredCanvasCards<T extends Rectangle>(
  cards: readonly T[],
  fixed: ReadonlySet<T>
): void {
  const occupied: Rectangle[] = cards.filter((card) => fixed.has(card));
  for (const card of cards) {
    if (fixed.has(card)) continue;
    let collisions = occupied.filter((other) => intersects(card, other));
    while (collisions.length > 0) {
      card.y = Math.max(...collisions.map((other) => other.y + other.height + 24));
      collisions = occupied.filter((other) => intersects(card, other));
    }
    occupied.push(card);
  }
}
