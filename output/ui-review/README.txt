Tide & Table UI review — 2026-11-27

375-overview.png / 1024-overview.png / 1366-overview.png
  Overlapping viewport screenshots from Home through the footer, arranged in reading order.
  Native WebKit at 375 / 1024 / 1366 CSS-pixel window widths; viewport height 900.
  Images are screenshots of the implemented website, not AI mockups.

report.json
  Measured typography, section heights, card / footer alignment, image ratios, document widths,
  and smoke checks for photo enlargement, cart addition + notification, and Read More expansion.

The in-app Browser connection failed; an isolated native WebKit test window was used instead.
It used a nonpersistent data store, without the user's existing browser cookies or shopping cart.
Temporary test-cart changes were restored. No order was placed or database content changed.
Animations / transitions were disabled only in the test view for stable layout snapshots.
The window was off-screen, so a resize event triggered normal description measurement before capture.
This review covers WebKit layout and the measured UI operations, not every browser or physical device.
The current live Ocean Favorites empty state was reviewed; populated cards are covered by the existing regression suite.

Source CSS changes are in style.css, reviews.css, mystery-box.css, cart.css.
The app's JavaScript, PHP, database and six-item pagination logic were unchanged.
