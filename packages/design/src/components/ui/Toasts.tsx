import {
  Text,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastRegion as ToastRegion,
} from 'react-aria-components';
import { ToolButton } from './Controls';
import { Popover } from './Popover';
import { toastQueue } from './toast';

export function Toasts() {
  return (
    <ToastRegion queue={toastQueue} className="toasts">
      {({ toast }) => (
        <Toast toast={toast}>
          <Popover className="error-popover" variant="warning">
            <ToastContent>
              <Text slot="title">{toast.content}</Text>
            </ToastContent>
            <ToolButton slot="close" size="compact">Dismiss</ToolButton>
          </Popover>
        </Toast>
      )}
    </ToastRegion>
  );
}
