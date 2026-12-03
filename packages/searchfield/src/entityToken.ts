export type EntityToken = {
  type: string;
  id: string;
  label: string;
};

const entityTokenPattern = String.raw`@\{([^|}]+)\|([^|}]+)\|([^}]+)\}`;
export const entityTokenExactRegex = new RegExp(`^${entityTokenPattern}$`);
export const entityTokenRegex = new RegExp(entityTokenPattern, 'g');

export function encodeEntityToken({ type, id, label }: EntityToken): string {
  return `@{${[type, id, label].map(encodeURIComponent).join('|')}}`;
}

export function decodeEntityToken(token: string): EntityToken | null {
  const match = entityTokenExactRegex.exec(token);
  if (!match)
  {return null;}

  try {
    return {
      type: decodeURIComponent(match[1]),
      id: decodeURIComponent(match[2]),
      label: decodeURIComponent(match[3]),
    };
  } catch {
    return null;
  }
}

export function entityTokensToLabels(text: string): string {
  return text.replace(entityTokenRegex, (token) => decodeEntityToken(token)?.label ?? token);
}
