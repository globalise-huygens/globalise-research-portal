import {
  cidocEntityClassificationIds,
  eventCategory,
  getEntityPresentationFamilyByClassificationId,
  getEntityClassificationDefinition,
  getEntityClassificationUri,
  getEntityCategoryConceptUri,
  isCidocEntityClassificationId,
  type CidocEntityClassificationId,
  type ClassifiedCategory,
} from '@globalise/common/annotation';
import {
  setHighlightCategories,
  useHighlightCategories,
} from '@globalise/common/document';
import {
  EntityIcon,
  IconEntities,
} from '@globalise/design';
import {
  EntityHighlightMenu,
  type EntityHighlightCategory,
} from './EntityHighlightMenu';
import type { EntityCategoryPreviewData } from '@globalise/object-card';
import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadEventHighlightCategories } from './eventHighlightCategories';
import { TOP_BAR_BUTTON } from './buttonClasses';

const iconClassName = 'toolbar-icon';

type EntityHighlightCategoryConfig = {
  id: string;
  label: string;
  icon: React.ReactNode;
  subcategories?: {
    id: CidocEntityClassificationId;
    label: string;
  }[];
};

const entityCategoryConfigs = createEntityCategoryConfigs();

function createEntityCategoryConfigs(): EntityHighlightCategoryConfig[] {
  const categories = new Map<string, EntityHighlightCategoryConfig>();

  for (const id of cidocEntityClassificationIds) {
    const definition = getEntityClassificationDefinition(id);
    const group = definition.highlightGroup;
    if (!group) {
      categories.set(id, {
        id,
        label: definition.highlightLabel,
        icon: (
          <EntityIcon
            type={definition.presentationType}
            className={iconClassName}
          />
        ),
      });
      continue;
    }

    const category: EntityHighlightCategoryConfig = categories.get(group.id) ?? {
      id: group.id,
      label: group.label,
      icon: (
        <EntityIcon
          type={definition.presentationType}
          className={iconClassName}
        />
      ),
      subcategories: [],
    };
    category.subcategories?.push({ id, label: definition.highlightLabel });
    categories.set(group.id, category);
  }

  return Array.from(categories.values());
}

const entityCategories: EntityHighlightCategory[] =
  entityCategoryConfigs.map((category) => {
    const subcategories = category.subcategories?.map((subcategory) => ({
      ...subcategory,
      family: getEntityPresentationFamilyByClassificationId(subcategory.id),
      preview: {
        uri: getEntityClassificationUri(subcategory.id),
        conceptUri: getEntityCategoryConceptUri(subcategory.id),
        isAppellativeSubject: subcategory.id === 'ner:loc_adj',
      },
    }));
    const classificationId = isCidocEntityClassificationId(category.id)
      ? category.id
      : undefined;

    return {
      ...category,
      family: classificationId
        ? getEntityPresentationFamilyByClassificationId(classificationId)
        : subcategories?.[0]?.family,
      subcategories,
      preview: getCategoryPreview(category, classificationId),
    };
  });

export function ManifestEntityHighlightMenu() {
  const selectedCategories = useHighlightCategories();
  const eventQuery = useQuery({
    queryKey: ['event-highlight-categories'],
    queryFn: ({ signal }) => loadEventHighlightCategories(signal),
    staleTime: Infinity,
    retry: false,
  });
  const eventCategories: EntityHighlightCategory[] = eventQuery.data ?? [];
  const categories: EntityHighlightCategory[] = [
    { id: 'entities', label: 'Entities', subcategories: entityCategories },
    { id: eventCategory, label: 'Events', family: 'event', subcategories: eventCategories.length
      ? eventCategories
      : undefined },
  ];
  function leafKeys(category: EntityHighlightCategory): string[] {
    return category.subcategories?.length
      ? category.subcategories.flatMap(leafKeys) : [category.id];
  }
  const selectedKeys = new Set<string>(selectedCategories);
  if (eventCategories.length) {selectedKeys.delete(eventCategory);}
  if (selectedCategories.has(eventCategory)) {
    categories[1].subcategories?.flatMap(leafKeys).forEach((key) => selectedKeys.add(key));
  }
  function handleSelectedKeysChange(update: React.SetStateAction<Set<string>>) {
    const updated = typeof update === 'function' ? update(new Set(selectedKeys)) : update;
    if (eventCategories.length && categories[1].subcategories?.flatMap(leafKeys).every((key) => updated.has(key))) {
      updated.add(eventCategory);
    }
    setHighlightCategories(new Set([...updated].filter((key): key is ClassifiedCategory =>
      isCidocEntityClassificationId(key) || key === eventCategory || key.startsWith('event-class:'))));
  }

  return (
    <EntityHighlightMenu
      categories={categories}
      selectedKeys={selectedKeys}
      onSelectedKeysChange={handleSelectedKeysChange}
      triggerIcon={<IconEntities className={iconClassName} />}
      triggerClassName={TOP_BAR_BUTTON}
      triggerLabel="Annotation highlighting"
      allLabel="Show all"
      status={eventQuery.isPending ? <p role="status">Loading event classes…</p>
        : eventQuery.isError ? <p role="status">Event classes unavailable. Events can still be toggled together.</p> : undefined}
    />
  );
}

function getCategoryPreview(
  category: EntityHighlightCategoryConfig,
  classificationId?: CidocEntityClassificationId,
): EntityCategoryPreviewData | undefined {
  if (classificationId) {
    return {
      uri: getEntityClassificationUri(classificationId),
      conceptUri: getEntityCategoryConceptUri(classificationId),
    };
  }

  const subcategories = category.subcategories ?? [];
  const [firstSubcategory] = subcategories;
  if (!firstSubcategory) {
    return;
  }
  // The first subcategory's linked concept supplies the group overview.
  return {
    uri: getEntityCategoryConceptUri(firstSubcategory.id),
    classificationIds: subcategories.map(({ id }) => id),
  };
}
