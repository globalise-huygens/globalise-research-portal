import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import type { Tab } from '../fields/tabs';
import whyNotSearched from './whyNotSearched';

const why = (source: string, tab: Tab) => whyNotSearched(getQuery(source, { fields: fieldRegistry }).query ?? undefined, tab);

describe(whyNotSearched.name, () => {
  it('searches plain words on every tab, in the names of its records', () => {
    for (const tab of ['persons', 'places', 'ships', 'organisations', 'polities', 'concepts', 'conversions'] as const) {
      expect(why('batavia "prins eugenius" bat* jan~', tab), tab).toBeUndefined();
    }
  });

  it('searches no query at all: every record', () => {
    expect(whyNotSearched(undefined, 'ships')).toBeUndefined();
  });

  it('searches a field on the tabs that the registry gives it', () => {
    expect(why('person:"Hendrick Swaardecroon"', 'persons')).toBeUndefined();
    expect(why('profession:"Military occupations"', 'persons')).toBeUndefined();
    expect(why('profession:"Military occupations"', 'concepts')).toBeUndefined();
    expect(why('concept:binna', 'concepts')).toBeUndefined();
    expect(why('polity:Mataram', 'places')).toBeUndefined();
    expect(why('ship:batavia year:1700-1710', 'ships')).toBeUndefined();
  });

  it('searches a field of another type on the tabs whose records name records of that type', () => {
    for (const tab of ['persons', 'ships', 'organisations', 'polities', 'conversions'] as const) {
      expect(why('place:Batavia', tab), tab).toBeUndefined();
    }
    expect(why('person:jan organisation:VOC', 'ships')).toBeUndefined();
    expect(why('person:"Arung Palakka"', 'polities')).toBeUndefined();
    expect(why('polity:Bone', 'persons')).toBeUndefined();
    // Every tab with records has concepts: the types of its records, or the concepts themselves
    for (const tab of ['persons', 'places', 'ships', 'organisations', 'polities', 'concepts', 'conversions'] as const) {
      expect(why('concept:fluit', tab), tab).toBeUndefined();
    }
    expect(why('person:jan', 'conversions')).toContain('“person:”');
  });

  it('says which tabs a field is about when the tab is not one of them', () => {
    expect(why('doctype:letter', 'ships'))
      .toBe('“doctype:” is about documents and concepts, so this query is not searched in the ships.');
    expect(why('person:jan', 'places'))
      .toBe('“person:” is about documents, persons, ships and polities, so this query is not searched in the places.');
    expect(why('event:Payment', 'persons'))
      .toBe('“event:” is about documents, so this query is not searched in the persons.');
    expect(why('profession:koopman', 'ships'))
      .toBe('“profession:” is about documents, persons and concepts, so this query is not searched in the ships.');
  });

  it('needs every part of the query to apply, also inside OR and NOT', () => {
    expect(why('ship:batavia doctype:letter', 'ships')).toContain('“doctype:”');
    expect(why('ship:batavia OR doctype:letter', 'ships')).toContain('“doctype:”');
    expect(why('ship:batavia NOT doctype:letter', 'ships')).toContain('“doctype:”');
    expect(why('(ship:batavia OR ship:zeelandia) NOT ship:amsterdam', 'ships')).toBeUndefined();
  });

  it('does not search what is about places in the text', () => {
    expect(why('(peper nagelen)~5', 'places'))
      .toBe('“( … )~N” is about the text of documents, so this query is not searched in the places.');
    expect(why('batavia NOT IN place:*', 'places'))
      .toBe('“NOT IN” is about the text of documents, so this query is not searched in the places.');
  });

  it('does not search years where the records have no dates', () => {
    expect(why('year:1700', 'places')).toContain('“year:” is about documents, persons, ships');
    expect(why('year:1700', 'concepts')).toBeDefined();
    expect(why('year:1700', 'conversions')).toBeUndefined();
  });

  it('searches a picked suggestion as its field', () => {
    expect(why('@{person|https://id.globalise.nl/hdl:20.500.14722/person:Person_26454|Hendrick Swaardecroon}', 'persons')).toBeUndefined();
    expect(why('@{person|https://id.globalise.nl/hdl:20.500.14722/person:Person_26454|Hendrick Swaardecroon}', 'places'))
      .toContain('“person:”');
  });

  // Lodewijk, 8 December: a + for every filter, so a field for the country of a place and for
  // the scheme and the collection of a concept, which only their own tab can search
  it('searches a field that is about the records of one tab on that tab alone, and not in the documents', () => {
    expect(why('country:Indonesia', 'places')).toBeUndefined();
    expect(why('scheme:occupations collection:ritual', 'concepts')).toBeUndefined();
    expect(why('country:Indonesia', 'documents')).toBe('“country:” is about places, so this query is not searched in the documents.');
    expect(why('country:Indonesia', 'persons')).toBe('“country:” is about places, so this query is not searched in the persons.');
    expect(why('batavia scheme:occupations', 'documents')).toBe('“scheme:” is about concepts, so this query is not searched in the documents.');
  });

  it('lets the documents search everything else, also inside what is about the text', () => {
    for (const query of ['batavia', '(peper nagelen)~5', 'batavia NOT IN place:*', 'person:jan year:1700', 'ship:* doctype:letter', 'event:Payment']) {
      expect(why(query, 'documents'), query).toBeUndefined();
    }
    expect(whyNotSearched(undefined, 'documents')).toBeUndefined();
  });

  it('searches "any" of a field as the field, but no "any concept" among the concepts', () => {
    expect(why('ship:*', 'ships')).toBeUndefined();
    expect(why('profession:*', 'persons')).toBeUndefined();
    expect(why('ship:*', 'persons')).toContain('“ship:”');
    expect(why('profession:*', 'concepts')).toBe('“profession:*” is not searched in the concepts.');
  });
});
