import { isLinkedArtNode, type LinkedArtNode } from '@globalise/common';
import { ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { SourceList } from '../SourceList.tsx';
import { getPlaceEvidence } from '../place/PlaceEvidence.ts';
import { PlaceRecord } from '../place/PlaceRecord.tsx';
import { ExistenceRecord } from './ExistenceRecord.tsx';

export function PolityRecord({
  record,
  title,
}: {
  record: LinkedArtNode;
  title: string;
}) {
  const timespan = isLinkedArtNode(record.timespan) ? record.timespan : null;
  const { notes, sources } = getPlaceEvidence(timespan ?? { type: 'TimeSpan' });
  if (record.type === 'PopulationExistence') {
    return (
      <ExistenceRecord
        record={record}
        title={title}
        notes={notes}
        sources={sources}
      />
    );
  }
  return (
    <PlaceRecord record={record} title={title}>
      {(notes.length > 0 || sources.length > 0) && (
        <ObjectCardPropertyList>
          {!!notes.length && (
            <ObjectCardProperty label="Period notes" value={notes.join('; ')} />
          )}
          {!!sources.length && (
            <ObjectCardProperty
              label="Period sources"
              value={<SourceList sources={sources} showNotes />}
            />
          )}
        </ObjectCardPropertyList>
      )}
    </PlaceRecord>
  );
}
