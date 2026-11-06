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
    [1, 5, 3, 475], [2, 4, 7, 400], [3, 4, 11, 359], [4, 3, 17, 135], [5, 4, 13, 307],
    [6, 4, 1, 425], [7, 3, 9, 178], [8, 5, 5, 455], [9, 4, 15, 350],
    [10, 3, 12, 190], [11, 5, 4, 549], [12, 3, 18, 155], [13, 4, 14, 380], [14, 5, 2, 545],
    [15, 3, 16, 165], [16, 4, 8, 415], [17, 4, 6, 397], [18, 3, 10, 150],
  ],
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DRUMLINS_BLUE };
}
