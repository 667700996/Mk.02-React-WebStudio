const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  // Date-only strings parse as UTC midnight; format in UTC so the day never depends on the build machine.
  timeZone: 'UTC',
});

export const formatDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return dateFormatter.format(date);
};

/** YAML turns an unquoted `2025-02-06` into a Date; normalise so posts always carry an ISO date string. */
export const toIsoDate = (value: string | Date) =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : String(value);
