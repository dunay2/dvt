/** Project graph geometry into the shared draggable-card coordinate contract. */
import {
  CANVAS_RELATIONAL_OUTPUT_POSITION_ID,
  type CardPosition,
  type CanvasRelationalTreeLayout,
} from './canvasRelationalTreeGeometry';

export type RelationalMovableCard = Readonly<
  CardPosition & {
    id: string;
    offset?: CardPosition;
  }
>;

const noOffset = { x: 0, y: 0 };

export function projectAuthoredCardPositions(
  cards: readonly RelationalMovableCard[],
  movedId: string,
  movedPosition: CardPosition
): ReadonlyMap<string, CardPosition> {
  return new Map(
    cards.map((card) => {
      const displayed = card.id === movedId ? movedPosition : card;
      const offset = card.offset ?? noOffset;
      return [card.id, { x: displayed.x - offset.x, y: displayed.y - offset.y }];
    })
  );
}

export function projectCanvasRelationalMovableCards(layout: CanvasRelationalTreeLayout) {
  return [
    ...layout.nodes.map((placed) => ({
      id: placed.node.relationId ?? placed.node.locator,
      x: placed.x,
      y: placed.y,
      width: placed.width,
      height: placed.height,
      offset: layout.expansionFrame?.offsets.get(placed.node.relationId ?? placed.node.locator),
    })),
    ...(layout.output == null
      ? []
      : [
          {
            id: CANVAS_RELATIONAL_OUTPUT_POSITION_ID,
            x: layout.output.x,
            y: layout.output.y,
            width: layout.output.width,
            height: layout.output.height,
            offset: layout.expansionFrame?.offsets.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID),
          },
        ]),
  ];
}
