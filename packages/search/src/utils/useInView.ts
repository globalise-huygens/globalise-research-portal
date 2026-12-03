import { type RefObject, useEffect, useRef, useState } from 'react';

// What is almost in view counts: its request is then on its way before it is looked at
const margin = '400px';

// `scrollMargin` is the margin inside an element that scrolls, as the list of results is; without
// it, such an element cuts off what is outside it, and the margin of the window does nothing.
// Browsers that do not know it ask when the element is in view
type ObserverOptions = IntersectionObserverInit & { scrollMargin?: string };
const options: ObserverOptions = { rootMargin: margin, scrollMargin: margin };

/**
 * Whether an element has come into view, or nearly; once it has, it stays so. For what a result
 * only needs to ask the server when someone gets to it. Give `ref` to the element.
 */
export function useInView<Element extends HTMLElement>(): [RefObject<Element | null>, boolean] {
  const ref = useRef<Element>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    if (isInView || !ref.current) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => setIsInView((was) => was || entries.some((entry) => entry.isIntersecting)),
      options,
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isInView]);

  return [ref, isInView];
}
