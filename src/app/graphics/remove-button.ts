/** Touch target for the drawing remove control. */
export const REMOVE_SIZE_PX = 44;
/** Gap between the label and the remove control. */
export const REMOVE_GAP_PX = 8;

export interface RemoveButtonPlace {
  /** Right edge of the label pill or its text, in host pixels. */
  labelRight: number;
  /** Vertical centre of the label, in host pixels. */
  labelCenterY: number;
  minLeft: number;
  maxRight: number;
  minTop: number;
  maxBottom: number;
}

/**
 * Place the remove control to the right of the label.
 * If the preferred spot would pass maxRight, shift left only as far as the
 * bound, and never left of minLeft.
 */
export function removeButtonBox(place: RemoveButtonPlace): { left: number; top: number } {
  const size = REMOVE_SIZE_PX;
  let left = place.labelRight + REMOVE_GAP_PX;
  const maxLeft = place.maxRight - size;
  if (left > maxLeft) left = maxLeft;
  if (left < place.minLeft) left = place.minLeft;

  let top = place.labelCenterY - size / 2;
  if (top < place.minTop) top = place.minTop;
  if (top + size > place.maxBottom) top = place.maxBottom - size;
  if (top < place.minTop) top = place.minTop;
  return { left, top };
}
