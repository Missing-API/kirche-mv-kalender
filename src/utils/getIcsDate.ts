/**
 * Converts a date to the number array expected by the ics package, in UTC.
 *
 * kirche-mv.de delivers real UTC times. Using UTC getters keeps the result
 * independent of the time zone of the server (Vercel: UTC, laptop: Berlin).
 */
export const getIcsDate = (input: any): number[] => {
  const myDate = new Date(input);
  return [
    myDate.getUTCFullYear(),
    myDate.getUTCMonth() + 1,
    myDate.getUTCDate(),
    myDate.getUTCHours(),
    myDate.getUTCMinutes(),
  ];
};
