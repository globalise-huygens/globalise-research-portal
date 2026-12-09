import { UNSTABLE_ToastQueue as ToastQueue } from 'react-aria-components';

export const toastQueue = new ToastQueue<string>();

export function toast(message: string) {
  const isDuplicateMessage = toastQueue.visibleToasts
    .some(({ content }) => content === message);
  if (isDuplicateMessage) {
    return;
  }
  toastQueue.add(message);
}
