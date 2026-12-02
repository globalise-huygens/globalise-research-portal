import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { getLinkedArtEntityType } from '@globalise/common';
import {
  getOrganisationAlternativeNames, getOrganisationRelationship, getOrganisationSections, getOrganisationTitle,
  getOrganisationLinkedRecords,
} from './OrganisationModel.ts';

const preferred = { type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' };
const name = (content: string, language?: string): LinkedArtNode => ({
  type: 'Name', content,
  language: language ? [{ type: 'Language', id: `http://vocab.getty.edu/aat/${language}` }] : [],
});
const status = (content: string, language?: string): LinkedArtNode => ({
  type: 'AppellativeStatus', classified_as: [preferred], ascribes_appellation: [name(content, language)],
});

describe('organisation titles', () => {
  it('prefers the English Getty-language name even when the Dutch preferred name is first', () => {
    const entity = { type: 'Group', is_appellative_subject_of: [
      status('Verenigde Oostindische Compagnie', '300388256'),
      status('The Dutch East India Company', '300388277'),
    ] };
    expect(getOrganisationTitle(entity)).toBe('The Dutch East India Company');
    expect(getOrganisationAlternativeNames(entity)).toEqual(['Verenigde Oostindische Compagnie']);
  });

  it('honors prefLabel before names and ignores blank preferred names', () => {
    expect(getOrganisationTitle({ type: 'Group', prefLabel: 'Chosen label',
      is_appellative_subject_of: [status('Recorded name')] })).toBe('Chosen label');
    expect(getOrganisationTitle({ type: 'Group', identified_by: [
      { ...name(' ', '300388277'), classified_as: [preferred] },
      { ...name('Raad van Indië', '300388256'), classified_as: [preferred] },
    ] })).toBe('Raad van Indië');
  });

  it('retains the recorded-name and missing-name fallbacks', () => {
    expect(getOrganisationTitle({ type: 'Group', identified_by: [name('Recorded name')] })).toBe('Recorded name');
    expect(getOrganisationTitle({ type: 'Group', identified_by: [{ type: 'Identifier', content: 'ORG_1' }] }))
      .toBe('Name not recorded');
  });

  it('does not repeat the title or duplicate alternative names', () => {
    expect(getOrganisationAlternativeNames({ type: 'Group', prefLabel: 'Preferred', is_appellative_subject_of: [
      status('Preferred'), status('Alias'), status('Alias '),
    ] })).toEqual(['Alias']);
  });

  it('keeps existing group and organization routes working', () => {
    for (const type of ['group', 'organization']) {
      expect(getLinkedArtEntityType(`https://id.globalise.nl/hdl:20.500.14722/${type}:ORG_1`)).toBe('organization');
    }
  });
});

describe('organisation recorded sections', () => {
  it('groups external matches separately while retaining their recorded relation', () => {
    const match = {
      type: 'SimilarityStatus',
      ascribes_similarity_target: [{
        type: 'Group', id: 'https://www.wikidata.org/entity/Q170073',
        _label: 'Dutch East India Company',
      }],
      ascribes_similarity_relation: [{
        type: 'Type', id: 'http://www.w3.org/2004/02/skos/core#exactMatch',
        _label: 'has exact match',
      }],
    };
    const sections = getOrganisationSections({
      type: 'Group', is_similarity_subject_of: [match],
    });
    expect(sections.map(({ title }) => title))
      .toEqual(['Linked records in other sources']);
    expect(sections[0].records[0].record).toBe(match);
    expect(getOrganisationLinkedRecords(match)[0].source).toBe('Wikidata');
  });

  it('keeps internal and mixed-target matches in relationships', () => {
    const internal = {
      type: 'Group',
      id: 'https://id.globalise.nl/hdl:20.500.14722/group:ORG_1',
    };
    const external = { type: 'Group', id: 'https://example.org/organisation' };
    const internalMatch = {
      type: 'SimilarityStatus', ascribes_similarity_target: [internal],
    };
    const mixedMatch = {
      type: 'SimilarityStatus', ascribes_similarity_target: [external, internal],
    };
    const sections = getOrganisationSections({
      type: 'Group', is_similarity_subject_of: [internalMatch, mixedMatch],
    });
    expect(sections.map(({ title }) => title)).toEqual(['Relationships']);
    expect(sections[0].records.map(({ record }) => record))
      .toEqual([internalMatch, mixedMatch]);
  });

  it('covers locations, relationships, memberships, types, and history without repeating records', () => {
    const location = { type: 'LocativeStatus' };
    const membership = { type: 'MembershipStatus' };
    const created = { type: 'Creation' };
    const sections = getOrganisationSections({ type: 'Group',
      is_appellative_subject_of: [status('Preferred')],
      classified_as: [{ type: 'Type', _label: 'Council' }],
      is_intentional_subject_of: [location], is_membership_subject_of: [membership], created_by: [created],
      part_of: [{ type: 'Group', id: 'https://example.org/parent' }],
    });
    expect(sections.map(({ title }) => title)).toEqual(['Organisation details', 'Locations', 'Relationships', 'History']);
    expect(sections.flatMap(({ records }) => records.map(({ record }) => record))).toEqual([
      ...[status('Preferred')], location, membership, created,
    ]);
    expect(sections[0].properties[0].label).toBe('Organisation type');
    expect(sections[2].properties[0].label).toBe('Part of');
  });

  it('does not invent founding or dissolution events from classification dates', () => {
    const sections = getOrganisationSections({ type: 'Group', is_classificatory_subject_of: [{
      type: 'ClassificatoryStatus', timespan: { type: 'TimeSpan', begin_of_the_begin: '1602-01-01', end_of_the_end: '1800-12-31' },
    }] });
    expect(sections.map(({ title }) => title)).toEqual(['Organisation details']);
    expect(getOrganisationSections({ type: 'Group' })).toEqual([]);
  });

  it('uses relationship types and their organisation targets together', () => {
    const parent = { type: 'Group', id: 'https://example.org/parent' };
    expect(getOrganisationRelationship({ type: 'SocialRelationStatus',
      ascribes_social_relation: ['part of'], ascribes_social_relation_target: [parent],
    })).toMatchObject({ types: ['part of'], targets: [parent] });
    expect(getOrganisationRelationship({ type: 'MembershipStatus', ascribes_group: [parent] }))
      .toMatchObject({ types: ['Member of'], targets: [parent] });
  });
});
