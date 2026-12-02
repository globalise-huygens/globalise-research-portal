import type { FieldKind, QueryField } from './types';

export type ResolvedField = {
  name: string;
  kind?: FieldKind;
};

// Looks up fields by name or alias, regardless of case. Without a list every name is a field, as
// written and of no known kind, so the parser can be used without one.
export class FieldList {
  private readonly byName?: Map<string, QueryField>;

  constructor(fields?: readonly QueryField[]) {
    this.byName = fields && new Map(fields.flatMap((field) =>
      [field.name, ...(field.aliases ?? [])].map((name) => [name.toLowerCase(), field] as const)));
  }

  find(name: string): ResolvedField | undefined {
    return this.byName ? this.byName.get(name.toLowerCase()) : { name };
  }

  kindOf(name: string): FieldKind | undefined {
    return this.byName?.get(name.toLowerCase())?.kind;
  }
}

// Annotations at the positions of their words: they can be near other words, and follow NOT IN
export function isPositional(kind: FieldKind): boolean {
  return kind === 'object' || kind === 'property' || kind === 'category' || kind === 'concept';
}
