import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Tooltip as AriaTooltip, type TooltipProps as AriaTooltipProps, TooltipTrigger } from 'react-aria-components';
import { cn } from '@globalise/design';

// As long as the tooltips of the viewer wait (`Tooltip` of the design package)
const openDelay = 350;

type HintProps = {
  // What the tooltip says; without it there is none
  label?: ReactNode;
  className?: string;
  tooltipClassName?: string;
  placement?: AriaTooltipProps['placement'];
  children: ReactNode;
};

/**
 * A tooltip in the look of the viewer for something that is not a control: a heading, a tab, a
 * word. The `Tooltip` of the design package is for a button or a link, which get the focus. This
 * one opens under the pointer alone, so what it says is also said on the page for a keyboard and
 * a screen reader: in the name or the description of what it is on.
 */
export default function Hint({ label, className, tooltipClassName, placement = 'bottom', children }: HintProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const timer = useRef<number>(undefined);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const openLater = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIsOpen(true), openDelay);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setIsOpen(false);
  };

  return (
    <span ref={triggerRef} className={className} onPointerEnter={openLater} onPointerLeave={close} onPointerDown={close}>
      {children}
      {/* The trigger of the library is for a control; here it only holds whether the tooltip is
          open, and the tooltip is told what it is on */}
      {label !== undefined && label !== '' && (
        <TooltipTrigger isOpen={isOpen}>
          <AriaTooltip triggerRef={triggerRef} placement={placement} offset={8} className={cn('tooltip', tooltipClassName)}>
            {label}
          </AriaTooltip>
        </TooltipTrigger>
      )}
    </span>
  );
}
