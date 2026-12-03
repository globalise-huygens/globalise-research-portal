import { getPreferredEntityLabel } from '../PreferredEntityLabel.ts';
import { findByPath, findTimespan, getContent, getRecordedDates, type LinkedArtNode } from '@globalise/common';
import { getEntityNameRecords, sortPersonNames } from '../PersonStatusModel.ts';
import { getNotes } from '../SourceList.tsx';
import { shipHistoryGroups, shipNameLabels } from '../LabeledKey.ts';

export function getShipTitle(entity: LinkedArtNode): string {
  return (
    [
      getPreferredEntityLabel(entity),
      sortPersonNames(getEntityNameRecords(entity))[0]?.name,
    ].find((value) => !!value) ?? 'Name not recorded'
  );
}

export function removeEmptyDuplicateNames<
  T extends { name: string; status: LinkedArtNode },
>(records: T[]): T[] {
  const namesWithDetails = new Set(
    records
      .filter(({ name, status }) => hasNameRecordDetails(name, status))
      .map(({ name }) => name),
  );
  const seenEmptyNames = new Set<string>();

  return records.filter(({ name, status }) => {
    if (hasNameRecordDetails(name, status)) {
      return true;
    }
    if (namesWithDetails.has(name) || seenEmptyNames.has(name)) {
      return false;
    }
    seenEmptyNames.add(name);
    return true;
  });
}

function hasNameRecordDetails(name: string, status: LinkedArtNode): boolean {
  const hasDates = !!findTimespan(status) || !!getRecordedDates(status);
  const hasSources = findByPath(status, ['referred_to_by']).length > 0;
  const hasNotes = getNotes(status).length > 0;
  const hasClassification = findByPath(status, ['ascribes_appellation'])
    .filter((appellation) => getContent(appellation) === name)
    .some(
      (appellation) => findByPath(appellation, ['classified_as']).length > 0,
    );

  return hasDates || hasSources || hasNotes || hasClassification;
}

function hasEventInformation(event: LinkedArtNode): boolean {
  return (
    !!findTimespan(event) ||
    !!getRecordedDates(event) ||
    !!getContent(event) ||
    getNotes(event).length > 0 ||
    findByPath(event, ['classified_as']).length > 0 ||
    findByPath(event, ['took_place_at']).length > 0 ||
    findByPath(event, ['referred_to_by']).length > 0 ||
    findByPath(event, ['transferred_title_from']).length > 0 ||
    findByPath(event, ['transferred_title_to']).length > 0
  );
}

export function getShipHistory(entity: LinkedArtNode) {
  return shipHistoryGroups.flatMap(({ key, label: fallback }) =>
    findByPath(entity, [key])
      .filter(hasEventInformation)
      .map((event) => ({ event, fallback })),
  );
}

export function getShipNameLabel(name: string, statuses: LinkedArtNode[]): string {
  const labels = new Set(
    statuses.flatMap((status) =>
      findByPath(status, ['ascribes_appellation'])
        .filter((appellation) => getContent(appellation) === name)
        .flatMap((appellation) => findByPath(appellation, ['classified_as']))
        .flatMap((type) =>
          type.id && shipNameLabels[type.id] ? [shipNameLabels[type.id]] : [],
        ),
    ),
  );
  return labels.size === 1 ? [...labels][0] : 'Name';
}
