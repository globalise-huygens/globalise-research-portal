import { describe, expect, it } from 'vitest';
import { readGeonamesLine, toGeonamesId } from './geonames';

describe(toGeonamesId.name, () => {
  it('reads the number of a place from its address at GeoNames, with or without a slash at the end', () => {
    expect(toGeonamesId('http://sws.geonames.org/2673730/')).toBe('2673730');
    expect(toGeonamesId('https://sws.geonames.org/2673730')).toBe('2673730');
  });

  it('is nothing for another address', () => {
    expect(toGeonamesId('https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894')).toBeUndefined();
    expect(toGeonamesId('http://sws.geonames.org/about')).toBeUndefined();
  });
});

describe(readGeonamesLine.name, () => {
  it('reads the number, the name and the place on the globe of a place from its line', () => {
    expect(readGeonamesLine('2673730\tStockholm\tStockholm\tEstocolmo,Stoccolma\t59.32938\t18.06871\tP'))
      .toEqual(['2673730', ['Stockholm', 18.06871, 59.32938]]);
  });

  it('is nothing for a line that is no place', () => {
    expect(readGeonamesLine('')).toBeUndefined();
    expect(readGeonamesLine('1\tNowhere')).toBeUndefined();
  });
});
