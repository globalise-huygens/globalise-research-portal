import * as React from 'react';
import type { AnnotationPresentationFamily } from '@globalise/common/annotation';
import {
  Checkbox,
  EntityPreviewCard,
  type EntityPreviewCardData,
  WrappingPopoverCard,
  cn,
  ExpandCollapseIcon,
  isInsidePopoverCard,
  Popover,
  ToolButton,
  Tooltip,
} from '@globalise/design';
import { Button as AriaButton, VisuallyHidden } from 'react-aria-components';
import {
  EntityCategoryPreview, type EntityCategoryPreviewData,
} from '@globalise/object-card';
import './EntityHighlightMenu.css';
import { getHighlightKeys } from './getHighlightKeys';

export type EntityHighlightCategory = {
  id: string;
  highlightKey?: string;
  label: string;
  icon?: React.ReactNode;
  family?: AnnotationPresentationFamily | 'event';
  preview?: EntityCategoryPreviewData;
  previewCard?: EntityPreviewCardData;
  subcategories?: EntityHighlightCategory[];
  isHidden?: boolean;
};

export type EntityHighlightMenuProps = {
  categories: EntityHighlightCategory[];
  selectedKeys: Set<string>;
  onSelectedKeysChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  isOpen: boolean;
  onOpenChange: React.Dispatch<React.SetStateAction<boolean>>;
  triggerIcon?: React.ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
  allLabel?: React.ReactNode;
  className?: string;
  status?: React.ReactNode;
};

