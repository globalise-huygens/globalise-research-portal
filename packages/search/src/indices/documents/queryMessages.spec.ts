import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../../fields/fieldRegistry';
import { getQueryMessages } from './queryMessages';

const messages = (source: string) => getQueryMessages(getQuery(source, { fields: fieldRegistry }).query ?? undefined);

describe(getQueryMessages.name, () => {
  it('has nothing to say about a query that is searched as it reads', () => {
    expect(messages('(place:Batavia event:Payment)~5 year:1680-1690 profession:koopman ship:*')).toEqual({ errors: [], notices: [] });
    expect(messages('')).toEqual({ errors: [], notices: [] });
  });

  it('says that translations are not searchable yet', () => {
    expect(messages('translation:((pepper cloves)~5) place:Batavia').errors).toEqual(['Translations are not searchable yet.']);
    expect(messages('translation:* place:Batavia').errors).toEqual(['Translations are not searchable yet.']);
  });

  it('says how a polity is searched, with its name', () => {
    const notice = 'Polities aren’t tagged in the text; showing place mentions matching the names of Siam.';
    expect(messages('polity:Siam peper')).toEqual({ errors: [], notices: [notice] });
    expect(messages('@{Polity|polity:Polity_10|Siam}').notices).toEqual([notice]);
    expect(messages('(polity:Siam olifant)~5 NOT polity:Siam').notices).toEqual([notice]);
  });

  it('says which event is no event type or category', () => {
    expect(messages('event:(Payment OR feest)').errors).toEqual(['“feest” is not an event type or an event category.']);
    expect(messages('event:betaling').errors).toHaveLength(1);
    expect(messages('event:"Handel en financiën" event:Correspondence').errors).toEqual([]);
  });

  it('says which "any" can’t be searched', () => {
    expect(messages('polity:*').errors).toEqual(['“polity:*” can’t be searched. Give “polity:” a value, as in polity:Mataram.']);
    expect(messages('batavia NOT IN concept').errors).toEqual(['“concept:*” can’t be searched. Give “concept:” a value, as in concept:koopman.']);
  });

  it('says which type is no annotation type', () => {
    expect(messages('type:constructor').errors).toEqual(['“constructor” is not an annotation type.']);
    expect(messages('type:place').errors).toEqual([]);
  });
});
