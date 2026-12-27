# RosterFern event format 1

[中文](format.zh-CN.md) · [Guide](../README.md) · [JSON fixture](../examples/weekend.json) · [CSV fixture](../examples/weekend.csv)

Files are UTF-8 with an optional BOM, up to 6,000,000 bytes. Choose a file ending in `.json` or `.csv`. A load replaces the complete event after confirmation. Files contain no undo history, language choice or pending plan. Save the previous event separately to keep it beyond this session.

## JSON

Every field shown here is required. Arrays may be empty except for a shift’s seats. Extra and duplicate object keys, including escaped duplicates, are rejected. Use `null` for an unstaffed seat.

Write JSON numbers as plain base-10 integers. Use `0` for zero, or an optional minus sign followed by a nonzero digit and any further digits. Decimal points, exponents, leading zeroes and `-0` are rejected. For example, write `480` instead of `480.0` or `48e1`. These rules apply to number tokens only. Quoted text is unchanged.

```json
{
  "version": 1,
  "title": "Pocket market",
  "offsetMinutes": 480,
  "travelMinutes": 15,
  "people": [{
    "id": "v1",
    "name": "Dove",
    "skills": ["Map desk", "Welcome"],
    "preferred": ["Map desk"],
    "limitMinutes": 240,
    "available": [{"start":"2027-09-18T09:00", "end":"2027-09-18T14:00"}],
    "absent": []
  }],
  "shifts": [{
    "id": "s1",
    "venue": "Orchard Gate",
    "role": "Map desk",
    "start": "2027-09-18T09:00",
    "end": "2027-09-18T11:00",
    "seats": [{"person":"v1","pinned":true}, {"person":null,"pinned":false}]
  }]
}
```

| Field | Rules |
| --- | --- |
| `version`, `title` | Version 1. Title, venue and display name use 1–80 UTF-16 code units. |
| `offsetMinutes`, `travelMinutes` | Fixed UTC offset from −720 to 840 minutes. Venue change buffer from 0 to 240 minutes. |
| `people`, `shifts` | Up to 200 people and 600 seats in total. 1–20 ordered seats per shift. |
| `id` | Unique separately within people and shifts. ASCII letter followed by up to 31 ASCII letters, digits, underscores or hyphens. IDs, roles and venues are case-sensitive. Duplicate display names are shown with IDs. |
| `skills`, `preferred`, `role` | Up to 32 distinct roles per list. Preferences must be a subset of skills. Role names use 1–40 UTF-16 code units and cannot contain a vertical bar. A role without qualified volunteers is allowed. |
| `limitMinutes` | 0–43,200 for the whole event. Only time on duty counts. |
| `available`, `absent` | Each is a list of at most 32 objects with just `start` and `end`. Adjacent and overlapping intervals combine for checking. Any overlap with absence vetoes a candidate. |
| `start`, `end` | Valid local calendar minutes in 2000–2099, exactly `YYYY-MM-DDTHH:mm`. No seconds or zone suffix. End must be later. Each shift lasts at most 24 hours. Overnight shifts appear on their start day. |
| `person`, `pinned` | Person ID or null, and a JSON boolean. A pinned vacancy stays open. Pins fix seat occupants for both solvers. A coordinator can still edit a shift’s definition. |

Text must have no outer whitespace, control characters, unpaired surrogates, line or paragraph separators, BOM or bidirectional override/isolate controls. The editor trims outer whitespace and separates role lists with a vertical bar. File validation preserves input text. Semantic conflicts such as double bookings are valid **input** and are flagged on the board. Broken references and malformed fields prevent loading.

## CSV

The first row must match this exact header in order. Use a comma delimiter, LF or CRLF records, double quotes around fields containing commas or quotes, and double any embedded quote. Leave irrelevant columns empty. Exports quote all fields and start with a UTF-8 BOM.

```csv
type,id,name,offsetMinutes,travelMinutes,limitMinutes,skills,preferred,start,end,venue,role,seat,person,pinned
```

| Row type | Other columns to fill |
| --- | --- |
| `event` | Exactly one, immediately below the header. Use `name` for title, plus `offsetMinutes` and `travelMinutes`. |
| `person` | `id`, `name`, `limitMinutes`, `skills`, `preferred`. Join lists with `|` without padding. Empty cells mean empty lists. |
| `available`, `absent` | One record per interval after the relevant person row. Use their `id`, `start` and `end`. |
| `seat` | Repeat shift `id`, `start`, `end`, `venue`, `role` for each seat. Keep these consistent. Number `seat` from 1 in order for each shift. Give a volunteer ID in `person` or leave it empty. Write 0 or 1 in `pinned`. |

Use base-10 whole numbers without leading zeroes. The exporter prefixes an apostrophe before leading formula triggers (equals, plus, minus, at sign, including full-width forms) and literal leading apostrophes, checking through whitespace and formatting characters. The importer removes one such escape. This also protects a negative UTC offset. For best results import as UTF-8 comma-delimited text with automatic conversion disabled. A spreadsheet can reinterpret cells or drop escapes on resave. Avoid opening untrusted third-party files in a spreadsheet.

## Schedule and calendar rules

Intervals include the start and exclude the end. Back-to-back jobs in the same venue are allowed. Across venues, the gap must be at least `travelMinutes`. A fixed +480-minute offset converts 09:00 to 01:00 UTC on the same day. The browser’s own time zone does not enter the calculation. Daylight-saving transitions and time-zone names are unsupported.

One calendar download covers one volunteer. UTC start/end values have a trailing Z. The event title, role, venue and stable identifiers are included. Other people’s names, absences and availability are omitted. UIDs depend on title, volunteer ID, shift ID and seat index. Editing a title or moving seats can produce new UIDs. Remove outdated calendar entries manually. The print action limits output to the selected volunteer. Browser-added headers and footers are controlled by the print dialog.

## Search limits

The solver fixes pins first. It rejects new placements that would add a hard conflict and keeps invalid pins visible. With pins fixed, invalid pinned seats are a constant across feasible plans. The objective in order is fewer empty seats, fewer occupants changed against the baseline (repair only), smaller sum of squared workloads in minutes, then fewer nonpreferred minutes for people who specified preferences.

If the product of candidate counts plus an empty choice per movable seat is at most 250,000, depth-first search enumerates the remaining space with a coverage bound. Otherwise the solver compares scarcity-first and chronological starts. It tries chains of up to five displacements, freeing at most one incumbent at each step, with a budget of 80,000 candidate and displacement probes shared across up to two passes. It also tries single-seat improvements. This can miss rearrangements, particularly simultaneous multi-seat moves. Ties use stable input and traversal order. The browser terminates a worker after 15 seconds and retains the board on cancellation or error.
