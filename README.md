# RosterFern

**Two volunteers call out on Saturday. Cover their shifts without redrawing the weekend.**

[Try the planner](https://cobalt-otter.github.io/rosterfern/) · [Offline HTML](https://github.com/cobalt-otter/rosterfern/releases/latest/download/rosterfern-0.1.0.html) · [Complete kit](https://github.com/cobalt-otter/rosterfern/releases/latest/download/rosterfern-0.1.0-offline.zip) · [简体中文](README.zh-CN.md) · [MIT](LICENSE)

RosterFern plans volunteer shifts for small community events. Preview a chain of replacements alongside the original roster. Pin a person in place, check which roles remain open, then print individual schedules or hand out calendar files.

Open the downloaded HTML or the [portable file](portable/rosterfern.html) in a modern browser. It works from disk with JavaScript and Web Workers enabled. There is no account, server or installation step. The board starts with a fictional weekend market.

[![The weekend roster shows two morning conflicts and 78 of 80 seats covered](docs/board.png)](https://cobalt-otter.github.io/rosterfern/)

## Try the two call-outs

On Saturday at 09:00, Aster cannot lead screen printing and Echo cannot run sound. All 80 seats are assigned. Only 78 have valid cover.

1. Choose **Preview repair**. The board and side panel show four changes. Briar can teach screen printing but is already on Welcome. Clover can take Welcome if Dove takes the map desk. Flint can cover sound directly.
2. To see what happens when one move is off limits, choose **Pin current & retry** under Welcome. This immediately locks Briar there and recalculates. One gap remains. Cancel the preview and **Undo** the pin.
3. Preview again and choose **Apply plan**. Coverage reaches 80 of 80. **Changes** lists each seat, time, venue and the two names. Undo and redo work across the whole operation.
4. Open **People**, search for Briar and print the personal handout or download a UTC calendar. Only the current applied shifts are included.

![Preview showing Aster to Briar, Briar to Clover, Clover to Dove and Echo to Flint](docs/repair.png)

**Files** also offers **Two unavoidable gaps** and **Build a busy weekend**. In the first, Clover is pinned to the map desk and Flint is also away. In the second, use **Build from scratch** to fill a 92-seat board with four existing pins. Every example can be reset through Files. All 24 volunteers, four venues and twelve roles are fictional.

## Put together an event

- Choose **Files → New event** and use the pencil beside the title to set the name, fixed UTC offset and travel buffer. Add volunteers under **People**. Give each one skills, optional preferred roles, a total minute limit and availability windows. Leave availability empty to exclude someone from assignments.
- Add shifts with a venue, required role, start, end and seat count. Match the skill spelling exactly. Select a role on the board to edit the shift. Select a name or open seat to review every candidate and the reasons someone cannot cover it. A locked seat can hold an assignment or a deliberate vacancy. Unlock and save before replacing its occupant.
- **Record absence** leaves the current roster in place. Remove or adjust absences in the volunteer editor. Edits that invalidate existing assignments flag them for review. Filters affect the view only. **Issues** includes every day. The coverage count is always event-wide.
- Use **Build from scratch** to reconsider all unlocked assignments, or **Preview repair** to favor the existing plan. A preview does not modify assignments. Manual edits invalidate the proposal. Review gaps, conflicting pins and travel before distributing shifts.

## What a plan means

Hard checks include a matching skill, full availability, no overlap with absence or another assignment, enough travel time between different venues and the event-wide work limit. Pins are preserved even if they conflict. Their minutes still count. A conflicting seat is excluded from the covered total. A person over their limit has every affected seat flagged.

The solver minimizes open seats, then changed seat occupants in repair mode, then the sum of squared assigned minutes, then minutes outside nonempty role preferences. Replacing one person in one seat costs one change. A longer shift counts as one seat for coverage. Workload balancing uses raw minutes, without weighting personal limits. It has no hiring, employment, ranking by personal attributes or demographic decision features.

A small candidate space is searched exhaustively. Larger events use two greedy starts, bounded displacement chains and single-seat improvements. The result is deterministic for a given input order. **A bounded plan may miss a feasible or better arrangement.** An open seat can reflect the search limit. See [formats and solver details](docs/format.md) for limits and rules. There is no automatic break, staffing ratio, consent or multi-event check. A coordinator should confirm changes with volunteers.

## Files, time and privacy

**Save JSON before closing the tab.** The app keeps the event, proposals and up to 40 undo steps in memory. It attempts to warn about unsaved edits, but mobile browsers can discard tabs. A download request clears the warning, so verify the file was saved. Only the interface language may be remembered. Changing language preserves entered text. Reload a sample through Files to use translated example roles and venues.

[Example JSON](examples/weekend.json) and [example CSV](examples/weekend.csv) are full snapshots, including absences and availability. Both can be reopened. Import validates before confirmation. The app does not merge files. Keep private copies local and share individual handouts instead of the complete roster. CSV quotes fields and prefixes spreadsheet formula triggers. Use JSON for an exact backup, since spreadsheet software can reinterpret dates or remove escaping. [Format reference](docs/format.md) · [Notices](NOTICE.md)

All times use one **fixed UTC offset** throughout the event. There is no daylight-saving transition handling. Choose an event that stays at one offset or separate it into events by offset and manually check the boundary. Changing the offset preserves wall times and changes UTC calendar instants. Calendar files are snapshots with no automatic updates or cancellation notices.

## Build and verify 0.1.0

Check the [published SHA-256 values](https://github.com/cobalt-otter/rosterfern/releases/latest/download/SHA256SUMS.txt) for the standalone HTML and the full kit. The ZIP includes the offline app, sample data and both guides.

From a source checkout, use Node 22.18.0 or 24 with npm. The first dependency and browser installation needs a network connection or prepared cache. Skip the browser install when the matching Playwright Chromium headless shell is already available.

```sh
npm ci --ignore-scripts
./node_modules/.bin/playwright install chromium --only-shell
npm run check
npm run pack:offline
```

- `npm run build` regenerates the identical self-contained `site/index.html` and `portable/rosterfern.html`, plus the example files. Serve the contents of `site/` at any path or open the portable file. No network is needed to build once dependencies are present.
- `npm test` runs the model, independent small-instance oracle, seeded invariants, regression, stress and format tests. `npm run browser` exercises Chromium with external requests blocked, a simulated subdirectory deployment, keyboard and touch, downloads, re-import and selected axe checks. `npm run check` builds and runs both suites. To recapture the synthetic screenshots after building, run `node tests/browser.js --screenshots`.
- `npm run pack:offline` uses Python 3 to prepare a versioned HTML file, a ZIP with docs and examples, and `SHA256SUMS.txt` in `artifacts/`. Extract the ZIP and open `portable/rosterfern.html`. The build and packaging commands do not publish anything. The source repository includes separate owner-operated release instructions under `.github/`.
