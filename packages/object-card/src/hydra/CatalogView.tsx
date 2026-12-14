import { Virtuoso } from 'react-virtuoso';
import { Link } from 'react-aria-components';
import {
  CardArticle,
  PageLoading,
  IconEntityDocument,
  IconConcept,
  ReferencePanelItem,
  ReferencePanelList,
} from '@globalise/design';
import {
  getLinkedArtEntityType,
  getPresentationFamily,
  type LinkedArtEntityType,
} from '@globalise/common';
import { EntityTypeBadge, getEntityTypeIcon } from '../linkedart';
import {
  getPageNumber,
  HydraCollection,
  HydraMember,
  isCollectionMember,
} from './HydraModel.ts';
import { useCollection } from './HydraSlice.ts';
import { toHydraHref } from './toHydraHref.ts';
import { Pagination } from './Pagination.tsx';
import './CollectionPage.css';

export function CatalogView() {
  const { collection, isReady, error } = useCollection();

  if (error) {
    return <div>Error: {error}</div>;
  }
  if (!isReady || !collection) {
    return <PageLoading label="Loading catalogue…"/>;
  }

  const { title, totalItems, member, view } = collection;

  const memberType = getCatalogEntityType(collection['@id']);
  if (member.length > 0 && member.some(isCollectionMember)) {
    return <SchemaCatalog members={member}/>;
  }

  const shownItems = getShownItemsRange(collection);

  return (
    <section className='collection-page'>
      <header className='collection-header'>
        <h2>{memberType === 'organization' ? 'Organisation collection' : title ?? 'Collection'}</h2>
        {!!totalItems && (
          <span className='collection-total'>
            {shownItems
              ? `${shownItems} of ${totalItems.toLocaleString()} items`
              : `${totalItems.toLocaleString()} items`}
          </span>
        )}
        <Pagination view={view}/>
      </header>
      <Virtuoso
        className='collection-list'
        data={member}
        components={{ List: ReferencePanelList }}
        itemContent={(index, item) => (
          <PageItem key={index} member={item} type={memberType}/>
        )}
      />
    </section>
  );
}

function getShownItemsRange(collection: HydraCollection): string | null {
  const { totalItems, member, view } = collection;
  if (!totalItems || !view) {
    return null;
  }
  const current = getPageNumber(view['@id']);
  const last = getPageNumber(view.last);
  if (!current || !last) {
    return null;
  }
  const pageSize = Math.ceil(totalItems / last);
  const start = (current - 1) * pageSize + 1;
  const end = start + member.length - 1;
  return `${start.toLocaleString()}-${end.toLocaleString()}`;
}

type PageItemProps = {
  member: HydraMember;
  type: LinkedArtEntityType;
};

function PageItem({ member, type }: PageItemProps) {
  const uri = member['@id'];
  const href = toHydraHref(member);

  return (
    <ReferencePanelItem
      title={
        <Link href={href} className='collection-item-link'>
          {member.title ?? uri}
        </Link>
      }
      metadata={<EntityTypeBadge type={type}/>}
      href={href}
      hrefLabel='Open'
      uri={uri}
    />
  );
}

function getCatalogEntityType(uri: string): LinkedArtEntityType {
  const type = getLinkedArtEntityType(uri);
  return type === 'unknown' && uri.includes('/group:')
    ? 'organization'
    : type;
}

const catalogEntityTypes: LinkedArtEntityType[] = [
  'person',
  'place',
  'organization',
  'polity',
  'ship',
  'conversion',
];

const catalogDestinations: Partial<Record<LinkedArtEntityType, { title: string; href: string }>> = {
  person: { title: 'Persons', href: '/search?tab=persons' },
  place: { title: 'Places', href: '/search?tab=places' },
  organization: { title: 'Organisations', href: '/search?tab=organisations' },
  polity: { title: 'Polities and rulers', href: '/search?tab=polities' },
  ship: { title: 'Ships', href: '/search?tab=ships' },
  conversion: { title: 'Conversions', href: '/search?tab=conversions' },
};

function SchemaCatalog({
  members,
}: {
  members: HydraMember[];
}) {
  const schemas = members.map((member) => ({
    member,
    type: getCatalogEntityType(member['@id']),
  }));
  const entities = schemas.filter(({ member, type }) =>
    catalogEntityTypes.includes(type) || member['@id'].includes('/document:index/'),
  );

  return (
    <main className='catalog-overview'>
      <header className='catalog-overview-header'>
        <h1>Browse by type</h1>
      </header>
      <SchemaGroup schemas={entities}/>
    </main>
  );
}

function SchemaGroup({
  schemas,
}: {
  schemas: { member: HydraMember; type: LinkedArtEntityType }[];
}) {
  return (
    <section className='catalog-schema-group' aria-label='Dataset types'>
      <div className='catalog-schema-grid'>
        {schemas.map(({ member, type }) => {
          const destination = member['@id'].includes('/document:index/')
            ? { title: 'Documents', href: '/search' }
            : catalogDestinations[type];
          const schemaTitle = destination?.title ?? member.title ?? member['@id'];
          const actionIcon = member['@id'].includes('/document:index/')
            ? <IconEntityDocument aria-hidden="true" />
            : getEntityTypeIcon(type);
          const family = getPresentationFamily(type);

          return (
            <CardArticle
              key={member['@id']}
              href={destination?.href ?? toHydraHref(member)}
              actionText='Browse'
              actionIcon={actionIcon}
              title={schemaTitle}
              className={[
                'catalog-schema-tile',
                family && `annotation-${family}`,
              ].filter(Boolean).join(' ')}
            />
          );
        })}
        <CardArticle
          href='/search?tab=concepts'
          actionText='Browse'
          actionIcon={<IconConcept aria-hidden="true" />}
          title='Thesaurus'
          className='catalog-schema-tile'
        />
      </div>
    </section>
  );
}
