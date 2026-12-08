import { formatRecordedDate, getRecordedDates, getTimespan, isLinkedArtNode, type LinkedArtNode, type RecordedDates, type Timespan } from '@globalise/common';

export function formatTimespan(
  timespan: Timespan,
  event = false,
  format = formatRecordedDate,
): string[] {
  const options = { abbreviateYear: true, format };
  if (event) {
    const date = formatDateRange(
      timespan.beginOfTheBegin ?? timespan.beginOfTheEnd,
      timespan.endOfTheEnd ?? timespan.endOfTheBegin,
      options,
    );
    return date ? [date] : [];
  }
  if (timespan.endOfTheBegin || timespan.beginOfTheEnd) {
    return [
      `Start: ${formatDateRange(timespan.beginOfTheBegin, timespan.endOfTheBegin, options) ?? 'not recorded'}`,
      `End: ${formatDateRange(timespan.beginOfTheEnd, timespan.endOfTheEnd, options) ?? 'not recorded'}`,
    ];
  }
  if (timespan.label) {
    return [formatRecordedDate(timespan.label)];
  }
  const dates = [...new Set([timespan.beginOfTheBegin, timespan.endOfTheEnd]
    .filter((date): date is string => !!date).map(formatRecordedDate))];
  return [dates.map(format).join(' – ')];
}

export function formatTimespanSummary(timespan: Timespan): string[] {
  return [
    `Start: ${formatDateRange(timespan.beginOfTheBegin, timespan.endOfTheBegin) ?? 'not recorded'}`,
    `End: ${formatDateRange(timespan.beginOfTheEnd, timespan.endOfTheEnd) ?? 'not recorded'}`,
  ];
}

export function formatTimespanBoundaries(timespan: Timespan): string[] {
  return [
    ['Earliest start', timespan.beginOfTheBegin],
    ['Latest start', timespan.endOfTheBegin],
    ['Earliest end', timespan.beginOfTheEnd],
    ['Latest end', timespan.endOfTheEnd],
  ].map(([label, date]) => `${label}: ${date ? formatRecordedDate(date) : 'not recorded'}`);
}

export function formatDateRange(
  earliest?: string,
  latest?: string,
  {
    abbreviateYear = false,
    format = formatRecordedDate,
  } = {},
): string | undefined {
  const start = earliest && formatRecordedDate(earliest);
  const end = latest && formatRecordedDate(latest);
  if (!start) {
    return end ? `on or before ${format(end)}` : undefined;
  }
  if (!end) {
    return `on or after ${format(start)}`;
  }
  if (start === end) {
    return format(start);
  }
  const year = /^(\d{4})-01-01$/.exec(start)?.[1];
  if (abbreviateYear && year && end === `${year}-12-31`) {
    return year;
  }
  return `between ${format(start)} and ${format(end)}`;
}

export function getAdditionalDates(
  entity: LinkedArtNode,
  timespan: Timespan | null,
): RecordedDates | null {
  const dates = getRecordedDates(entity);
  if (!timespan || !dates) {
    return dates;
  }
  const nested = isLinkedArtNode(entity.timespan) ? entity.timespan : null;
  if (!nested) {
    return null;
  }
  if (!getTimespan(nested)) {
    return dates;
  }
  if (dates.dates.length) {
    return { starts: [], ends: [], dates: dates.dates };
  }
  return null;
}
