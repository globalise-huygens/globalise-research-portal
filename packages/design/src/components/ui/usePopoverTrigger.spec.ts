import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  usePopoverCardState,
  type PopoverCardState,
} from './usePopoverCardState';
import {
  resolvePopoverAction,
  type PopoverCardOpening,
  type PopoverTriggerInput,
} from './usePopoverTrigger';

const openings: PopoverCardOpening[] = ['link', 'label', 'action'];

function resolve(
  opening: PopoverCardOpening,
  type: PopoverTriggerInput['type'],
  pointer: PopoverTriggerInput['pointer'],
) {
  return resolvePopoverAction(opening, { type, pointer });
}

describe('resolvePopoverAction', () => {
  describe('every opening', () => {
    it('opens after a delay when the mouse enters, and closes after a delay when it leaves', () => {
      for (const opening of openings) {
        expect(resolve(opening, 'enter', 'mouse')).toEqual({ type: 'open-delayed' });
        expect(resolve(opening, 'leave', 'mouse')).toEqual({ type: 'close-delayed' });
      }
    });

    it('ignores touch entering and leaving', () => {
      for (const opening of openings) {
        expect(resolve(opening, 'enter', 'touch')).toEqual({ type: 'none' });
        expect(resolve(opening, 'leave', 'touch')).toEqual({ type: 'none' });
      }
    });

    it('opens on keyboard focus and closes after a delay on blur', () => {
      for (const opening of openings) {
        expect(resolve(opening, 'focus', 'keyboard')).toEqual({ type: 'open' });
        expect(resolve(opening, 'blur', 'mouse')).toEqual({ type: 'close-delayed' });
      }
    });
  });

  describe('link', () => {
    it('opens on a tap instead of following the link', () => {
      expect(resolve('link', 'press', 'touch')).toEqual({ type: 'open', preventDefault: true });
    });

    it('leaves clicks and keyboard presses to the link', () => {
      expect(resolve('link', 'press', 'mouse')).toEqual({ type: 'none' });
      expect(resolve('link', 'press', 'keyboard')).toEqual({ type: 'none' });
    });
  });

  describe('label', () => {
    it('opens on clicks and keyboard presses', () => {
      expect(resolve('label', 'press', 'mouse')).toEqual({ type: 'open' });
      expect(resolve('label', 'press', 'keyboard')).toEqual({ type: 'open' });
    });

    it('opens on a tap instead of activating the label', () => {
      expect(resolve('label', 'press', 'touch')).toEqual({ type: 'open', preventDefault: true });
    });
  });

  describe('action', () => {
    it('leaves every press to the action', () => {
      expect(resolve('action', 'press', 'mouse')).toEqual({ type: 'none' });
      expect(resolve('action', 'press', 'keyboard')).toEqual({ type: 'none' });
      expect(resolve('action', 'press', 'touch')).toEqual({ type: 'none' });
    });

    it('does not open when a tap focuses it', () => {
      expect(resolve('action', 'focus', 'touch')).toEqual({ type: 'none' });
    });
  });
});


describe('popover closing after pointer leave', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { focus: 'mouse trigger', hovered: false, closes: true },
    { focus: 'keyboard trigger', hovered: false, closes: false },
    { focus: 'popup', hovered: false, closes: false },
    { focus: 'outside', hovered: false, closes: true },
    { focus: 'outside', hovered: true, closes: false },
  ])('$focus, hovered=$hovered: closes=$closes', ({
    focus, hovered, closes,
  }) => {
    const { state, onOpenChange } = renderPopoverState(focus);
    state.keepOpen();
    onOpenChange.mockClear();
    state.setCardHovered(hovered);
    state.scheduleClose();

    vi.advanceTimersByTime(199);
    expect(onOpenChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    if (closes) {
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    } else {
      expect(onOpenChange).not.toHaveBeenCalled();
    }
  });

  it('keeps mouse focus open for the default link behavior', () => {
    const { state, onOpenChange } = renderPopoverState(
      'mouse trigger', false,
    );
    state.keepOpen();
    onOpenChange.mockClear();
    state.scheduleClose();
    vi.advanceTimersByTime(200);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

function renderPopoverState(
  focus: string,
  focusRequiresFocusVisible = true,
) {
  vi.useFakeTimers();
  class FocusedElement {
    matches(selector: string) {
      return selector === ':focus-visible' && focus === 'keyboard trigger';
    }
  }
  const focused = new FocusedElement();
  vi.stubGlobal('Element', FocusedElement);
  vi.stubGlobal('document', { activeElement: focused });
  const trigger = {
    contains: (element: unknown) => element === focused
      && focus.endsWith('trigger'),
  } as unknown as Element;
  const popup = {
    contains: (element: unknown) => element === focused && focus === 'popup',
  } as unknown as HTMLElement;
  const onOpenChange = vi.fn();
  let state: PopoverCardState | undefined;

  function Harness() {
    state = usePopoverCardState(trigger, {
      hasContent: true,
      onOpenChange,
      focusRequiresFocusVisible,
    });
    if (state.popupElement !== popup) {
      state.setPopupElement(popup);
    }
    return null;
  }

  renderToStaticMarkup(createElement(Harness));
  if (!state) {
    throw new Error('Popover state was not rendered');
  }
  return { state, onOpenChange };
}
