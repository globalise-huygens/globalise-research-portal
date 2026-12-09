import { describe, expect, it } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import { getEntityCategoryConceptUri, type Annotation, type EntityBody, type EventBody } from '@globalise/common/annotation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EntityPreviewCard } from '@globalise/design';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getEntityPreviewData } from './getEntityPreviewData';
import { getEventPreviewData } from './getEventPreviewData';
import {
  getEquivalentTarget,
  getUnresolvedMgenreLabel,
  getInternalConceptUri,
  getLinkedObjectCardHref,
  getMentionHref,
} from './ManifestEntityPreviewModel';

const conceptId = '8fa3d88a-021c-4976-ab8e-1773b93889fe';
const publicConceptUri =
  `${idBase}/thesaurus:${conceptId}`;

function createBody(
  subjectId: string,
  type: EntityBody['type'] = 'AppellativeStatus',
): EntityBody {
  const subject = {
    id: subjectId,
    type: 'Person',
  };
  return {
    type,
    classified_as: { id: 'ner:per_name', type: 'Type', _label: 'Name of Person' },
    ascribes_classification: {
      id: 'ner:per_name',
      type: 'Type',
      _label: 'Name of Person',
    },
    ...(type === 'AppellativeStatus' && { has_appellative_subject: subject }),
    ...(type === 'ClassificatoryStatus' && { has_classificatory_subject: subject }),
    ...(type === 'Dimension' && { has_dimension_subject: subject }),
  };
}

describe('manifest entity preview links', () => {
  it('links commodity names through the equivalent unit of their Dimension subject', () => {
    const body = createBody(`${idBase}/annotations:entities#dimension:1`, 'ClassificatoryStatus');
    body.classified_as.id = 'ner:cmty_name';
    body.has_classificatory_subject = {
      id: `${idBase}/annotations:entities#dimension:1`, type: 'Dimension',
      unit: {
        id: `${idBase}/annotations:entities#unit:1`, type: 'ExchangeUnit',
        is_similarity_subject_of: [{
          type: 'SimilarityStatus', ascribes_similarity_relation: 'la:equivalent',
          ascribes_similarity_target: { id: publicConceptUri, type: 'ExchangeUnit' },
        }],
      },
    } as EntityBody['has_classificatory_subject'];
    expect(getLinkedObjectCardHref(body)).toBe(`/${handle}/thesaurus:${conceptId}`);
  });

  it('normalizes public GLOBALISE and PoolParty concept URIs', () => {
    expect(getInternalConceptUri(`${publicConceptUri}.json`))
      .toBe(publicConceptUri);
    expect(getInternalConceptUri(
      `https://digitaalerfgoed.poolparty.biz/globalise/${conceptId}`,
    )).toBe(publicConceptUri);
  });

  it('rejects concept URIs that cannot resolve to the public thesaurus', () => {
    expect(getInternalConceptUri('https://example.com/concept/123')).toBeUndefined();
    expect(getInternalConceptUri(
      'https://digitaalerfgoed.poolparty.biz/globalise/annotation/ner/ETH_REL',
    )).toBeUndefined();
    expect(getInternalConceptUri('not a URI')).toBeUndefined();
  });

  it.each([
    'AppellativeStatus',
    'ClassificatoryStatus',
    'Dimension',
  ] as const)('links public GLOBALISE %s subjects to their object cards', (type) => {
    const uri =
      `${idBase}/person:123`;
    const href = getLinkedObjectCardHref(createBody(uri, type));
    expect(href).toBe(`/${handle}/person:123`);
  });

  it('does not link annotation-local or external entity subjects', () => {
    expect(getLinkedObjectCardHref(createBody(
      `${idBase}/annotations:entities#1`,
    ))).toBeUndefined();
    expect(getLinkedObjectCardHref(createBody(
      'https://example.com/person/123',
    ))).toBeUndefined();
    expect(getLinkedObjectCardHref(createBody('#person'))).toBeUndefined();
  });

  it('creates a mention link only for the annotation’s own canvas', () => {
    const annotation = `${idBase}/annotations:entities:NL-HaNA_1.04.02_10071_0260#annotation:190`;
    const canvas = `${idBase}/canvas:NL-HaNA_1.04.02_10071_0260`;
    const href = getMentionHref(annotation, canvas);
    expect(href).toBeDefined();
    const url = new URL(href!, 'https://example.org');
    expect(url.pathname).toContain('10071/0260');
    expect(url.searchParams.get('annotation')).toBe(annotation);
    expect(getMentionHref(annotation, canvas.replace('_0260', '_0261'))).toBeUndefined();
    expect(getMentionHref(annotation, 'invalid')).toBeUndefined();
  });

  it.each(['ner:per_name', 'ner:org', 'ner:doc'])(
    'offers a link to the mention on %s previews',
    (classificationId) => {
      const body = createBody(`${idBase}/person:123`);
      body.classified_as = { id: classificationId, type: 'Type', _label: classificationId };
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };
      expect(getEntityPreviewData(annotation, { mentionHref: '/mention' }).copyLink)
        .toEqual({ href: '/mention', label: 'Copy link to this mention' });
    },
  );

  it('offers the event mention link on event previews', () => {
    const annotationId = `${idBase}/annotations:events:NL-HaNA_1.04.02_10071_0260#annotation:190`;
    const canvas = `${idBase}/canvas:NL-HaNA_1.04.02_10071_0260`;
    const annotation: Annotation<EventBody> = {
      id: annotationId,
      type: 'Annotation',
      body: [{
        id: 'event:190',
        type: 'SpeechAct',
        _label: 'Event',
        classified_as: {
          id: 'https://w3id.org/globalise/ontology/events/SpeechAct',
          type: 'Type',
          _label: 'Speech act',
        },
      }],
      target: [],
    };
    const href = getMentionHref(annotationId, canvas);
    expect(href).toBeDefined();
    expect(getEventPreviewData(annotation, href).copyLink?.href).toBe(href);
  });
});

