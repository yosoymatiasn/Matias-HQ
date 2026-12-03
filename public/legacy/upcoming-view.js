// The view consumes shared occurrence selectors; it never owns a second task/event store.
const upcomingViewSnapshots = new Map();
function upcomingViewTarget(host) {
  return Object.freeze({
    ownerId: host.dataset.owner,
    cardId: host.dataset.card,
    ...JSON.parse(host.dataset.upcomingContext),
    restoreId: state.restoreId,
  });
}
function currentUpcomingConfig(target) {
  if (target.restoreId !== state.restoreId) return;
  if (target.fixed) return state.dashboard.upcoming ?? defaultUpcomingSettings(DASHBOARD_PORTAL_ID);
  const card = portalById(target.ownerId)?.cards.find((card) => card.id === target.cardId);
  return card?.type === 'upcoming'
    ? (card.upcoming ?? defaultUpcomingSettings(target.ownerId))
    : undefined;
}
function readUpcomingView(target) {
  const config = currentUpcomingConfig(target);
  if (!config) return null;
  // The retained board clock decides when to refresh; repeated snapshot reads use one instant.
  const now = new Date(target.now),
    today = day(now),
    sections = [];
  for (const kind of ['tasks', 'routines']) {
    if (!config.kinds.includes(kind)) continue;
    const entries = upcomingTaskEntries(upcomingTaskScopes(config), today, config.days, {
      now,
      hideFocused: target.hideFocused,
      currentDailyOnly: target.currentDailyOnly,
      routines: kind === 'routines',
    });
    const rows = entries.map(({ item, list, date }) => ({
      source: {
        type: list.type,
        areaId: list.areaId,
        cardId: list.cardId,
        itemId: item.id,
        taskKey: item.taskKey,
        restoreId: state.restoreId,
      },
      upcoming: { date, today, now: target.now, name: list.name, href: list.href },
    }));
    if (rows.length) sections.push({ kind, label: upcomingKinds[kind], rows });
  }
  if (config.kinds.includes('birthdays')) {
    const rows = upcomingBirthdayEntries(today, config.days).map(({ person, date }) => ({
      id: person.id,
      name: person.name,
      href: personURL(person.id),
      date,
      label: date === today ? 'Today' : shortTaskDate(date),
    }));
    if (rows.length) sections.push({ kind: 'birthdays', rows });
  }
  if (config.kinds.includes('nyc')) {
    const categories = upcomingNycCategories(config);
    const entries = nycEntries().filter(
      (entry) => !categories.length || categories.includes(entry.section),
    );
    const rows = nycOccurrences(entries, now, config.days).map((event) =>
      nycUpcomingView(event, {
        showEndTime: true,
        showDate: true,
        quietCalendar: true,
      }),
    );
    if (rows.length) sections.push({ kind: 'nyc', label: upcomingKinds.nyc, rows });
  }
  return cacheActionRowProjection(upcomingViewSnapshots, JSON.stringify(target), {
    days: config.days,
    sections,
  });
}
function upcomingBodyContents(config, context, openSections) {
  return (
    (context.fixed ? dashboardUpcomingHead() : '') +
    (renderUpcomingSections(config, { ...context, now: new Date(context.now), openSections }) ||
      `<p class="empty">Nothing in the next ${config.days} days.</p>`)
  );
}
function upcomingBodyMarkup(ownerId, card, context) {
  const options = { ...context, now: (context.now ?? new Date()).toISOString() };
  const config = card.upcoming ?? defaultUpcomingSettings(ownerId);
  return `<div data-upcoming-body data-owner="${esc(ownerId)}" data-card="${esc(card.id)}"
    data-upcoming-context="${esc(JSON.stringify(options))}" style="display: contents">${upcomingBodyContents(config, options)}</div>`;
}
function restoreUpcomingView(host, target, openSections) {
  const config = currentUpcomingConfig(target);
  host.innerHTML = config ? upcomingBodyContents(config, target, openSections) : '';
}
