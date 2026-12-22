/** Reserve anchored rectangles and place only unanchored cards without disturbing manual layout. */
type Rectangle = { width: number; height: number; x: number; y: number };

const GAP = 24;
type Point = Pick<Rectangle, 'x' | 'y'>;
type Size = Pick<Rectangle, 'width' | 'height'>;

export function placeNewRelationalCard(
  point: Point,
  size: Size,
  occupied: readonly Rectangle[]
): Point {
  const available = (candidate: Point) => {
    const bounds = { ...candidate, ...size };
    return !occupied.some((card) => intersects(card, bounds));
  };
  const requested = { ...point, ...size };
  if (!occupied.some((card) => intersects(card, requested, 0))) return point;
  const distance = (other: Point) => Math.abs(point.x - other.x) + Math.abs(point.y - other.y);
  // One of the four outermost edges is always free. Prefer the shortest move.
  return occupied
    .flatMap((card) => [
      { x: point.x, y: card.y + card.height + GAP },
      { x: point.x, y: card.y - size.height - GAP },
      { x: card.x + card.width + GAP, y: point.y },
      { x: card.x - size.width - GAP, y: point.y },
    ])
    .sort((a, b) => distance(a) - distance(b))
    .find(available)!;
}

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
  const size = { width: cardWidth, height: cardHeight };
  return (
    candidates.find((point) => !occupied.some((card) => intersects(card, { ...point, ...size }))) ??
    placeNewRelationalCard(candidates[0]!, size, occupied)
  );
}

function intersects(first: Rectangle, second: Rectangle, gap = GAP): boolean {
  return (
    first.x < second.x + second.width + gap &&
    second.x < first.x + first.width + gap &&
    first.y < second.y + second.height + gap &&
    second.y < first.y + first.height + gap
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
      card.y = Math.max(...collisions.map((other) => other.y + other.height + GAP));
      collisions = occupied.filter((other) => intersects(card, other));
    }
    occupied.push(card);
  }
}
