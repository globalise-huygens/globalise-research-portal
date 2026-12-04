import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../../fields/fieldRegistry';
import { getQueryMessages } from './queryMessages';

const allMessages = (source: string) => getQueryMessages(getQuery(source, { fields: fieldRegistry }).query ?? undefined);

// The messages without their places in the query
const messages = (source: string) => {
  const { errors, notices } = allMessages(source);
  return { errors: errors.map(({ message }) => message), notices };
};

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
    expect(messages('event:kermis').errors).toHaveLength(1);
    expect(messages('event:"Bezit, handel, financiën" event:Correspondence event:betaling').errors).toEqual([]);
  });

  it('says which "any" can’t be searched', () => {
    expect(messages('polity:*').errors).toEqual(['“polity:*” can’t be searched. Give “polity:” a value, as in polity:Mataram.']);
    expect(messages('batavia NOT IN concept').errors).toEqual(['“concept:*” can’t be searched. Give “concept:” a value, as in concept:koopman.']);
  });

  it('names the polity as it was written, with its wildcard', () => {
    expect(messages('polity:Mat*').notices).toEqual(['Polities aren’t tagged in the text; showing place mentions matching the names of Mat*.']);
  });

  it('says which value a field can’t take', () => {
    expect(messages('settlement:Ternate~1').errors).toEqual(['“settlement:” takes a word, a phrase or a word with a wildcard, not “Ternate~1”.']);
    expect(messages('profession:/koop.*/').errors).toHaveLength(1);
    expect(messages('settlement:(Ternate OR java*) title:missive~1 person:adriaan~1').errors).toEqual([]);
  });

  it('says that NOT has no meaning inside a pill that is one place in the text', () => {
    expect(messages('polity:(siam NOT mataram)').errors).toEqual(['NOT can’t be used inside “polity:( … )”. Put it outside the brackets, as in polity:a NOT polity:b.']);
    expect(messages('person:(jan NOT coen)').errors).toHaveLength(1);
    expect(messages('settlement:(java* NOT Ternate)').errors).toEqual([]);
  });

  it('says where in the query an error is, once per message', () => {
    const source = 'peper event:feest OR event:feest';
    const [error, ...others] = allMessages(source).errors;

    expect(source.slice(error.from, error.to)).toBe('feest');
    expect(error).toMatchObject({ from: 12, severity: 'error' });
    expect(others).toEqual([]);
  });

  it('says which type is no annotation type', () => {
    expect(messages('type:constructor').errors).toEqual(['“constructor” is not an annotation type.']);
    expect(messages('type:place').errors).toEqual([]);
  });
});
