/** Keep a floating panel inside the host, with a small margin. */
export function placePopupBox(input: {
  anchorLeft: number;
  anchorTop: number;
  width: number;
  height: number;
  hostWidth: number;
  hostHeight: number;
  margin?: number;
}): { left: number; top: number } {
  const margin = input.margin ?? 4;
  let left = input.anchorLeft;
  let top = input.anchorTop;
  const maxLeft = Math.max(margin, input.hostWidth - input.width - margin);
  const maxTop = Math.max(margin, input.hostHeight - input.height - margin);
  if (left > maxLeft) left = maxLeft;
  if (left < margin) left = margin;
  if (top > maxTop) top = maxTop;
  if (top < margin) top = margin;
  return { left, top };
}
