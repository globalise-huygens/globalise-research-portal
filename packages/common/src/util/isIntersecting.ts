export function isIntersecting(
  element: Element,
  container: Element,
): boolean {
  const bounds = container.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  return rect.bottom > bounds.top && rect.top < bounds.bottom;
}
