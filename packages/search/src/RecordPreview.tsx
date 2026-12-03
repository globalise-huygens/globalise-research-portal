import { type ReactNode, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EntityPreviewCard, WrappingPopoverCard } from '@globalise/design';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { toRecordCard } from './recordCard';

type RecordPreviewProps = {
  // The address of the record: a concept, a place, a person, …
  uri: string;
  // Its name, which the card shows until the record is read
  label: string;
  children: ReactNode;
};

/**
 * The small card of a record, when the pointer stays on its name: what the data says about it,
 * with a link to its full card. As the tags of the viewer show it (`EntityCategoryPreview` of the
 * manifest package), with the same card and from the same record. The record is read when the
 * card first opens.
 */
export default function RecordPreview({ uri, label, children }: RecordPreviewProps) {
  const [hasOpened, setHasOpened] = useState(false);
  const { data: resource, isPending } = useQuery({ ...entityResourceQueryOptions(uri), enabled: hasOpened });

  return (
    <WrappingPopoverCard
      label={`Preview: ${label}`}
      content={(
        // The card is drawn elsewhere on the page, but for React it is inside what its name is
        // in: the label of a checkbox, which takes every click for itself. A click in the card
        // is for the card: its links
        <div onClick={(event) => event.stopPropagation()}>
          <EntityPreviewCard data={toRecordCard(uri, label, resource, hasOpened && isPending)}/>
        </div>
      )}
      placement="beside"
      // The pointer on the name opens the card; a click is for what the name is in: a checkbox
      opening="action"
      onOpenChange={(open) => open && setHasOpened(true)}
      trigger={() => children}
    />
  );
}
