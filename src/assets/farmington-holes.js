/**
 * Farmington Woods, white tees: per-hole reference data (issue #91).
 *
 * Transcribed by hand from the course's scorecard, sent by the owner. REFERENCE DATA ONLY:
 * nothing in the app reads it, and the rating, stroke index and tee name are not stored in
 * Firestore (the course documents have no fields for them; owner's decision, 2026-12-09).
 * Tests check the transcription against the printed totals and against scripts/courses-data.json.
 *
 * Other tees are not entered.
 */
const FARMINGTON_WHITE = {
  id: 'farmington-woods',
  name: 'Farmington Woods',
  tee: 'White',
  rating: 70.2,
  slope: 121,
  // [hole, par, handicap (stroke index), yards]
  holes: [
    [1, 4, 10, 335], [2, 4, 4, 390], [3, 5, 8, 450], [4, 3, 16, 182], [5, 4, 14, 282],
    [6, 5, 12, 464], [7, 4, 2, 353], [8, 3, 18, 145], [9, 4, 6, 402],
    [10, 4, 9, 351], [11, 4, 7, 387], [12, 5, 1, 512], [13, 3, 15, 142], [14, 4, 11, 366],
    [15, 4, 3, 371], [16, 4, 5, 372], [17, 3, 17, 139], [18, 5, 13, 476],
  ],
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FARMINGTON_WHITE };
}
