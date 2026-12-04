import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import getExpandableTerms from './getExpandableTerms';

const terms = (source: string) => [...getExpandableTerms(getQuery(source, { fields: fieldRegistry }).query)];

describe(getExpandableTerms.name, () => {
  it('takes plain words', () => {
    expect(terms('paard OR ezel NOT zadel')).toEqual(['paard', 'ezel', 'zadel']);
  });

  it('skips a phrase in quotes, which is searched as written', () => {
    expect(terms('"wilde paarden" zadel "paard"')).toEqual(['zadel']);
  });

  it('takes the words inside ( … )~N', () => {
    expect(terms('(paard OR ezel zadel)~5')).toEqual(['paard', 'ezel', 'zadel']);
  });

  it('skips pills, picked suggestions, "any" and years', () => {
    expect(terms('person:coen title:missive @{Place|GLOB2_894|Batavia} ship:* year:1680 profession:koopman')).toEqual([]);
  });

  it('skips words with a wildcard or a ~, and phrases with a distance', () => {
    expect(terms('slav* *javaans* j?cob timmerman~1 "slaven Batavia"~5 /pa+rd/')).toEqual([]);
  });

  it('skips either side of NOT IN', () => {
    expect(terms('batavia NOT IN place peper')).toEqual(['peper']);
  });

  it('skips numbers', () => {
    expect(terms('1680 12-3 peper')).toEqual(['peper']);
  });

  it('skips the words of a translation, which is English', () => {
    expect(terms('translation:(pepper cloves)')).toEqual([]);
  });
});
