import type { LinkedArtNode } from '@globalise/common';
import {
  ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList, ObjectCardSection,
} from '@globalise/design';
import { SourceList } from './SourceList.tsx';
import { getPlaceEvidence } from './place/PlaceEvidence.ts';

export function EntityEvidenceSection({ entity }: { entity: LinkedArtNode }) {
  const { notes, sources } = getPlaceEvidence(entity);
  if (!notes.length && !sources.length) {
    return null;
  }
  return <ObjectCardSection title="Further information" collapsible>
    <div className="person-status-list">
      {!!notes.length && <ObjectCardDisclosure lazy summary={
        <span className="evidence-summary">Notes</span>
      }>
        <ObjectCardPropertyList className="person-status-details">
          <ObjectCardProperty label="Notes" value={notes.join('; ')} />
        </ObjectCardPropertyList>
      </ObjectCardDisclosure>}
      {!!sources.length && <ObjectCardDisclosure lazy summary={
        <span className="evidence-summary">Sources</span>
      }>
        <ObjectCardPropertyList className="person-status-details">
          <ObjectCardProperty label="Sources" value={
            <SourceList sources={sources} includeInternalLabels showNotes />
          } />
        </ObjectCardPropertyList>
      </ObjectCardDisclosure>}
    </div>
  </ObjectCardSection>;
}
