import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SearchField } from './SearchField.tsx';

afterEach(cleanup);

function Host({ initial = '', onRender }: { initial?: string; onRender?: (v: string) => void }) {
  const [text, setText] = useState(initial);
  const [, setTick] = useState(0);
  onRender?.(text);
  return (
    <>
      <SearchField value={text} onChange={setText} placeholder="Search foods" />
      <button type="button" onClick={() => setTick((n) => n + 1)}>
        Rerender
      </button>
      <button type="button" onClick={() => setText('restored')}>
        Restore
      </button>
      <output>{text}</output>
    </>
  );
}

const field = () => screen.getByRole('searchbox') as HTMLInputElement;

describe('SearchField', () => {
  it('reports typing and starts with the given text', () => {
    render(<Host initial="rice" />);
    expect(field().value).toBe('rice');
    fireEvent.change(field(), { target: { value: 'rice brown' } });
    expect(screen.getByRole('status').textContent).toBe('rice brown');
  });

  it('never replaces typed text with an older value, and reports text whose input event was missed', () => {
    render(<Host />);
    // Text in the field that React never saw an event for (the WebKit race): a re-render keeps it and reports it.
    field().value = 'egg whole raw';
    fireEvent.click(screen.getByRole('button', { name: 'Rerender' }));
    expect(field().value).toBe('egg whole raw');
    expect(screen.getByRole('status').textContent).toBe('egg whole raw');
  });

  it('shows a new value from outside, and Clear empties the field', () => {
    render(<Host initial="egg" />);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(field().value).toBe('restored');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(field().value).toBe('');
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.activeElement).toBe(field());
  });
});
