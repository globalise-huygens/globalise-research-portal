import {
  findByPath,
  getContent,
  getStatusValues,
  isLinkedArtNode,
  url,
  type LinkedArtNode,
  type StatusValue,
} from '@globalise/common';
import { isInternalUri } from '@globalise/common/uri';
import { getExternalSourceLabel } from '../../skos/SkosModel.ts';
import { organisationLabels } from '../LabeledKey.ts';
import { getEntityNameRecords } from '../PersonStatusModel.ts';
import { getNamedEntityTitle } from '../PreferredEntityLabel.ts';
import type { PlaceRelationship } from '../place/PlaceRelationship.ts';

export const getOrganisationTitle = getNamedEntityTitle;

export function getOrganisationAlternativeNames(
  entity: LinkedArtNode,
): string[] {
  const title = getOrganisationTitle(entity);
  return [
    ...new Set(
      [
        ...getEntityNameRecords(entity).map(({ name }) => name),
        ...findByPath(entity, ['identified_by'])
          .filter((node) => node.type === 'Name')
          .map(getContent),
      ].map((name) => name.trim()),
    ),
  ].filter((name) => !!name && name !== title);
}

const recordGroups = [
  {
    title: 'Organisation details',
    fields: [
      { key: 'is_appellative_subject_of', label: 'Name' },
      { key: 'is_classificatory_subject_of', label: 'Organisation type' },
    ],
  },
  {
    title: 'Locations',
    fields: [
      { key: 'is_intentional_subject_of', label: 'Recorded location' },
      { key: 'is_residence_subject_of', label: 'Recorded residence' },
      { key: 'is_physical_locative_subject_of', label: 'Recorded location' },
    ],
  },
  {
    title: 'Relationships',
    fields: [
      { key: 'is_social_relation_subject_of' },
      { key: 'is_membership_subject_of' },
      { key: 'is_successor_status_subject_of', label: 'Succession' },
      { key: 'is_similarity_subject_of' },
    ],
  },
  {
    title: organisationLabels.linkedRecords,
    fields: [{ key: 'is_similarity_subject_of' }],
  },
  {
    title: 'Ownership and custody',
    fields: [
      { key: 'is_ownership_subject_of', label: 'Ownership' },
      { key: 'is_custodial_subject_of', label: 'Custody' },
    ],
  },
  {
    title: 'History',
    fields: [
      { key: 'created_by', label: 'Created' },
      { key: 'formed_by', label: 'Formed' },
      { key: 'dissolved_by', label: 'Dissolved' },
    ],
  },
] satisfies { title: string; fields: { key: string; label?: string }[] }[];

export type OrganisationSection = {
  title: string;
  records: { record: LinkedArtNode; title?: string }[];
  properties: { label: string; values: StatusValue[] }[];
};

export function getOrganisationSections(
  entity: LinkedArtNode,
): OrganisationSection[] {
  return recordGroups
    .map(({ title, fields }) => {
      const records = fields.flatMap((field) =>
        findByPath(entity, [field.key]).filter((record) => {
          const isExternalMatch = getOrganisationLinkedRecords(record).length > 0;
          return title === organisationLabels.linkedRecords
            ? isExternalMatch
            : !isExternalMatch;
        }).map((record) => ({
          record,
          title: 'label' in field ? field.label : undefined,
        })),
      );
      const properties: OrganisationSection['properties'] = [];
      if (title === 'Organisation details') {
        const values = getStatusValues(entity, ['classified_as']);
        if (values.length) {
          properties.push({ label: 'Organisation type', values });
        }
      }
      if (title === 'Relationships') {
        for (const [key, label] of [
          ['part_of', 'Part of'],
          ['member_of', 'Member of'],
        ] as const) {
          const values = getStatusValues(entity, [key]);
          if (values.length) {
            properties.push({ label, values });
          }
        }
      }
      return { title, records, properties };
    })
    .filter(
      ({ records, properties }) => records.length > 0 || properties.length > 0,
    );
}

export function getOrganisationLinkedRecords(record: LinkedArtNode) {
  if (record.type !== 'SimilarityStatus') {
    return [];
  }
  const targets = getStatusValues(record, ['ascribes_similarity_target']);
  const linkedRecords: { node: LinkedArtNode; source: string }[] = [];
  for (const target of targets) {
    if (!isLinkedArtNode(target)) {
      return [];
    }
    const uri = url(target);
    if (!uri || isInternalUri(uri)
      || !/^https?:\/\//.test(uri)) {
      return [];
    }
    linkedRecords.push({ node: target, source: getExternalSourceLabel(uri) });
  }
  return linkedRecords;
}

export function getOrganisationRelationship(
  record: LinkedArtNode,
): PlaceRelationship | undefined {
  let keys: { target: string; relation: string; fallback: string };
  if (record.type === 'SocialRelationStatus') {
    keys = {
      target: 'ascribes_social_relation_target',
      relation: 'ascribes_social_relation',
      fallback: 'Related to',
    };
  } else if (record.type === 'MembershipStatus') {
    keys = {
      target: 'ascribes_group',
      relation: 'ascribes_membership_relation',
      fallback: 'Member of',
    };
  } else {
    return undefined;
  }
  const types = getStatusValues(record, [keys.relation]);
  return {
    targets: getStatusValues(record, [keys.target]),
    types: types.length ? types : [keys.fallback],
    statements: [],
    isCombined: false,
  };
}
