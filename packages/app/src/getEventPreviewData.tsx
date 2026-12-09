import {
  getEventBody,
  type Annotation,
  type EventBody,
} from '@globalise/common/annotation';
import { RelationLink } from '@globalise/object-card';
import {
  EntityIcon,
  type EntityPreviewCardData,
  IconExternalLink,
} from '@globalise/design';
import { ClassificationPreview } from './ClassificationPreview.tsx';
import { getInternalConceptUri } from './ManifestEntityPreviewModel';

export function getEventPreviewData(annotation: Annotation<EventBody>, mentionHref?: string): EntityPreviewCardData {
  const body = getEventBody(annotation);
  const category = body.classified_as.classified_as;
  const categoryUri = category && getInternalConceptUri(category.id);

  return {
    type: 'event',
    icon: <EntityIcon type="event" />,
    title: 'Event',
    copyLink: mentionHref
      ? { href: mentionHref, label: 'Copy link to this mention' }
      : undefined,
    properties: [
      {
        label: 'Event type',
        value: (
          <ClassificationPreview
            label={body.classified_as._label}
            data={getEventClassificationPreviewData(body)}
          />
        ),
      },
      ...(category ? [{
        label: 'Category',
        value: categoryUri
          ? <RelationLink node={{ id: categoryUri, type: 'Concept' }} />
          : category._label,
      }] : []),
    ],
  };
}

function getEventClassificationPreviewData(body: EventBody): EntityPreviewCardData {
  const { id, _label } = body.classified_as;
  const definition = (
    <a href={id} target="_blank" rel="noreferrer" className="manifest-preview-link">
      Event typology
      <IconExternalLink />
    </a>
  );

  return {
    type: 'classification',
    icon: <EntityIcon type="classification" />,
    title: _label,
    properties: [
      { label: 'Type', value: 'Event classification' },
      { label: 'Definition', value: definition },
    ],
  };
}
