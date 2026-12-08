import { UNSTABLE_ToastQueue as ToastQueue } from 'react-aria-components';

export const toastQueue = new ToastQueue<string>();

export function toast(message: string) {
  toastQueue.add(message);
}
