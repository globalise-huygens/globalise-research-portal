import { type RefObject, useEffect, useRef, useState } from 'react';

// What is almost in view counts: its request is then on its way before it is looked at
const margin = '300px';

/**
 * Whether an element has come into view; once it has, it stays so. For what a result only needs
 * to ask the server when someone gets to it. Give `ref` to the element.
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
      { rootMargin: margin },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isInView]);

  return [ref, isInView];
}
