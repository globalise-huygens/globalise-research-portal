import { findByPath, getContent, getValue, type LinkedArtNode } from '@globalise/common';
import { getPersonNameRecords, isPreferredPersonName } from './PersonStatusModel.ts';

/** Prefer an explicit preferred label or name over the order of name records. */
export function getPreferredEntityLabel(entity: LinkedArtNode): string | undefined {
  const names = [
    ...findByPath(entity, ['identified_by']),
    ...findByPath(entity, ['is_appellative_subject_of', 'ascribes_appellation']),
  ];
  const preferredNames = names.filter((name) =>
    findByPath(name, ['classified_as']).some((type) =>
      type.id === 'http://vocab.getty.edu/aat/300404670'));
  const preferredName = ['en', 'nl'].map((language) => preferredNames.find((name) =>
    findByPath(name, ['language']).some((value) => value.id?.endsWith(`/${language}`)),
  )).find(Boolean) ?? preferredNames[0];
  return [
    getValue(entity.prefLabel),
    preferredName ? getContent(preferredName) : '',
    ...getPersonNameRecords(entity)
      .filter(({ status }) => isPreferredPersonName(status)
        || findByPath(status, ['classified_as']).some((type) =>
          type.id === 'http://vocab.getty.edu/aat/300404670'))
      .map(({ name }) => name),
  ].find((value) => !!value.trim())?.trim();
}
