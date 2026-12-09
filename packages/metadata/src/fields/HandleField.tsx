import {
  isClassifiedAs,
  findByPath,
  label as labelOf,
  url as urlOf,
  useMetadataNodes,
} from '@globalise/common';
import { IconExternalLink } from '@globalise/design';
import { EmptyPair, Pair } from '../common';
import type { FieldProps } from './FieldProps';

const webPage = 'http://vocab.getty.edu/aat/300264578';

export function HandleField({
  url,
  label = 'Permanent link',
  fallback,
  path = ['subject_of', 'digitally_carried_by'],
}: FieldProps) {
  const webPages = useMetadataNodes(url, path)
    .filter((object) => isClassifiedAs(object, webPage));
  const [object] = webPages;
  const href = object && urlOf(findByPath(object, ['access_point'])[0]);
  if (!href) {
    return <EmptyPair label={label} fallback={fallback}/>;
  }
  return (
    <Pair label={label}>
      <a
        className="metadata-link"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {labelOf(object)}
        &nbsp;
        <IconExternalLink className="icon" aria-hidden="true"/>
      </a>
    </Pair>
  );
}
