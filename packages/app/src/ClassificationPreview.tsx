import { EntityTag, WrappingPreviewCard, type EntityPreviewCardData } from '@globalise/design';
import { EntityCategoryPreview } from '@globalise/manifest';
import type { AriaAttributes } from 'react';

type ClassificationPreviewProps =
  | {
    label: string;
    data: EntityPreviewCardData;
    conceptUri?: never;
  }
  | {
    label: string;
    conceptUri: string;
    data?: never;
  };

export function ClassificationPreview(props: ClassificationPreviewProps) {
  const trigger = (attributes: AriaAttributes) => (
    <button {...attributes} type="button" className="manifest-preview-link">
      <EntityTag type="concept">{props.label}</EntityTag>
    </button>
  );

  if (props.conceptUri) {
    return (
      <EntityCategoryPreview
        data={{ uri: props.conceptUri }}
        label={props.label}
      >
        {trigger}
      </EntityCategoryPreview>
    );
  }

  return <WrappingPreviewCard data={props.data}>{trigger}</WrappingPreviewCard>;
}
