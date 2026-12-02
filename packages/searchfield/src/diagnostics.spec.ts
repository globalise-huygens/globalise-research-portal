import { describe, expect, it } from 'vitest';
import { hasErrors, keepShown, toUnderlines } from './diagnostics';
import type { QueryDiagnostic } from './lucene/ast/types';

const error = (message: string, from = 0, to = 1): QueryDiagnostic => ({ from, to, severity: 'error', message });
const warning = (message: string, from = 0, to = 1): QueryDiagnostic => ({ from, to, severity: 'warning', message });

describe(keepShown.name, () => {
  it('keeps a problem that is still there, at its new place', () => {
    const shown = [error('This bracket is not closed.', 0, 1)];
    const current = [error('This bracket is not closed.', 6, 7)];

    expect(keepShown(shown, current)).toEqual(current);
  });

  it('drops a problem that is solved', () => {
    expect(keepShown([error('This bracket is not closed.')], [])).toEqual([]);
  });

  it('does not show a new problem yet', () => {
    const shown = [error('This bracket is not closed.')];
    const current = [error('This bracket is not closed.'), error('This quote is not closed.', 4, 5)];

    expect(keepShown(shown, current)).toEqual([current[0]]);
    expect(keepShown([], current)).toEqual([]);
  });
});

describe(toUnderlines.name, () => {
  it('leaves a problem inside the text as it is', () => {
    expect(toUnderlines([error('a', 2, 5)], 10)).toEqual([error('a', 2, 5)]);
  });

  it('underlines at least one character, also at the end of the text', () => {
    expect(toUnderlines([error('a', 3, 3)], 10)).toEqual([error('a', 3, 4)]);
    expect(toUnderlines([error('The query ends too early.', 10, 10)], 10)).toEqual([error('The query ends too early.', 9, 10)]);
  });

  it('stays inside the text', () => {
    expect(toUnderlines([error('a', 8, 20)], 10)).toEqual([error('a', 8, 10)]);
    expect(toUnderlines([error('a', 0, 1)], 0)).toEqual([]);
  });
});

describe(hasErrors.name, () => {
  it('is true with an error, and not with warnings only', () => {
    expect(hasErrors([warning('a'), error('b')])).toBe(true);
    expect(hasErrors([warning('a')])).toBe(false);
    expect(hasErrors([])).toBe(false);
  });
});