function EntityHighlightMenu({
  categories,
  selectedKeys,
  onSelectedKeysChange,
  isOpen,
  onOpenChange: setIsOpen,
  triggerIcon,
  triggerClassName,
  triggerLabel = 'Annotation highlighting',
  allLabel = 'All annotation highlights',
  className,
  status,
}: EntityHighlightMenuProps) {
  const [expandedGroups, setExpandedGroups] = React.useState(new Set<string>());
  const rootRef = React.useRef<HTMLDivElement>(null);
  const previewHintId = React.useId();
  const allHighlightKeys = React.useMemo(
    () => categories.flatMap((category) => getHighlightKeys(category)),
    [categories],
  );
  const hasAnySelection = selectedKeys.size > 0;
  const areAllHighlightsSelected =
    allHighlightKeys.length > 0 && allHighlightKeys.every((key) => selectedKeys.has(key));
  const areHighlightsPartiallySelected =
    hasAnySelection && !areAllHighlightsSelected;

  React.useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const { target } = event;
      const menu = rootRef.current;
      if (!(target instanceof Node) || !menu || menu.contains(target)) {
        return;
      }

      if (!isInsidePopoverCard(target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, setIsOpen]);

  const setAllHighlights = React.useCallback(
    (isSelected: boolean) => {
      onSelectedKeysChange(isSelected ? new Set(allHighlightKeys) : new Set());
    },
    [allHighlightKeys, onSelectedKeysChange],
  );

  const toggleCategory = React.useCallback(
    (category: EntityHighlightCategory, isSelected: boolean) => {
      const categoryHighlightKeys = getHighlightKeys(category);

      onSelectedKeysChange((current) => {
        const next = new Set(current);

        categoryHighlightKeys.forEach((key) => {
          if (isSelected) {
            next.add(key);
          } else {
            next.delete(key);
          }
        });

        return next;
      });
    },
    [onSelectedKeysChange],
  );

  const toggleExpandedGroup = React.useCallback((groupName: string) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (!next.delete(groupName)) {
        next.add(groupName);
      }
      return next;
    });
  }, []);

  function renderCategories(
    categories: EntityHighlightCategory[],
  ): React.ReactNode {
    return categories.filter((category) => !category.isHidden).map((category) => {
      const highlightKeys = getHighlightKeys(category);
      const selectedCount = highlightKeys.filter((key) =>
        selectedKeys.has(key),
      ).length;
      const isSelected =
        highlightKeys.length > 0 && selectedCount === highlightKeys.length;
      const isIndeterminate =
        selectedCount > 0 && selectedCount < highlightKeys.length;
      const isExpanded = expandedGroups.has(category.id);
      const hasPreview = Boolean(category.preview ?? category.previewCard);
      const hasSubcategories = category.subcategories
        ?.some((subcategory) => !subcategory.isHidden);
      const label = (
        <>
          {category.icon && (
            <span className="icon">
              {category.icon}
            </span>
          )}
          <span className="label-text">
            {category.label}
          </span>
        </>
      );

      function renderLabel(attributes: React.AriaAttributes = {}) {
        if (hasSubcategories) {
          return (
            <AriaButton
              aria-label={`Toggle ${category.label} subcategories`}
              aria-describedby={hasPreview ? previewHintId : undefined}
              aria-expanded={isExpanded}
              className="label expand"
              onPress={() => toggleExpandedGroup(category.id)}
            >
              {label}
              <ExpandCollapseIcon
                isExpanded={isExpanded}
                className="expand-icon"
              />
            </AriaButton>
          );
        }
        if (!hasPreview) {
          return <div className="label">{label}</div>;
        }

        return (
          <AriaButton
            {...attributes}
            aria-label={`Preview ${category.label}`}
            className="label preview-label"
          >
            {label}
          </AriaButton>
        );
      }

      let categoryLabel: React.ReactNode;
      if (category.preview) {
        categoryLabel = (
          <EntityCategoryPreview
            data={category.preview}
            label={category.label}
            opening={hasSubcategories ? 'action' : 'label'}
          >
            {renderLabel}
          </EntityCategoryPreview>
        );
      } else if (category.previewCard) {
        categoryLabel = (
          <WrappingPopoverCard
            label={`${category.label} preview`}
            content={<EntityPreviewCard data={category.previewCard} />}
            placement="beside"
            opening={hasSubcategories ? 'action' : 'label'}
            trigger={renderLabel}
          />
        );
      } else if (hasSubcategories) {
        const action = isExpanded ? 'Hide' : 'Show';
        const tooltip = `${action} ${category.label} subcategories`;
        categoryLabel = (
          <Tooltip label={tooltip}>{renderLabel()}</Tooltip>
        );
      } else {
        categoryLabel = renderLabel();
      }

      return (
        <div key={category.id} className="category">
          <div
            className={cn(
              'row',
              category.family && `annotation-${category.family}`,
            )}
            data-presentation-family={category.family}
          >
            {categoryLabel}
            <Checkbox
              aria-label={`Toggle ${category.label} annotation highlights`}
              isSelected={isSelected}
              isIndeterminate={isIndeterminate}
              onChange={(nextSelected) =>
                toggleCategory(category, nextSelected)
              }
            />
          </div>

          {isExpanded && hasSubcategories && (
            <div className="subcategories">
              {renderCategories(category.subcategories ?? [])}
            </div>
          )}
        </div>
      );
    });
  }

  return (
    <div ref={rootRef} className={cn('entity-menu', className)}>
      <VisuallyHidden id={previewHintId}>
        A preview opens on focus. Press Tab to explore it.
      </VisuallyHidden>
      <Tooltip label={triggerLabel}>
        <ToolButton
          aria-expanded={isOpen}
          aria-label={
            hasAnySelection ? `Open ${triggerLabel}` : `Enable ${triggerLabel}`
          }
          isActive={hasAnySelection}
          className={triggerClassName}
          icon={triggerIcon}
          onPress={() => {
            if (!hasAnySelection) {
              setAllHighlights(true);
              setIsOpen(true);
              return;
            }

            setIsOpen((current) => !current);
          }}
        />
      </Tooltip>

      {isOpen && (
        <Popover
          role="dialog"
          aria-label={triggerLabel}
          size="compact"
          className="surface"
        >
          <div className="content">
            <div className="all">
              <div className="all-title">{allLabel}</div>
              <Checkbox
                aria-label="Toggle all annotation highlights"
                isSelected={areAllHighlightsSelected}
                isIndeterminate={areHighlightsPartiallySelected}
                onChange={(nextSelected) => setAllHighlights(nextSelected)}
              />
            </div>

            {status}
            <div className="list">
              {renderCategories(categories)}
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}

export { EntityHighlightMenu };
