import { getHighlightKeys } from './getHighlightKeys';
import {
  cidocEntityClassificationIds,
  eventCategory,
  getEventBodies,
  getEventClassCategory,
  getEntityPresentationFamilyByClassificationId,
  getEntityClassificationDefinition,
  getEntityClassificationUri,
  getEntityCategoryConceptUri,
  isCidocEntityClassificationId,
  isEventClassCategory,
  type CidocEntityClassificationId,
  type ClassifiedCategory,
} from '@globalise/common/annotation';
import {
  setHighlightCategories,
  useSelectedCanvas,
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
      icon: <EntityIcon
        type={getEntityClassificationDefinition(subcategory.id).presentationType}
        className={iconClassName}
      />,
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
  const { annotations } = useSelectedCanvas();
  const [isOpen, setIsOpen] = React.useState(false);
  const pageEventClassLabels = React.useMemo(() => {
    const labels = new Map<string, string>();
    for (const annotation of Object.values(annotations ?? {})) {
      for (const body of getEventBodies(annotation)) {
        labels.set(
          getEventClassCategory(body.classified_as.id),
          body.classified_as._label,
        );
      }
    }
    return labels;
  }, [annotations]);
  const eventQuery = useQuery({
    queryKey: ['event-highlight-categories'],
    queryFn: ({ signal }) => loadEventHighlightCategories(signal),
    // Load the categories when the menu opens, not on every viewer page load.
    enabled: isOpen,
    staleTime: Infinity,
    retry: false,
  });
  const eventCategories = React.useMemo(
    () => (eventQuery.data ?? []).map((category) => {
      const subcategories = category.subcategories?.map((subcategory) => {
        const key = subcategory.highlightKey ?? subcategory.id;
        const label = pageEventClassLabels.get(key);
        return label === undefined
          ? { ...subcategory, isHidden: true }
          : { ...subcategory, label };
      });
      return {
        ...category,
        subcategories,
        isHidden: subcategories?.every(({ isHidden }) => isHidden),
      };
    }),
    [eventQuery.data, pageEventClassLabels],
  );
  const hasEventCategories = eventCategories.length > 0;
  const categories: EntityHighlightCategory[] = [
    { id: 'entities', label: 'Entities', subcategories: entityCategories },
    {
      id: eventCategory,
      label: 'Events',
      subcategories: hasEventCategories ? eventCategories : undefined,
    },
  ];
  const eventKeys = eventCategories.flatMap(getHighlightKeys);
  const hasEventClasses = eventKeys.length > 0;
  const selectedKeys = new Set<string>(selectedCategories);
  if (hasEventClasses) {
    selectedKeys.delete(eventCategory);
  }
  if (selectedCategories.has(eventCategory)) {
    eventKeys.forEach((key) => selectedKeys.add(key));
  }

  function handleSelectedKeysChange(update: React.SetStateAction<Set<string>>) {
    const updated = typeof update === 'function'
      ? update(new Set(selectedKeys)) : new Set(update);
    const allEventsSelected = hasEventClasses
      && eventKeys.every((key) => updated.has(key));
    if (allEventsSelected) {
      updated.add(eventCategory);
    }
    const next = [...updated].filter(isHighlightKey);
    setHighlightCategories(new Set(next));
  }

  let status: React.ReactNode;
  if (eventQuery.isPending) {
    status = <p role="status">Loading event categories…</p>;
  } else if (eventQuery.isError) {
    status = <p role="status">
      Event categories unavailable. Events can still be toggled together.
    </p>;
  }

  return (
    <EntityHighlightMenu
      categories={categories}
      selectedKeys={selectedKeys}
      onSelectedKeysChange={handleSelectedKeysChange}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      triggerIcon={<IconEntities className={iconClassName} />}
      triggerClassName={TOP_BAR_BUTTON}
      triggerLabel="Annotation highlighting"
      allLabel="Show all"
      status={status}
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

function isHighlightKey(key: string): key is ClassifiedCategory {
  return isCidocEntityClassificationId(key)
    || key === eventCategory
    || isEventClassCategory(key);
}
