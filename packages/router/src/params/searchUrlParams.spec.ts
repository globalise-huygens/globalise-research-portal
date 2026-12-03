import { describe, expect, it } from 'vitest';
import { validateSearchUrlParams } from './searchUrlParams.ts';

describe(validateSearchUrlParams.name, () => {
  it('keeps query, sort and facets, dropping unknown params', () => {
    const urlParams = { q: 'Batavia', sort: 'date', ead: ['1.04.02'], canvas: 'c1' };
    const validated = validateSearchUrlParams(urlParams);
    expect(validated).toEqual({ q: 'Batavia', sort: 'date', ead: ['1.04.02'] });
  });

  it('reads a single facet value as a list', () => {
    const validated = validateSearchUrlParams({ document_type: 'missive' });
    expect(validated.document_type).toEqual(['missive']);
  });

  it('drops empty facet values', () => {
    const validated = validateSearchUrlParams({ ead: '' });
    expect(validated).toEqual({});
  });

  it('reads the page after the first', () => {
    expect(validateSearchUrlParams({ page: '3' }).page).toBe(3);
  });

  it('drops the first page and pages that are no page', () => {
    expect(validateSearchUrlParams({ page: '1' }).page).toBeUndefined();
    expect(validateSearchUrlParams({ page: 'foo' }).page).toBeUndefined();
  });

  it('reads the size of a page, dropping the size that a search has without one and sizes that are none', () => {
    expect(validateSearchUrlParams({ size: '25' }).size).toBe(25);
    expect(validateSearchUrlParams({ size: 50 }).size).toBe(50);
    expect(validateSearchUrlParams({ size: '10' }).size).toBeUndefined();
    expect(validateSearchUrlParams({ size: '1000' }).size).toBeUndefined();
    expect(validateSearchUrlParams({ size: 'foo' }).size).toBeUndefined();
  });

  it('reads a numeric query as text', () => {
    const validated = validateSearchUrlParams({ q: 1053 });
    expect(validated.q).toBe('1053');
  });

  it('reads the tab, and drops the documents tab and tabs that are no tab', () => {
    expect(validateSearchUrlParams({ tab: 'ships' }).tab).toBe('ships');
    expect(validateSearchUrlParams({ tab: 'documents' }).tab).toBeUndefined();
    expect(validateSearchUrlParams({ tab: 'foo' }).tab).toBeUndefined();
    expect(validateSearchUrlParams({ tab: ['ships', 'persons'] }).tab).toBeUndefined();
  });

  it('keeps the facets of a tab, with the tab before their key', () => {
    const urlParams = { q: 'jan', 'persons.occupation': 'schipper', 'ships.type': ['fluit', 'jacht'], document_type: 'x' };
    const validated = validateSearchUrlParams(urlParams);
    expect(validated).toEqual({
      q: 'jan',
      document_type: ['x'],
      'persons.occupation': ['schipper'],
      'ships.type': ['fluit', 'jacht'],
    });
  });

  it('drops facets of tabs that are no tab, and keys that are no facet of a tab', () => {
    const urlParams = { 'foo.occupation': 'a', 'documents.ead': 'b', 'persons.': 'c', 'persons.a.b': 'd', 'persons.1': 'e', 'persons.x': '' };
    expect(validateSearchUrlParams(urlParams)).toEqual({});
  });
});
