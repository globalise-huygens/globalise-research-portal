const pageLength = 4;

/** The number of a scan in its inventory number, as an archive counts them: "647" of page 0647 */
export function toScanNumber(page: string): string {
  return page.replace(/^0+(?=.)/, '');
}

/** The page of a scan, as its address has it: "0647" of scan 647 */
export function toPage(scanNumber: string): string {
  return scanNumber.padStart(pageLength, '0');
}
