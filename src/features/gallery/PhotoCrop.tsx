import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { updatePhotoCropAvailability } from '../../components/media/photo-crop';
import type { PhotoCrop, PhotoFrame } from '../../state/gallery-dialog';
interface CropProps {
  crop: PhotoCrop;
  onChange(crop: PhotoCrop): void;
}
export function PhotoPreview({
  preview,
  frame,
  crop,
  onChange,
}: CropProps & { preview: string; frame: Readonly<PhotoFrame> }) {
  const drag = useRef<
    | { id: number; x: number; y: number; crop: PhotoCrop; overflowX: number; overflowY: number }
    | undefined
  >(undefined);
  return (
    <img
      className="photo-editor-preview photo-frame-image"
      data-photo-editor-preview=""
      alt="Crop preview"
      draggable={false}
      data-photo-frame={frame.shape}
      src={preview || undefined}
      hidden={!preview}
      style={{ '--photo-x': `${crop.x}%`, '--photo-y': `${crop.y}%` } as CSSProperties}
      onLoad={(event) => updatePhotoCropAvailability(event.currentTarget)}
      onError={(event) => updatePhotoCropAvailability(event.currentTarget)}
      onPointerEnter={(event) => updatePhotoCropAvailability(event.currentTarget)}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const image = event.currentTarget;
        const overflow = updatePhotoCropAvailability(image);
        if (!overflow) return;
        drag.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          crop: { ...crop },
          overflowX: overflow.x,
          overflowY: overflow.y,
        };
        image.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
        onChange({
          x:
            start.overflowX >= 1
              ? clamp(start.crop.x - ((event.clientX - start.x) / start.overflowX) * 100)
              : crop.x,
          y:
            start.overflowY >= 1
              ? clamp(start.crop.y - ((event.clientY - start.y) / start.overflowY) * 100)
              : crop.y,
        });
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.id === event.pointerId) drag.current = undefined;
      }}
    />
  );
}
export function PhotoPosition({ crop, onChange, hidden }: CropProps & { hidden: boolean }) {
  return (
    <fieldset className="photo-frame-position" data-photo-position="" hidden={hidden}>
      <legend>Drag the photo or adjust its position</legend>
      <label>
        Horizontal
        <input
          type="range"
          name="photoX"
          min={0}
          max={100}
          value={crop.x}
          onChange={(event) => onChange({ ...crop, x: event.currentTarget.valueAsNumber })}
        />
      </label>
      <label>
        Vertical
        <input
          type="range"
          name="photoY"
          min={0}
          max={100}
          value={crop.y}
          onChange={(event) => onChange({ ...crop, y: event.currentTarget.valueAsNumber })}
        />
      </label>
    </fieldset>
  );
}
