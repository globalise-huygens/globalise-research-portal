import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../../fields/fieldRegistry';
import readQuery from './readQuery';

const read = (source: string) => readQuery(getQuery(source, { fields: fieldRegistry }).query ?? undefined);

describe(readQuery.name, () => {
  // Every query of the table of task 2 (TASKS.md), as in fields/queryLanguage.spec.ts
  it.each([
    ['peper', 'Documents with “peper”'],
    ['"prins eugenius"', 'Documents with the exact phrase “prins eugenius”'],
    ['peper nagelen', 'Documents with “peper” and “nagelen”'],
    ['peper OR nagelen', 'Documents with “peper” or “nagelen”'],
    ['peper NOT nagelen', 'Documents with “peper”, but not “nagelen”'],
    ['(peper OR nagelen) AND Banda', 'Documents with (“peper” or “nagelen”) and “Banda”'],
    ['slav*', 'Documents with words starting with “slav”'],
    ['*javaans*', 'Documents with words containing “javaans”'],
    ['j?cob', 'Documents with words matching “j?cob”'],
    ['timmerman~1', 'Documents with words like “timmerman” (at most 1 letter different)'],
    ['"slaven Batavia"~5', 'Documents with the words “slaven Batavia” within 5 words of each other'],
    ['person:adriaan', 'Documents with “adriaan” (as a person)'],
    ['person:"Hendrick Swaardecroon"', 'Documents with “Hendrick Swaardecroon” (as a person)'],
    ['title:missive', 'Documents with “missive” in the title'],
    ['ship:*', 'Documents with any ship'],
    ['event:Payment', 'Documents with a payment'],
    ['event:"Movement & transport"', 'Documents with an event of the category “Movement & transport”'],
    ['@{person|Person_100901|Hendrick%20Swaardecroon}', 'Documents with the person “Hendrick Swaardecroon”'],
    ['year:1680', 'Documents from 1680'],
    ['year:1680-1690', 'Documents from 1680–1690'],
    ['(place:Batavia event:Payment)~5', 'Documents with “Batavia” (as a place) within 5 words of a payment'],
    [
      '(slaa* OR slav* place:*javaans*)~5',
      'Documents with (words starting with “slaa” or words starting with “slav”) within 5 words of a place containing “javaans”',
    ],
    ['batavia NOT IN place:*', 'Documents with “batavia” (not as a place)'],
    ['batavia NOT IN place', 'Documents with “batavia” (not as a place)'],
    ['occupation:koopman', 'Documents with the occupation “koopman”'],
    ['ethnicity:Chinees', 'Documents with the ethno-religious appellation “Chinees”'],
    [
      'translation:((pepper cloves)~5) place:Batavia',
      'Documents with “pepper” within 5 words of “cloves” in the English translation, and “Batavia” (as a place)',
    ],
    ['translation:*', 'Documents with an English translation'],
  ])('reads %s', (source, sentence) => {
    expect(read(source)).toBe(sentence);
  });

  it('reads the example of the task', () => {
    expect(read('(place:Batavia event:Payment)~5 year:1680-1690'))
      .toBe('Documents with “Batavia” (as a place) within 5 words of a payment, from 1680–1690');
  });

  it('reads the other worked examples of #122', () => {
    expect(read('doctype:letter settlement:Ternate slav*'))
      .toBe('Documents with the document type “letter”, the settlement “Ternate” and words starting with “slav”');
    expect(read('profession:"Military occupations"')).toBe('Documents with the occupation “Military occupations”');
    expect(read('concept:binna')).toBe('Documents with the concept “binna”');
  });

  it('has no sentence for a query that the documents don’t search: one with a field that is about records alone', () => {
    expect(read('country:Indonesia')).toBe('');
    expect(read('batavia scheme:occupations')).toBe('');
  });

  it('has no sentence for no query', () => {
    expect(readQuery(undefined)).toBe('');
    expect(read('')).toBe('');
    expect(read(' - ')).toBe('');
  });

  describe('what is not wanted', () => {
    it('says “without” when nothing else is asked for', () => {
      expect(read('NOT nagelen')).toBe('Documents without “nagelen”');
      expect(read('NOT (peper OR nagelen)')).toBe('Documents without (“peper” or “nagelen”)');
    });

    it('lists what is not wanted after what is', () => {
      expect(read('peper NOT nagelen NOT foelie Banda')).toBe('Documents with “peper” and “Banda”, but not “nagelen” or “foelie”');
      expect(read('peper NOT (nagelen foelie)')).toBe('Documents with “peper”, but not (“nagelen” and “foelie”)');
      expect(read('peper NOT (nagelen NOT foelie)')).toBe('Documents with “peper”, but not (“nagelen”, but not “foelie”)');
    });

    it('reads brackets inside brackets of the same kind as one list', () => {
      expect(read('(peper nagelen) Banda')).toBe('Documents with “peper”, “nagelen” and “Banda”');
      expect(read('(peper NOT nagelen) Banda')).toBe('Documents with “peper” and “Banda”, but not “nagelen”');
      expect(read('peper OR (nagelen OR foelie)')).toBe('Documents with “peper”, “nagelen” or “foelie”');
    });

    it('says “not” inside brackets and after “or”', () => {
      expect(read('(peper NOT nagelen) OR Banda')).toBe('Documents with (“peper”, but not “nagelen”) or “Banda”');
      expect(read('peper OR NOT nagelen')).toBe('Documents with “peper” or not “nagelen”');
    });
  });

  describe('years', () => {
    it('ends the sentence with the years, after a comma', () => {
      expect(read('year:1680 peper')).toBe('Documents with “peper”, from 1680');
      expect(read('peper NOT nagelen year:1680-1690')).toBe('Documents with “peper”, but not “nagelen”, from 1680–1690');
    });

    it('reads a year as a date where it is one of more possibilities, or not wanted', () => {
      expect(read('peper OR year:1680')).toBe('Documents with “peper” or a date in 1680');
      expect(read('peper NOT year:1680-1690')).toBe('Documents with “peper”, but not a date in 1680–1690');
    });
  });

  describe('words', () => {
    it('says that a word in quotes is searched as written', () => {
      expect(read('"peper"')).toBe('Documents with the exact word “peper”');
    });

    it('reads a wildcard by where it is in the word', () => {
      expect(read('*burg')).toBe('Documents with words ending with “burg”');
      expect(read('ba*ia')).toBe('Documents with words matching “ba*ia”');
    });

    it('reads a word with a ~ without a number, and a regular expression', () => {
      expect(read('timmerman~')).toBe('Documents with words like “timmerman”');
      expect(read('timmerman~2')).toBe('Documents with words like “timmerman” (at most 2 letters different)');
      expect(read('/pe+per/')).toBe('Documents with words matching the pattern “pe+per”');
    });

    it('leaves out what is only punctuation', () => {
      expect(read('peper - nagelen')).toBe('Documents with “peper” and “nagelen”');
    });
  });

  describe('near each other', () => {
    it('reads more than two terms as near each other', () => {
      expect(read('(peper nagelen foelie)~10')).toBe('Documents with “peper”, “nagelen” and “foelie” within 10 words of each other');
      expect(read('(peper nagelen)~1')).toBe('Documents with “peper” within 1 word of “nagelen”');
    });

    it('keeps what follows apart with a comma', () => {
      expect(read('(peper nagelen)~5 Banda')).toBe('Documents with “peper” within 5 words of “nagelen”, and “Banda”');
      expect(read('Banda (peper nagelen)~5 OR foelie'))
        .toBe('Documents with “Banda” and (“peper” within 5 words of “nagelen”, or “foelie”)');
    });

    it('reads the earlier near( … )', () => {
      expect(read('near(paard, zadel, 5)')).toBe('Documents with “paard” within 5 words of “zadel”');
    });
  });

  describe('fields', () => {
    it('reads the words inside an annotation as that kind of thing', () => {
      expect(read('role:koopman')).toBe('Documents with “koopman” (as a role in the text)');
      expect(read('origin:javaan')).toBe('Documents with “javaan” (as an origin)');
      expect(read('person:adria*')).toBe('Documents with a person starting with “adria”');
      expect(read('person:adriaen~1')).toBe('Documents with a person like “adriaen” (at most 1 letter different)');
    });

    it('reads a picked suggestion as the record or the concept', () => {
      expect(read('@{place|https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894|Batavia}')).toBe('Documents with the place “Batavia”');
      expect(read('@{profession|d1e8f0a2|koopman}')).toBe('Documents with the occupation “koopman”');
      expect(read('@{polity|polity:Polity_10|Siam}')).toBe('Documents with the polity “Siam”');
    });

    it('reads a picked suggestion of a type that is no field as its label', () => {
      expect(read('@{commodity|c1|peper}')).toBe('Documents with “peper”');
    });

    it('gives the field to each part of a value in brackets', () => {
      expect(read('event:(Payment OR Purchase) peper')).toBe('Documents with (a payment or a purchase) and “peper”');
      expect(read('event:(Payment Purchase)')).toBe('Documents with a payment and a purchase');
      expect(read('settlement:(Ternate OR Ambon)')).toBe('Documents with the settlement “Ternate” or the settlement “Ambon”');
      expect(read('profession:(koopman NOT soldaat)')).toBe('Documents with the occupation “koopman”, but not the occupation “soldaat”');
    });

    it('keeps the words in brackets together where they are searched inside one mention', () => {
      expect(read('person:(jan pietersz)')).toBe('Documents with (“jan” and “pietersz”) (as a person)');
      expect(read('place:(batavia OR jacatra)')).toBe('Documents with (“batavia” or “jacatra”) (as a place)');
    });

    it('reads any of the values where the search takes any of them, whatever is between them', () => {
      expect(read('polity:(Siam Mataram)')).toBe('Documents with the polity “Siam” or the polity “Mataram”');
      expect(read('type:(person place)')).toBe('Documents with the annotation type “person” or the annotation type “place”');
      // In the text an event is one place, so two events are either of them
      expect(read('(event:(Payment Purchase) peper)~5')).toBe('Documents with (a payment or a purchase) within 5 words of “peper”');
      expect(read('batavia NOT IN event:(Payment Purchase)'))
        .toBe('Documents with “batavia” (not as part of (a payment or a purchase))');
    });

    it('reads an event type by its label, in English or Dutch, and an event without a category', () => {
      expect(read('event:betaling')).toBe('Documents with a payment');
      expect(read('event:Acquisition')).toBe('Documents with an acquisition');
      expect(read('event:"Other event"')).toBe('Documents with another event');
      expect(read('event:*')).toBe('Documents with any event');
    });

    it('reads the fields of the documents', () => {
      expect(read('doctype:letter')).toBe('Documents with the document type “letter”');
      expect(read('inventory:1053')).toBe('Documents with the inventory “1053”');
      expect(read('archive:"kamer zeeland"')).toBe('Documents with “kamer zeeland” in the archive');
      expect(read('archive:(kamer zeeland) peper')).toBe('Documents with “kamer” in the archive, “zeeland” in the archive, and “peper”');
      // A wildcard is for the whole description, not for a word in it
      expect(read('archive:kamer*')).toBe('Documents with an archive starting with “kamer”');
      expect(read('inventory:105*')).toBe('Documents with an inventory starting with “105”');
      expect(read('title:"generale missive"')).toBe('Documents with the exact phrase “generale missive” in the title');
      expect(read('title:(missive OR brief) peper')).toBe('Documents with (“missive” or “brief”) in the title, and “peper”');
      expect(read('peper title:missive')).toBe('Documents with “peper”, and “missive” in the title');
    });

    it('reads “any” of a field', () => {
      expect(read('doctype:*')).toBe('Documents with any document type');
      expect(read('origin:*')).toBe('Documents with any origin');
      expect(read('translation:* place:Batavia')).toBe('Documents with an English translation and “Batavia” (as a place)');
    });

    it('reads “any” of a property of persons as any person, which is what is searched', () => {
      expect(read('profession:*')).toBe('Documents with any person');
      expect(read('identity:*')).toBe('Documents with any person');
      expect(read('role:*')).toBe('Documents with any person');
      expect(read('batavia NOT IN profession:*')).toBe('Documents with “batavia” (not as a person)');
    });

    it('reads a search in the translation', () => {
      expect(read('translation:(pepper cloves)')).toBe('Documents with (“pepper” and “cloves”) in the English translation');
      expect(read('translation:pepper')).toBe('Documents with “pepper” in the English translation');
    });
  });

  describe('not as part of', () => {
    it('reads a value after NOT IN as what the word is not part of', () => {
      expect(read('batavia NOT IN ship:batavia')).toBe('Documents with “batavia” (not as part of “batavia” (as a ship))');
      expect(read('batavia NOT IN event:*')).toBe('Documents with “batavia” (not as an event)');
    });

    it('reads the earlier containing( … ) and notcontaining( … )', () => {
      expect(read('containing(type:person, adriaan)')).toBe('Documents with “adriaan” (as part of the annotation type “person”)');
      expect(read('notcontaining(type:place, batavia)')).toBe('Documents with “batavia” (not as part of the annotation type “place”)');
      expect(read('containing(title, missive)')).toBe('Documents with “missive” in the title');
      expect(read('notcontaining(title, missive)')).toBe('Documents without “missive” in the title');
      expect(read('containing(settlement, Ternate)')).toBe('Documents with the settlement “Ternate”');
    });
  });

  describe('a query that is not read', () => {
    it('has no sentence for quotes or brackets without a word between them', () => {
      expect(read('peper ""')).toBe('');
      expect(read('polity:""')).toBe('');
      expect(read('(- -)~5')).toBe('');
      expect(read('(Payment (. . .)~5)~5')).toBe('');
      expect(read('(- -) OR peper')).toBe('');
    });

    it('reads what is left of ( … )~N without its punctuation', () => {
      expect(read('(peper -)~5')).toBe('Documents with “peper”');
    });

    it('has no sentence for the earlier containing( … ) with a field that is no text of the document', () => {
      expect(read('containing(person, adriaan)')).toBe('');
      expect(read('notcontaining(event, Payment)')).toBe('');
      expect(read('containing(foo, missive)')).toBe('');
    });

    it('has no sentence for a pill as the value of a title, which is searched in the text', () => {
      expect(read('title:@{place|p1|Jakarta}')).toBe('');
      expect(read('@{title|t1|Generale%20missive}')).toBe('Documents with “Generale missive”');
    });
  });

  it('reads every field of the registry that the documents search, so a new field needs no change here', () => {
    for (const { name, kind } of fieldRegistry.filter(({ search }) => search.documents)) {
      const value = kind === 'year' ? '1700' : 'iets';
      expect(read(`${name}:${value}`), name).toMatch(/^Documents (with|from) /);
      expect(read(`${name}:*`), name).toMatch(/^Documents with (any|an) /);
      if (kind !== 'year') {
        expect(read(`${name}:(iets anders)`), name).toMatch(/^Documents with /);
      }
    }
  });
});
