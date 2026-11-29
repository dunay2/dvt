import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SemanticWorkbenchJoinOperandEditor } from '../views/canvas/SemanticWorkbenchJoinOperandEditor';
import { joinConditionCopy } from '../views/canvas/join-condition/copy';
import { buildSemanticWorkbenchJoinOperand } from '../views/canvas/join-condition/operandDraft';

describe('SemanticWorkbenchJoinOperandEditor', () => {
  it.each([
    ['en', 'Value', 'Right operand type'],
    ['es', 'Valor', 'Tipo del operando derecho'],
  ] as const)(
    'keeps a literal selectable in %s when the other operand is a literal',
    (language, label, kindLabel) => {
      const props = {
        side: 'right' as const,
        copy: joinConditionCopy[language],
        operand: {
          kind: 'field' as const,
          fieldId: 'field-order-id',
          rawValue: '',
        },
        dataType: 'i64' as const,
        fields: [
          { fieldId: 'field-order-id', label: 'raw.orders.order_id', dataType: 'i64' as const },
        ],
        onChange: () => undefined,
      };

      const html = renderToStaticMarkup(createElement(SemanticWorkbenchJoinOperandEditor, props));
      expect(html).toContain(`<option value="literal">${label}</option>`);
      expect(html).toContain(`aria-label="${kindLabel}"`);
      expect(html).not.toContain('Funciones');
      expect(html).not.toContain('semantic-operand-function-tree');
    }
  );

  it('builds a typed literal without transforming its value', () => {
    expect(
      buildSemanticWorkbenchJoinOperand({
        dataType: 'string',
        draft: {
          kind: 'literal',
          fieldId: 'unused-while-literal',
          rawValue: ' es ',
        },
      })
    ).toEqual({
      kind: 'literal',
      literal: { dataType: 'string', value: ' es ' },
    });
  });

  it('fails closed for an invalid typed literal', () => {
    expect(
      buildSemanticWorkbenchJoinOperand({
        dataType: 'bool',
        draft: {
          kind: 'literal',
          fieldId: 'unused-while-literal',
          rawValue: 'yes',
        },
      })
    ).toBeNull();
  });
});
