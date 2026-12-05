import versor from 'versor';
import { GeoProjection } from 'd3-geo';
import { pointers } from 'd3-selection';
import { D3DragEvent, drag } from 'd3-drag';

type DragEvent = D3DragEvent<HTMLCanvasElement, unknown, unknown>;

// One pointer, or the middle of two fingers with the angle and the length of the line between them
type Position = [x: number, y: number] | [x: number, y: number, angle: number, distance: number];

/**
 * Dragging turns the globe. Two fingers also twist it, and zoom it as they move apart or together
 * (a pinch), between the smallest and the largest scale of `scaleExtent`.
 */
export default function handleDrag(projection: GeoProjection, scaleExtent: [number, number]) {
  let v0: [number, number, number];
  let r0: [number, number, number];
  let q0: [number, number, number, number];
  let a0 = 0;
  // Of a pinch: how far apart the fingers were when it began, and the scale of the globe then
  let d0 = 0;
  let k0 = 0;

  // Where the pointers of a gesture are: the mouse, or the fingers that are on the globe itself.
  // A finger elsewhere on the page is no part of it
  function pointersOn(event: DragEvent, element: HTMLCanvasElement): [number, number][] {
    const { targetTouches } = event.sourceEvent as Partial<TouchEvent>;
    return pointers(targetTouches ?? event, element);
  }

  function position(event: DragEvent, element: HTMLCanvasElement): Position {
    const pts = pointersOn(event, element);
    if (pts.length === 1) {
      return pts[0];
    }

    const [p0, p1] = pts;
    const x = (p0[0] + p1[0]) / 2;
    const y = (p0[1] + p1[1]) / 2;
    const angle = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const distance = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);

    return [x, y, angle, distance];
  }

  function dragStarted(this: HTMLCanvasElement, event: DragEvent) {
    const p = position(event, this);
    r0 = projection.rotate();
     
    v0 = versor.cartesian(projection.invert!([p[0], p[1]])!);
    q0 = versor(r0);

    if (p.length === 4) {
      a0 = p[2];
      d0 = p[3];
      k0 = projection.scale();
    }
  }

  function dragged(this: HTMLCanvasElement, event: DragEvent) {
    const p = position(event, this);
    if (p.length === 4 && d0 > 0) {
      // The scale first: the turn then keeps the place between the fingers between them
      const [smallest, largest] = scaleExtent;
      projection.scale(Math.max(smallest, Math.min(largest, k0 * p[3] / d0)));
    }

    const v1 = versor.cartesian(projection.rotate(r0).invert!([p[0], p[1]])!);
    const delta = versor.delta(v0, v1);

    let q1 = versor.multiply(q0, delta);
    if (p.length === 4) {
      const d = (p[2] - a0) / 2;
      const s = -Math.sin(d);
      const c = Math.sign(Math.cos(d));
      q1 = versor.multiply([Math.sqrt(1 - s * s), 0, 0, c * s], q1);
    }

    projection.rotate(versor.rotation(q1));
  }

  // One of two fingers is lifted: the other goes on from where it is, not from between the two
  function dragEnded(this: HTMLCanvasElement, event: DragEvent) {
    if (pointersOn(event, this).length > 0) {
      dragStarted.call(this, event);
    }
  }

  return drag<HTMLCanvasElement, unknown>()
    .on('start', dragStarted)
    .on('drag', dragged)
    .on('end', dragEnded);
}
