# 0002: One library to read spreadsheets, our own code to write them

- **Date:** 2026-12-23
- **Spec:** REQ-001
- **Status:** accepted

## Context

The app must read `.xlsx` files exactly as Gig Log does, and write them with real dates, hidden columns and a hidden sheet. Gig Log's library only reads.

## Decision

Reading uses the same bundled copy of `read-excel-file` as Gig Log (`app/vendor/`, MIT licence). Writing uses about 100 lines of our own in `app/js/core/xlsx.js`.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Same reader, own writer | Reads match Gig Log; one library, already proven; small | We maintain the writer |
| A library that does both, such as ExcelJS or SheetJS | Someone else maintains it | Large; may read some cells differently from Gig Log |
| A second, write-only library | Small | One more thing to keep current, and hidden sheets need checking |

## Consequences

- The writer only does what the export needs. Charts, colours or formulas would mean looking at this again.
- Exports were opened and saved again with LibreOffice, and the hidden ids and hidden copy survived. **Excel itself hasn't been tried.** Check it once on a real export.
- The hidden sheet is "hidden", not "very hidden", because more programs keep it. Excel can show it through Unhide.
