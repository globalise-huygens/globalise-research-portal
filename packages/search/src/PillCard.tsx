import { type RefObject, useState } from 'react';
import { Button, Dialog, Popover } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { EntityPreviewCard, Toggle, ToggleGroup } from '@globalise/design';
import { entityResourceQueryOptions } from '@globalise/object-card';
import type { EntityToken } from '@knaw-huc/searchfield';
import { toPillChoices } from './fields/pillChoices';
import { toRecordCard } from './recordCard';
import classes from './PillCard.module.css';

type Way = 'specific' | 'any';

type PillCardProps = {
  token: EntityToken;
  // The pill is the value of a field, as in `title:@{…}`: it can't be written as a field with a value
  isValue: boolean;
  // The bar, which the card opens under, and how far from the left side of it: where the pill is
  barRef: RefObject<HTMLElement | null>;
  offset: number;
  // Writes a text in the bar in place of the pill, or of what the card wrote there before.
  // `asTerm`: a typed term, which is kept apart from the text next to it
  onWrite: (text: string, asTerm?: boolean) => void;
  onClose: () => void;
};

/**
 * The card of a pill that is clicked (glob-portal-infomodel#122, section 2.1): what the pill
 * refers to, as the small card of a record elsewhere in the portal, and buttons to search the
 * record itself or anything with its name, and to take it out of the query. The card writes in
 * the bar and stays open, so that the choice can be switched back.
 */
export default function PillCard({ token, isValue, barRef, offset, onWrite, onClose }: PillCardProps) {
  const { typeLabel, recordUri, specific, any } = toPillChoices(token, { isValue });
  const ways = { specific, any };
  const [way, setWay] = useState<Way>('specific');
  const { data: resource, isPending } = useQuery({ ...entityResourceQueryOptions(recordUri ?? ''), enabled: recordUri !== undefined });

  function choose(chosen: Way) {
    const text = ways[chosen]?.text;
    if (text !== undefined && chosen !== way) {
      setWay(chosen);
      onWrite(text, chosen === 'any');
    }
  }

  function remove() {
    onWrite('');
    onClose();
  }

  return (
    <Popover className={`gds ${classes.popover}`} triggerRef={barRef} placement="bottom start" offset={4} crossOffset={offset}
      isOpen onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog className={classes.card} aria-label={`${typeLabel}: ${token.label}`} data-test="pill-card">
        <p className={classes.type} data-test="pill-type">{typeLabel}</p>

        {recordUri
          // The card takes every click on the page while it is open, so what the record names has
          // no card of its own here
          ? <EntityPreviewCard className={classes.record} data={toRecordCard(recordUri, token.label, resource, isPending, { plainRelations: true })}/>
          : <p className={classes.title}>{token.label}</p>}

        {any && (
          <>
            <ToggleGroup className={classes.ways} size="compact" orientation="vertical" aria-label="Search for"
              selectionMode="single" disallowEmptySelection selectedKeys={[way]}
              onSelectionChange={([chosen]) => choose(chosen as Way)}>
              <Toggle id="specific" size="compact" className={classes.way}>{specific.label}</Toggle>
              <Toggle id="any" size="compact" className={classes.way}>{any.label}</Toggle>
            </ToggleGroup>
            <p className={classes.explanation} data-test="pill-way">{ways[way]?.explanation}</p>
          </>
        )}

        <Button className={classes.remove} onPress={remove}>Remove from the search</Button>
      </Dialog>
    </Popover>
  );
}
