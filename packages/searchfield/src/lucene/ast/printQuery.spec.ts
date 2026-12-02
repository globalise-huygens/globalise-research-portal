import { describe, expect, it } from 'vitest';
import getQuery from '../../getQuery';
import printQuery from './printQuery';
import type { QueryField, TreeQuery } from './types';

const fields: QueryField[] = [
  { name: 'place', kind: 'object' },
  { name: 'profession', aliases: ['occupation'], kind: 'property' },
  { name: 'year', kind: 'year' },
  { name: 'translation', kind: 'translation' },
  { name: 'type', kind: 'category' },
];

const withoutSpans = (query: TreeQuery | null): unknown =>
  JSON.parse(JSON.stringify(query, (key: string, value: unknown) => (key === 'span' || key === 'raw' ? undefined : value))) as unknown;

const print = (source: string) => printQuery(getQuery(source, { fields }).query!);

describe(printQuery.name, () => {
  it.each([
    'peper',
    '"prins \\"eugenius\\" \\\\"',
    '(peper OR nagelen) Banda',
    'peper OR (nagelen Banda)',
    'NOT (peper nagelen)',
    'NOT peper OR nagelen',
    'peper NOT nagelen',
    'slav* *javaans* j?cob a\\*b*',
    'timmerman~1 paerd~ "slaven Batavia"~5',
    '/\\d+\\/x/',
    'peper^2 (peper nagelen)^3 place:Batavia^2',
    'place:"Hendrick Swaardecroon" place:* place:(Batavia OR Jacatra)',
    'year:1680 year:1680-1690',
    '(slaa* OR slav* place:*javaans*)~5',
    '((a b)~2 c)~5',
    'batavia NOT IN place:* (batavia OR batavie) NOT IN place:jacatra',
    'a NOT IN (place:* OR place:jacatra)',
    'translation:((pepper cloves)~5) place:Batavia',
    '@{place|GLOB2_1574|Batavia%20(stad)}',
    'near(paard, zadel, 5) containing(type:person, adriaan) notcontaining(type:place, batavia)',
    'Comp\\:s \\AND \\IN \\near',
    'near((paard ezel), zadel, 5)',
    'place:(Batavia^2) place:Batavia^2',
    'batavia NOT IN place:*^2',
  ])('prints %s as written', (source) => {
    expect(print(source)).toBe(source);
  });

  it.each([
    ['peper AND nagelen', 'peper nagelen'],
    ['(peper OR nagelen) AND Banda', '(peper OR nagelen) Banda'],
    ['peper OR nagelen AND Banda', 'peper OR (nagelen Banda)'],
    ['occupation:koopman', 'profession:koopman'],
    ['batavia NOT IN place', 'batavia NOT IN place:*'],
    ['translation:(pepper cloves)~5', 'translation:((pepper cloves)~5)'],
    ['(a AND b)~5', '(a b)~5'],
    ['Comp:s', 'Comp\\:s'],
    ['((peper))', 'peper'],
    ['batavia NOT IN place^2', 'batavia NOT IN place:*^2'],
    ['containing((type:place OR type:person), (a b))', 'containing(type:place OR type:person, (a b))'],
    ['Batavia, 1680', 'Batavia 1680'],
  ])('prints %s as %s', (source, printed) => {
    expect(print(source)).toBe(printed);
  });

  it('prints text that parses to the same query', () => {
    const sources = [
      'a OR (b OR c) NOT d', 'x NOT IN place NOT y', 'NOT NOT a', '(a OR b)^2 c',
      'near((a b), c, 5)', 'containing((type:place OR type:person), (a b))', 'place:(Batavia^2)', 'place:("a b"^2 c)',
    ];
    for (const source of sources) {
      const query = getQuery(source, { fields }).query!;
      expect(withoutSpans(getQuery(printQuery(query), { fields }).query)).toEqual(withoutSpans(query));
    }
  });
});
