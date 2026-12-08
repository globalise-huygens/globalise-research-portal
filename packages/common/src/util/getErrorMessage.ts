export type ErrorMessage = {
  message: string;
};

export function getErrorMessage(e: unknown): string {
  return hasMessage(e)
    ? e.message
    : 'Unknown error';
}

function hasMessage(e: unknown): e is ErrorMessage {
  if (typeof e !== 'object' || e === null) {
    return false;
  }
  return 'message' in e && typeof e.message === 'string';
}
