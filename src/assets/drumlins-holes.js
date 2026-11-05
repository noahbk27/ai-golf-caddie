/**
 * Drumlins Country Club (Syracuse, NY), blue tees: per-hole reference data (issue #24).
 *
 * Transcribed by hand from the club's printed scorecard. REFERENCE DATA ONLY:
 * nothing in the app reads it yet, and it is not stored in Firestore (the
 * course documents have no per-hole fields). Tests check the transcription
 * against the scorecard totals.
 *
 * No GPS coordinates: they were not taken from the layout image. Other tees
 * are not entered.
 */
const DRUMLINS_BLUE = {
  id: 'drumlins',
  name: 'Drumlins Country Club',
  tee: 'Blue',
  rating: 67.8,
  slope: 116,
  // [hole, par, handicap (stroke index), yards]
  holes: [
    [1, 5, 5, 467], [2, 5, 7, 514], [3, 4, 17, 336], [4, 4, 1, 413], [5, 4, 3, 408],
    [6, 3, 9, 177], [7, 4, 15, 360], [8, 3, 11, 205], [9, 4, 13, 333],
    [10, 4, 8, 416], [11, 4, 4, 325], [12, 3, 12, 180], [13, 5, 10, 470], [14, 4, 16, 345],
    [15, 4, 2, 404], [16, 3, 14, 171], [17, 4, 18, 314], [18, 4, 6, 375],
  ],
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DRUMLINS_BLUE };
}
