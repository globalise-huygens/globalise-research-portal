import type { EntityHighlightCategory } from './EntityHighlightMenu';

export function getHighlightKeys(category: EntityHighlightCategory): string[] {
  if (!category.subcategories?.length) {
    return [category.highlightKey ?? category.id];
  }

  const childKeys = category.subcategories.flatMap(getHighlightKeys);
  return category.highlightKey
    ? [category.highlightKey, ...childKeys] : childKeys;
}
