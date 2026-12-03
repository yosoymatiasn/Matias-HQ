export function updatePhotoCropAvailability(image: HTMLImageElement) {
  let overflow: { x: number; y: number } | undefined;
  if (image.dataset.photoFrame !== 'original' && image.naturalWidth && image.naturalHeight) {
    const { width, height } = image.getBoundingClientRect();
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const x = image.naturalWidth * scale - width;
    const y = image.naturalHeight * scale - height;
    if (width && height && (x >= 1 || y >= 1)) overflow = { x, y };
  }
  image.toggleAttribute('data-photo-crop-available', Boolean(overflow));
  return overflow;
}
