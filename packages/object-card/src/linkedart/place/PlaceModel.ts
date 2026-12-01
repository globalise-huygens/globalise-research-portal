import { getEntityTitle, type LinkedArtNode } from '@globalise/common';
import { getPreferredEntityLabel } from '../PreferredEntityLabel.ts';

export function getPlaceTitle(entity: LinkedArtNode): string {
  return getPreferredEntityLabel(entity) ?? getEntityTitle(entity);
}
