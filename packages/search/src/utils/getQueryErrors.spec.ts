import { describe, expect, it } from 'vitest';
import getQueryErrors from './getQueryErrors';

const messages = (source: string) => getQueryErrors(source).map(({ message }) => message);

describe(getQueryErrors.name, () => {
  it('has none for a query that can be searched', () => {
    expect(getQueryErrors('(place:Batavia event:Payment)~5 peper')).toEqual([]);
    expect(getQueryErrors('')).toEqual([]);
  });

  it('has what the parser can’t read', () => {
    expect(messages('(paard zadel')).toEqual(['This bracket is not closed.']);
  });

  it('has what the documents index can’t search', () => {
    expect(messages('translation:(pepper)')).toEqual(['Translations are not searchable yet.']);
    expect(messages('event:feest')).toEqual(['“feest” is not an event type or an event category.']);
  });

  it('leaves the warnings out: they are searched', () => {
    expect(getQueryErrors('Comp:s paard, zadel')).toEqual([]);
  });
});
