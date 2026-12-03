import type { ActionsServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';

import type { ActionSource } from '../../domain/actions';
type Props = {
  bridge: ActionsServices;
  source: ActionSource | import('../../state/focus').FocusTarget;
};
function useActionMusic({ bridge, source }: Props) {
  const read = useCallback(() => bridge.getActionMusic(source), [bridge, source]);
  return useSyncExternalStore(bridge.subscribeActionMusic, read);
}
/** Playback updates only these displays; the shared music service retains commands and sessions. */
export function ActionMusicProgress(props: Props & { compact: boolean }) {
  const data = useActionMusic(props);
  if (!data) return null;
  const progress = data.progress;
  return (
    <div
      className={`task-listening-progress${props.compact ? ' task-listening-compact' : ''}`}
      data-task-listening-progress=""
      hidden={!progress}
    >
      <span className="task-listening-track" data-listening-track="">
        {progress?.label ?? ''}
      </span>
      <progress
        aria-label="Track position"
        max={progress?.duration ?? 1}
        value={progress?.position ?? 0}
        hidden={progress?.finished}
      />
      <span className="task-listening-time" data-listening-time="">
        {progress?.elapsed ?? ''}
      </span>
    </div>
  );
}
export function ActionMusicButton(props: Props) {
  const data = useActionMusic(props);
  if (!data) return null;
  return (
    <button
      type="button"
      className="task-music-button"
      data-react-action-music=""
      data-play-music={data.reference}
      data-music-task={'kind' in props.source ? props.source.priorityId : props.source.itemId}
      data-music-label={data.taskText}
      data-music-playing={data.playing ? '' : undefined}
      aria-label={data.label}
      title={data.label}
    >
      {data.text}
    </button>
  );
}
