import type { HistoryProps } from '../../state/history-view';
import { HistoryCalendar } from './HistoryCalendar';
import { HistoryFocus } from './HistoryFocus';
import { HistoryHeading, HistoryWork } from './HistoryRecord';
import { HistoryLog } from './HistoryLog';
import { HistoryReview } from './HistoryReview';
import type { ReactNode } from 'react';

export interface HistoryInitialState {
  calendarOpen?: boolean;
  calendarDate?: string;
  logOpen?: boolean;
  logType?: 'number' | 'check';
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
}: HistoryProps & { initial: HistoryInitialState }) {
  const work = data.activity.length > 0 || data.priorities.length > 0 || Boolean(data.legacyFocus);
  const props = { data, bridge };
  return (
    <>
      <Region kind="calendar">
        <HistoryCalendar
          {...props}
          initialOpen={initial.calendarOpen}
          initialDate={initial.calendarDate}
        />
      </Region>
      <Region kind="heading">
        <HistoryHeading data={data} />
      </Region>
      {data.planning ? (
        <Region kind="plan">
          <HistoryFocus {...props} key={data.date} />
        </Region>
      ) : (
        <div className={'history-body' + (work ? ' history-body-split' : '')}>
          {work && (
            <div className="history-work">
              <Region kind="work">
                <HistoryWork {...props} />
              </Region>
            </div>
          )}
          <Region kind="log">
            <HistoryLog {...props} initialOpen={initial.logOpen} initialType={initial.logType} />
          </Region>
        </div>
      )}
      {data.review !== null && (
        <Region kind="review">
          <HistoryReview {...props} initialOpen={initial.reviewOpen} />
        </Region>
      )}
    </>
  );
}
