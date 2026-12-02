import { findByPath, getContent, getValue, type LinkedArtNode } from '@globalise/common';
import { getEntityNameRecords, isPreferredPersonName } from './PersonStatusModel.ts';

const preferredNameType = 'http://vocab.getty.edu/aat/300404670';
const languageIds = [
  ['/en', '/300388277'],
  ['/nl', '/300388256'],
];

function preferredLanguageName(names: LinkedArtNode[]): LinkedArtNode | undefined {
  const readableNames = names.filter((name) => !!getContent(name).trim());
  return languageIds.map((ids) => readableNames.find((name) =>
    findByPath(name, ['language']).some((language) =>
      ids.some((id) => language.id?.endsWith(id))),
  )).find(Boolean) ?? readableNames[0];
}

function preferredStatus(status: LinkedArtNode): boolean {
  return isPreferredPersonName(status) || findByPath(status, ['classified_as'])
    .some((type) => type.id === preferredNameType);
}

/** Prefer explicit labels and preferred names, using English then Dutch when available. */
export function getPreferredEntityLabel(entity: LinkedArtNode): string | undefined {
  const names = [
    ...findByPath(entity, ['identified_by']),
    ...findByPath(entity, ['is_appellative_subject_of', 'ascribes_appellation']),
  ].filter((name) => findByPath(name, ['classified_as'])
    .some((type) => type.id === preferredNameType));
  const statusNames = findByPath(entity, ['is_appellative_subject_of'])
    .filter(preferredStatus)
    .flatMap((status) => findByPath(status, ['ascribes_appellation']));
  const preferred = preferredLanguageName(names);
  const preferredAppellation = preferredLanguageName(statusNames);
  return [
    getValue(entity.prefLabel),
    preferred && getContent(preferred),
    preferredAppellation && getContent(preferredAppellation),
    ...getEntityNameRecords(entity).filter(({ status }) => preferredStatus(status)).map(({ name }) => name),
  ].find((value) => !!value?.trim())?.trim();
}

export function getNamedEntityTitle(entity: LinkedArtNode): string {
  return getPreferredEntityLabel(entity)
    ?? findByPath(entity, ['identified_by']).filter((node) => node.type === 'Name').map((node) => getContent(node).trim()).find(Boolean)
    ?? getEntityNameRecords(entity)[0]?.name
    ?? 'Name not recorded';
}
