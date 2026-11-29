Responsive layout verification — 2026-11-29
Actual WebKit geometry, widths 320, 375, 600, 601, 768, 820, 1024, 1366.
Each width covers public homepage, cart page, real login page, admin menu template and admin food form template.
The local API currently returns HTTP 503. Public menu cards use existing SQL seed rows inside the isolated test session.
Authenticated admin pages are rendered offline from the original PHP templates using layout-only variables, without bypassing live authentication or modifying accounts or database records.
No screenshots are represented as complete visual validation; the report measures element geometry, overflow and actual navigation open/close behavior.
40 cases passed: no page overflow, no visible control overflow, no runtime errors. Closed off-canvas navigation, intended decorative SVGs, clamped descriptions and scrollable input values are excluded from overflow detection.
Live database loading, checkout persistence and authenticated admin actions have not been revalidated while the database connection is unavailable.
