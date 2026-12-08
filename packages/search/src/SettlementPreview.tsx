import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { url, type LinkedArtNode } from '@globalise/common';
import { idBase } from '@globalise/common/uri';
import { EntityPreviewCard, EntityTag, WrappingPopoverCard, type EntityPreviewCardData } from '@globalise/design';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { toRecordCard } from './recordCard';
import classes from './Result.module.css';

type SettlementPreviewProps = {
  // The name of the document, as the index has it
  document: string;
  // The settlement as the index names it: "Batavia"
  label: string;
};

/**
 * The settlement that a document was sent from, in the line under its title, with the small card
 * of that place: the same card as the values of the filters and the places on the globe have,
 * with the link to the full card. The index has the settlement by its name alone; which place it
 * is, is in the record of the document (where it was made), which is read when the card first
 * opens, and the record of the place after it. A click or a tap opens the card too.
 *
 * It looks as a place does in the sidebar of the viewer (the locations of a document): its name
 * underlined, with the icon of a place after it (Lodewijk, 8 December).
 */
export default function SettlementPreview({ document, label }: SettlementPreviewProps) {
  const [hasOpened, setHasOpened] = useState(false);
  const record = useQuery({ ...entityResourceQueryOptions(`${idBase}/document:${document}`), enabled: hasOpened });
  const placeUri = record.data ? findPlaceUri(record.data) : undefined;
  const place = useQuery({ ...entityResourceQueryOptions(placeUri ?? ''), enabled: placeUri !== undefined });
  const isPending = hasOpened && (record.isPending || (placeUri !== undefined && place.isPending));

  return (
    <WrappingPopoverCard
      label={`Preview: ${label}`}
      content={<EntityPreviewCard data={toCard(label, placeUri, place.data, isPending, record.isError)}/>}
      opening="label"
      onOpenChange={(open) => open && setHasOpened(true)}
      trigger={(attributes) => (
        <span role="button" tabIndex={0} className={classes.settlement} data-test="result-settlement" {...attributes}>
          <EntityTag type="place">{label}</EntityTag>
        </span>
      )}
    />
  );
}

// The card of the place once its record is read; until then its name. A document whose record
// names no place has a card with the name of the settlement alone
function toCard(
  label: string, placeUri: string | undefined, place: LinkedArtNode | null | undefined, isPending: boolean, hasFailed: boolean,
): EntityPreviewCardData {
  if (placeUri || isPending || hasFailed) {
    return toRecordCard(placeUri ?? '', label, place, isPending);
  }
  return { type: 'place', title: label };
}

// The place where a document was made, in its record
function findPlaceUri(record: LinkedArtNode): string | undefined {
  const { produced_by: production } = record as { produced_by?: { took_place_at?: LinkedArtNode | LinkedArtNode[] } };
  const [place] = [production?.took_place_at ?? []].flat();
  return place ? url(place) : undefined;
}
