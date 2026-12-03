type Box = {
  left: number;
  top: number;
};

// Items of one line can differ this much in height, in pixels
const sameLine = 4;

/**
 * The item above or below another one, among items that are laid out in lines that wrap: the item
 * of the next line that starts nearest to it. Undefined at the first or the last line.
 */
export function findInNextLine(boxes: readonly Box[], from: number, direction: 'up' | 'down'): number | undefined {
  const { left, top } = boxes[from];
  const distance = (box: Box) => (direction === 'down' ? box.top - top : top - box.top);
  const further = boxes.filter((box) => distance(box) > sameLine);
  if (further.length === 0) {
    return undefined;
  }
  const nextLine = Math.min(...further.map(distance));
  return boxes
    .map((box, index) => ({ box, index }))
    .filter(({ box }) => Math.abs(distance(box) - nextLine) <= sameLine)
    .sort((a, b) => Math.abs(a.box.left - left) - Math.abs(b.box.left - left))[0].index;
}
