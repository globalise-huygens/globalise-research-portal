import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { parseObjectCardSplat } from '@globalise/common/uri';
import { EntityPreviewCard, EntityTag, WrappingPopoverCard } from '@globalise/design';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { toSettlementPlace } from './places/settlementPlaces';
import { toRecordCard } from './recordCard';
import classes from './Result.module.css';

type SettlementPreviewProps = {
  // The settlement as the index names it: "Batavia"
  label: string;
};

/**
 * A settlement that a document was sent from, in the line under its title, with the small card
 * of that place: the same card as the values of the filters and the places on the globe have,
 * with the link to the full card. The index has a settlement by its name alone; which place it
 * is, is in the file that also puts the settlements on the globe (places/settlementPlaces.ts).
 * The record of the place is read when the card first opens. A click or a tap opens the card too.
 *
 * It looks as a place does in the sidebar of the viewer (the locations of a document): its name
 * underlined, with the icon of a place after it (Lodewijk, 8 December).
 */
export default function SettlementPreview({ label }: SettlementPreviewProps) {
  const [hasOpened, setHasOpened] = useState(false);
  const placeUri = parseObjectCardSplat(toSettlementPlace(label) ?? '') ?? undefined;
  const place = useQuery({ ...entityResourceQueryOptions(placeUri ?? ''), enabled: hasOpened && placeUri !== undefined });

  return (
    <WrappingPopoverCard
      label={`Preview: ${label}`}
      // A settlement that the file does not have yet has a card with its name alone
      content={<EntityPreviewCard data={placeUri ? toRecordCard(placeUri, label, place.data, place.isPending) : { type: 'place', title: label }}/>}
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
