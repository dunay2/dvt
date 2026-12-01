// @vitest-environment jsdom
import React, { act } from 'react';
import { fireEvent, getByRole, queryByRole, waitFor } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasModelSqlQueryError } from '../../../ports/canvasModelSql';
import { container, dataHost, mount } from './CanvasModelSqlPanel.test-support';

vi.mock('../../../components/monaco/MonacoCodeEditor', () => ({
  MonacoCodeEditor: ({
    value,
    onChange,
    ariaLabel,
  }: {
    value: string;
    onChange: (value: string) => void;
    ariaLabel: string;
  }) => (
    <textarea
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  ),
}));

afterEach(() => vi.unstubAllGlobals());

describe('visible Model SQL execution diagnostics', () => {
  it('retains the failed SQL, highlights its location and offers one copyable diagnostic', async () => {
    const h = await mount();
    const sql = 'SELECT\n  amount FROM pedidos';
    await h.type(sql);
    h.query.preview.mockRejectedValueOnce(
      new CanvasModelSqlQueryError('unavailable', {
        code: 'invalid_model',
        status: 422,
        requestId: 'req-4032',
        diagnostics: [
          {
            code: 'unknown_type',
            source: 'binding',
            message: 'No admitted type for pedidos.amount.',
            startOffset: 9,
            endOffset: 15,
          },
        ],
      })
    );
    await h.click('Execute');
    await waitFor(() =>
      expect(getByRole(container, 'alert').textContent).toContain('pedidos.amount')
    );
    const alert = getByRole(container, 'alert');
    expect(alert.textContent).toContain('Line 2, column 3');
    expect(alert.textContent).toContain('unknown_type');
    expect(alert.textContent).toContain('req-4032');
    expect(getByRole(alert, 'button', { name: 'Copy details' })).toBeTruthy();
    expect(getByRole(container, 'textbox')).toHaveProperty('value', sql);
    expect(queryByRole(dataHost, 'alert')).toBeNull();
    expect(h.onApplyNodeDraft).not.toHaveBeenCalled();
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await act(async () => {
      fireEvent.click(alert.querySelector('summary')!);
      fireEvent.click(getByRole(alert, 'button', { name: 'Copy details' }));
    });
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]?.[0]).toContain('req-4032');
    expect(writeText.mock.calls[0]?.[0]).toContain('unknown_type');
    expect(writeText.mock.calls[0]?.[0]).toContain('Line 2, column 3');
  });
  it('shows PostgreSQL correlation details and marks retained rows as previous after failure', async () => {
    const h = await mount();
    await h.type('SELECT orders_id FROM orders');
    await h.click('Execute');
    await waitFor(() => expect(dataHost.textContent).toContain('SQL_ROW_3944'));
    h.query.preview.mockRejectedValueOnce(
      new CanvasModelSqlQueryError('unavailable', {
        code: 'query_failed',
        status: 422,
        requestId: 'req-db',
        sqlState: '42703',
        diagnostics: [],
      })
    );
    await h.click('Execute');
    await waitFor(() => expect(getByRole(container, 'alert').textContent).toContain('PostgreSQL'));
    expect(getByRole(container, 'alert').textContent).toContain('SQLSTATE 42703');
    expect(getByRole(container, 'alert').textContent).toContain('req-db');
    expect(dataHost.textContent).toContain('SQL_ROW_3944');
    expect(dataHost.textContent).toContain('Previous results');
    expect(queryByRole(dataHost, 'alert')).toBeNull();
  });
});
