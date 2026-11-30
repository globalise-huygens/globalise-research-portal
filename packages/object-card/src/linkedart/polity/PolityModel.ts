import { findByPath, getContent, type LinkedArtNode } from '@globalise/common';
import { getPersonNameRecords } from '../PersonStatusModel.ts';
import { getPreferredEntityLabel } from '../PreferredEntityLabel.ts';

export function getPolityTitle(entity: LinkedArtNode): string {
  const names = getPersonNameRecords(entity);
  const recordedTitle = findByPath(entity, ['identified_by'])
    .filter((node) => node.type === 'Name')
    .map(getContent)
    .find(Boolean);
  return (
    getPreferredEntityLabel(entity) ?? recordedTitle ?? names[0]?.name ?? 'Name not recorded'
  );
}
