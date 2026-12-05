import type { HistoryProps } from '../../state/history-view';
import { HistoryCalendar } from './HistoryCalendar';
import { HistoryFocus } from './HistoryFocus';
import { HistoryCompleted, HistoryPriorities } from './HistoryRecord';
import { HistoryHighlights } from './HistoryHighlights';
import { HistoryCheckInTimeline, HistoryWeek } from './HistoryPeriods';
import { HistoryLog } from './HistoryLog';
import { HistoryReview } from './HistoryReview';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface HistoryInitialState {
  calendarOpen?: boolean;
  calendarDate?: string;
  logOpen?: boolean;
  reviewOpen?: boolean;
}
function Region({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <div
      data-history-region={kind}
      data-react-history-region={kind}
      data-react-owned=""
      style={{ display: 'contents' }}
    >
      {children}
    </div>
  );
}
/** The dialog controller owns the selected date; React owns its complete contents. */
export function HistoryView({
  data,
  bridge,
  initial,
  navigationHost,
}: HistoryProps & { initial: HistoryInitialState; navigationHost: HTMLElement }) {
  const props = { data, bridge };
  const activePeriod = data.mode === 'check-in' ? data.checkInReturn : data.mode;
  return (
    <div className="history-modular">
      {createPortal(
        <nav className="history-mode-switch" aria-label="History view">
          {(['day', 'week'] as const).map((mode) => (
            <button
              type="button"
              aria-pressed={activePeriod === mode}
              key={mode}
              onClick={() => bridge.historyViewAction(data, { historyMode: mode })}
            >
              {mode === 'day' ? 'Day' : 'Week'}
            </button>
          ))}
        </nav>,
        navigationHost,
      )}
      <div hidden={data.mode === 'check-in'}>
        <Region kind="calendar">
          <HistoryCalendar
            {...props}
            initialOpen={initial.calendarOpen}
            initialDate={initial.calendarDate}
          />
        </Region>
        <Region kind="heading">
          {data.mode === 'day' && !data.planning && (
            <p className="history-empty" data-history-empty="" hidden={data.logged}>
              Nothing logged in HQ for this day.
            </p>
          )}
        </Region>
      </div>
      {data.mode === 'week' && <HistoryWeek {...props} />}
      {data.mode === 'check-in' && <HistoryCheckInTimeline {...props} />}
      <div hidden={data.mode !== 'day'}>
        {data.planning ? (
          <div className="history-module history-planning-module">
            <Region kind="plan">
              <HistoryFocus {...props} key={data.date} />
            </Region>
          </div>
        ) : (
          <div className="history-modules">
            <HistoryHighlights {...props} />
            <Region kind="log">
              <HistoryLog
                {...props}
                initialOpen={initial.logOpen}
                focus={
                  <Region kind="work">
                    <HistoryPriorities {...props} />
                  </Region>
                }
              />
            </Region>
            <Region kind="activity">
              <HistoryCompleted {...props} />
            </Region>
          </div>
        )}
        {data.review !== null && (
          <Region kind="review">
            <HistoryReview {...props} initialOpen={initial.reviewOpen} />
          </Region>
        )}
      </div>
    </div>
  );
}