describe('manifest place previews', () => {
  const placeUri = `${idBase}/place:GLOB2_899`;
  const classificationUri = `${idBase}/thesaurus:settlement`;

  function placeAnnotation(subjectId = placeUri): Annotation<EntityBody> {
    const body = createBody(subjectId);
    body.classified_as = { id: 'ner:loc_name', type: 'Type', _label: 'Untrusted NER label' };
    body.label = 'Bantam';
    return { id: 'annotation', type: 'Annotation', body: [body], target: [] };
  }

  function renderProperties(data: ReturnType<typeof getEntityPreviewData>) {
    return renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(EntityPreviewCard, { data }),
    ));
  }

  it('shows resolved place details and recorded mention without trusting embedded labels', () => {
    const data = getEntityPreviewData(placeAnnotation(), {
      mentionHref: '/mention',
      resource: {
        id: placeUri, type: 'Place', prefLabel: 'Banten', description: 'A place.',
        classified_as: [
          { id: classificationUri, type: 'Type', _label: 'Untrusted classification' },
          { id: classificationUri, type: 'Type' },
          { type: 'Type' },
        ],
        is_classificatory_subject_of: [{
          type: 'ClassificatoryStatus',
          ascribes_classification: { id: 'https://example.org/classification', type: 'Type' },
        }],
      },
    });
    const html = renderProperties(data);
    expect(data.title).toBe('Banten');
    expect(data.description).toBe('A place.');
    expect(data.openFullCardHref).toBe(`/${handle}/place:GLOB2_899`);
    expect(data.copyLink?.href).toBe('/mention');
    expect(html).toContain('Alt label');
    expect(html).toContain('Bantam');
    expect(html).toContain(`href="/${handle}/thesaurus:settlement"`);
    expect(html).toContain('href="https://example.org/classification"');
    expect(html.match(/href="\/hdl:20\.500\.14722\/thesaurus:settlement"/g)).toHaveLength(1);
    expect(html).not.toContain('Untrusted');
  });

  it('keeps an unlinked mention without inventing place details', () => {
    const data = getEntityPreviewData(placeAnnotation(`${idBase}/annotations:entities#1`));
    expect(data.title).toBe('Bantam');
    expect(data.openFullCardHref).toBeUndefined();
    expect(data.description).toBeUndefined();
    expect(data.properties?.map(({ label }) => label)).toEqual(['Type', 'Classified by']);
  });

  it('retains the mention and object link when linked details cannot be loaded', () => {
    const data = getEntityPreviewData(placeAnnotation(), { unavailable: true });
    expect(data.title).toBe('Bantam');
    expect(data.openFullCardHref).toBe(`/${handle}/place:GLOB2_899`);
    expect(data.properties).toContainEqual({
      label: 'Details', value: 'Linked place details are unavailable.',
    });
  });

  it('links place and person types to their NER hierarchy concepts', () => {
    const place = renderProperties(getEntityPreviewData(placeAnnotation()));
    const person = renderProperties(getEntityPreviewData({
      id: 'annotation', type: 'Annotation', body: [createBody(`${idBase}/person:123`)], target: [],
    }));
    expect(place).toContain(`href="/${handle}/thesaurus:${getEntityCategoryConceptUri('ner:loc_name').split(':').pop()}"`);
    expect(person).toContain(`href="/${handle}/thesaurus:${getEntityCategoryConceptUri('ner:per_name').split(':').pop()}"`);
  });
});

