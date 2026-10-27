# D08 · CRUD test

**Product.** AI Golf Caddie · **Author.** Noah Kallor · **Date.** 2026-10-26 ·

While completing this discovery, I realized that I had not yet created the database to store previous shot data. This limits the CRUD flow because regarding each shot the golfer takes, the only one I am able to complete right now is create because there is no memory of any history. However, the CRUD flow works fully for some of the other things that my app does such as keeping track of the user’s digital golf bag. It is easy to add, delete, update, and view the clubs that the user has selected to their profile. I used that feature for this discovery.

## Purpose

The goal was to test Create, Read, Update, and Delete (CRUD) functionality on the digital golf bag, the one feature that already supports all four operations. The bag stores the clubs a golfer owns and how far each one carries, and the club recommendations are built from it. Shots have no storage yet, so the bag stood in for them. The bag uses the same save pattern a shot log would use, so what I found here applies to that work.

| Operation | Bag flow tested |
| --- | --- |
| Create | The golfer adds a club to their bag and enters the distance it carries |
| Read | The golfer views their bag after closing and reopening the app, and the saved clubs and distances are still there |
| Update | The golfer edits the distance of a club already in their bag |
| Delete | The golfer removes a club from their bag |

For each operation I also tried a mistake or edge case, such as a blank distance, adding the same club twice, changing the club instead of the distance, closing the editor without saving, and clearing a distance. The results are in the Testing results section.

**How the tests were run.** I read the code in `src/` and ran the real logic in `src/assets/profile.js`, `recommend.js` and `auth.js` in Node.js with a stand-in for the browser's localStorage. To simulate closing and reopening the app, I kept the stand-in storage in a file and started a fresh copy of the code against it. I did not open the pages in a real browser. No application code or project files were changed.

## Testing results

Each test below was run on the club bag.

### Create

| # | What I tried | What happened |
| --- | --- | --- |
| C1 | Add a club to the bag without entering a distance (blank, spaces only) | **Pass.** Not saved. The message is "Distance is required", which matches US02 AC3. The bag stayed empty |
| C1b | Enter text ("abc") as the distance | Not saved. The message is "Enter a distance in yards" |
| C2 | Add the same club twice (7 Iron at 150, then 7 Iron at 155) | **Pass, no duplicates.** The bag held one entry, 7 Iron at 155. The second save replaced the first, and the page gave no message saying so |

### Update

| # | What I tried | What happened |
| --- | --- | --- |
| U1 | Change the distance of a club already in the bag (7 Iron, 150 to 165) | **Pass.** It saved in place and the other clubs were untouched. The next club recommendation used the new distance (165 yards in the fairway returned 7 Iron). Clearing the field on an edit was rejected with "Distance is required" and the old value was kept |
| U2 | Change the club itself instead of its distance (7 Iron to 6 Iron) | **Not supported.** There is no rename or swap operation. Saving 6 Iron added a new club and left 7 Iron in the bag, so the bag had two clubs at 165 yards. The workaround is Remove, then add the correct club and retype its distance |

### Read

| # | What I tried | What happened |
| --- | --- | --- |
| R1 | Close and reopen the app, then view the bag | **Pass.** The session, handicap (12.4) and all 10 clubs were still there, with Driver at 275 |
| R2 | Edit a club's distance (Driver to 300) and close without saving | **Pass.** The old value (275) was kept. Typing in the editor changes only the input box, and only the Save button writes. There is no warning when Cancel discards the typed value |

### Delete

| # | What I tried | What happened |
| --- | --- | --- |
| D1 | Remove a club (7 Iron) | **Pass.** The bag went from 10 clubs to 9 and the club was gone immediately. Later recommendations only used the remaining clubs (160 yards returned 8 Iron). There is no confirmation and no undo |
| D2 | Reopen the bag | **Pass.** The club was still removed after a relaunch. Removing a club that is not in the bag does nothing and shows no error |
| D3 | Clear a club's distance and save | **Rejected, as intended.** The message was "Distance is required" and the old value (140) stayed. A club cannot exist without a distance, so the only way to clear a distance is to remove the club |

