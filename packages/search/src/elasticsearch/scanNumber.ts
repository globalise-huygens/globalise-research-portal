/** The number of a scan in its inventory number, as an archive counts them: "647" of page 0647 */
export function toScanNumber(page: string): string {
  return page.replace(/^0+(?=.)/, '');
}