describe('recorded equivalent targets', () => {
  const target = { id: publicConceptUri, type: 'Concept' };
  const match = {
    type: 'SimilarityStatus',
    ascribes_similarity_relation: 'la:equivalent',
    ascribes_similarity_target: target,
  };

  it('uses a single recorded equivalent target', () => {
    expect(getEquivalentTarget({
      type: 'Concept', is_similarity_subject_of: [match],
    })).toEqual(target);
  });

  describe('disambiguation previews', () => {
    it('adds a note when disambiguation metadata has no resolved target', () => {
      const body = createBody(`${idBase}/annotations:entities#1`);
      const subject = {
        ...body.has_appellative_subject!,
        is_similarity_subject_of: [{
          type: 'SimilarityStatus',
          ascribes_similarity_relation: 'la:equivalent',
          assigned_by: {
            type: 'AttributeAssignment',
            referred_to_by: [{
              type: 'LinguisticObject',
              content: 'Matched using nlp-entity-linking (disambiguation=disambiguation:Reael, ner_tag=PER_NAME, similarity=0.824005767276351, mgenre_label=Laurens Reael (Person), match=fuzzy)',
            }],
          },
        }],
      };
      body.has_appellative_subject = subject;
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };

      const data = getEntityPreviewData(annotation);

      expect(getUnresolvedMgenreLabel(subject)).toBe('Laurens Reael (Person)');
      expect(data.note).toBeDefined();
      expect(data.properties?.some(({ label }) => label === 'Linked to')).toBe(false);
      const card = renderToStaticMarkup(createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(EntityPreviewCard, { data }),
      ));
      expect(card).toContain('class="icon-action disambiguation-note"');
      expect(card).toContain('This mention could not be linked because multiple candidates were found for <em>Laurens Reael (Person)</em>.');
      expect(card).not.toContain('href="/search');
    });
  });

  describe('manifest NER classification preview', () => {
    const uri = `${idBase}/thesaurus:per_name`;

    function renderClassification(body: EntityBody, resource: object | null) {
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };
      const client = new QueryClient();
      client.setQueryData(['entity-resource', uri], resource);
      const classifiedBy = getEntityPreviewData(annotation).properties
        ?.find((property) => property.label === 'Classified by')?.value;
      return renderToStaticMarkup(createElement(QueryClientProvider, { client }, classifiedBy));
    }

    it('uses the resolved NER label and links to the classification card', () => {
      const html = renderClassification(createBody(`${idBase}/person:123`), {
        id: uri, type: 'Concept', prefLabel: 'Resolved name', _label: 'Untrusted resource label',
      });
      expect(html).toContain('Resolved name');
      expect(html).toContain(`href="/${handle}/thesaurus:per_name"`);
      expect(html).not.toContain('Name of Person');
      expect(html).not.toContain('Untrusted resource label');
    });

    it('keeps the classification link when its details are unavailable', () => {
      const html = renderClassification(createBody(`${idBase}/person:123`), null);
      expect(html).toContain(uri);
      expect(html).toContain(`href="/${handle}/thesaurus:per_name"`);
      expect(html).not.toContain('Name of Person');
    });

    it('does not turn an unknown short identifier into a link or use its label', () => {
      const body = createBody(`${idBase}/person:123`);
      body.classified_as = { id: 'ner:unknown', type: 'Type', _label: 'Untrusted label' };
      const html = renderClassification(body, null);
      expect(html).toBe('ner:unknown');
    });

    it('keeps an unknown external classification URI clickable', () => {
      const body = createBody(`${idBase}/person:123`);
      const uri = 'https://example.org/classification';
      body.classified_as = { id: uri, type: 'Type', _label: 'Untrusted label' };
      const html = renderClassification(body, null);
      expect(html).toContain(`href="${uri}"`);
      expect(html).toContain(uri);
      expect(html).not.toContain('Untrusted label');
    });

    it('does not use embedded labels for missing names, classifications, or units', () => {
      const body = createBody(`${idBase}/person:123`, 'Dimension');
      body.classified_as = { id: 'ner:cmty_quant', type: 'Type', _label: 'Untrusted classification' };
      body.unit = { id: `${idBase}/thesaurus:unit`, type: 'Concept', _label: 'Untrusted unit' };
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };
      const data = getEntityPreviewData(annotation);
      const html = renderToStaticMarkup(createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(EntityPreviewCard, { data }),
      ));
      expect(html).toContain('Value not recorded');
      expect(html).toContain(`href="/${handle}/thesaurus:unit"`);
      expect(html).not.toContain('Untrusted classification');
      expect(html).not.toContain('Untrusted unit');
    });
  });

  describe('date annotation previews', () => {
    function previewDate(start: string, end: string) {
      const subject = {
        id: `${idBase}/annotations:entities#date`,
        type: 'TimeSpan',
        is_similarity_subject_of: [{
          type: 'SimilarityStatus',
          ascribes_similarity_relation: 'la:equivalent',
          ascribes_similarity_target: {
            type: 'TimeSpan',
            begin_of_the_begin: start,
            end_of_the_end: end,
          },
        }],
      };
      const body: EntityBody = {
        ...createBody(subject.id),
        classified_as: { id: 'ner:date', type: 'Type', _label: 'Date' },
        label: 'Recorded date',
        has_appellative_subject: subject,
      };
      const annotation: Annotation<EntityBody> = { id: 'annotation', type: 'Annotation', body, target: [] };
      return getEntityPreviewData(annotation);
    }

    const dateFormat = new Intl.DateTimeFormat(undefined, {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    });

    it('displays an exact date in the browser locale', () => {
      const preview = previewDate('1616-08-04T00:00:00Z', '1616-08-04T23:59:59Z');
      expect(preview.title).toBe('Recorded date');
      expect(preview.properties).toContainEqual({
        label: 'Date',
        value: dateFormat.format(new Date('1616-08-04T00:00:00Z')),
      });
    });

    it('displays both dates in a range', () => {
      const preview = previewDate('1616-08-04T00:00:00Z', '1616-08-06T23:59:59Z');
      const start = dateFormat.format(new Date('1616-08-04T00:00:00Z'));
      const end = dateFormat.format(new Date('1616-08-06T00:00:00Z'));
      expect(preview.properties).toContainEqual({ label: 'Date', value: `${start} – ${end}` });
    });
  });

  it('does not choose between different equivalent targets', () => {
    const other = { ...match, ascribes_similarity_target: {
      ...target, id: `${publicConceptUri}-other`,
    } };
    expect(getEquivalentTarget({
      type: 'Concept', is_similarity_subject_of: [match, other],
    })).toBeUndefined();
  });
});