## Possible Corrections from Results

These are the problems the tests found.

| # | Problem | Where | Effect | Correction necessary? | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | **No range check on distance.** 0, -50 and 9999 all saved, and 150.5 was not rounded | `saveClubDistance` in `profile.js` | A 0 or negative carry could make a club look very short and produce a wrong recommendation. The backlog only defines an error for a blank distance, so no acceptance criterion covers it | **Yes.** Invalid data produces wrong recommendations. Zero or negative numbers should not be valid | **Fixed 2026-10-26.** Zero and negative distances are now rejected with "Distance must be greater than 0 yards"; anything else is rounded to the nearest whole yard (150.5 → 151). No upper bound added — not what this finding asked for. Covered by `src/test/profile.test.js`. |
| 2 | **The club cannot be changed on an existing entry.** The club name works as the key, and the editor shows it as a fixed label | `club-setup.html`, `profile.js` | A golfer who picked the wrong club has to remove it and retype the distance. This is the gap against the "such as the distance or club used" part of the Update flow | **No.** Removing the club and adding the correct one works perfectly fine | Open |
| 3 | **No feedback when saving the same club again.** The second save silently replaces the first | `club-setup.html` | The golfer is not told that an existing club was updated | **Maybe.** Minor UX fix, such as a "Club updated" message | Open |
| 4 | **Remove has no confirmation and no undo** | `club-setup.html`, lines 126 to 134 | One mis-tap loses the club and its distance. A logged shot is harder to re-enter than a club, so this matters more for the shot log | **Maybe.** Add a confirmation or undo | Open |
| 5 | **The handicap field and the club editor save differently.** The handicap saves when the field loses focus, and a club needs an explicit Save | `club-setup.html` | Inconsistent, and nothing in the backlog says which is right | **No.** Changes should be saved regardless | Open |
| 6 | **The demo account refills its bag.** `seedDemoProfile()` runs on every load and restores the 10 sample clubs when the demo bag is empty | `profile.js` | Deleting the whole bag does not stick for the demo user. It is intended, but it hides the empty-bag state | **No.** It is intended behavior | Open |
| 7 | **The Continue button does not check that the bag has clubs** | `club-setup.html` | An empty bag still reaches the dashboard, and `recommend.html` then shows its empty-bag state | **Yes.** The empty-bag state is handled downstream, but blocking Continue is cleaner | **Fixed 2026-10-26.** Continue now checks the bag before navigating and shows "Add at least one club before continuing." instead. The empty-bag state in `recommend.html` is unchanged and still exists as a second line of defense (e.g. a signed-in golfer who never sets up a bag at all). |
| 8 | **Equal-distance tie** in `recommendClub`: 160 yards sits exactly between 8 Iron (140) and 6 Iron (180), and the first club in the list wins | `recommend.js` | Behavior is consistent but undocumented. It always picks the shorter club on a tie | **Yes.** Will need to update the recommendation logic in the future | **Fixed 2026-10-26.** The original behavior actually favored whichever club was added to the bag first, not the shorter one — the Effect column's description didn't match the code. `recommendClub` now explicitly clubs down on an exact tie (documented in a code comment: more control, easier to commit to a full swing), which is deterministic regardless of bag order. Covered by `src/test/recommend.test.js`, including the 140/160/180 example from this row. |
| 9 | **Account separation not verified.** Two accounts were used, but I did not check that one golfer's bag stays separate from another's, though the data is keyed by email | `profile.js` | If the email key is mishandled (for example, case differences), one golfer could see or overwrite another's bag | **Yes.** Need to ensure data privacy | **Verified 2026-10-26, no bug found.** `profileKey()` already lowercases the email before using it as a storage key, so two different golfers never collide and the same golfer's data stays together regardless of how they capitalize their email on a given visit. Added `src/test/profile.test.js` cases for both: two golfers' bags stay independent, and one email typed three different ways (`Casey@Example.com`, `CASEY@EXAMPLE.COM`, `casey@example.com`) resolves to one profile. Not tested: two *separately registered* accounts whose emails differ only by case — not reproducible today since there's no sign-up flow, only the one seeded demo account. |