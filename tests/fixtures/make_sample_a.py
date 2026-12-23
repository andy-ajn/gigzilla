"""Makes sample-a.xlsx, the made-up spreadsheet in REQ-001. Needs openpyxl. Run from the repo root."""
from datetime import date
from openpyxl import Workbook

wb = Workbook()
ws = wb.active
ws.title = "Data"
ws.append(["Date", "City", "Band", "Venue", "Type", "Headliner?", "International?", "T-Shirt", "Notes", "Festival Name"])
F = "Saltbush Festival"
rows = [
    [date(2019, 3, 14), "Melbourne", "Velvet Harbour", "Corner Arcade", "Tour", "Y", "Y", "Y", None, None],
    [date(2019, 3, 14), "Melbourne", "Paper Lanterns", "Corner Arcade", "Tour", None, None, None, "Great opener", None],
    [date(2020, 1, 18), "Geelong", "Tin Comets", "River Stage", "Festival", "Y", "Y", "F", None, F],
    [date(2020, 1, 18), "Geelong", "The Velvet Harbour", "River Stage", "Festival", None, "Y", None, None, F],
    [date(2020, 1, 18), "Geelong", "Night Ferry", "Hill Stage", "Festival", "Y", None, None, None, F],
    [date(2020, 1, 19), "Geelong", "Paper Lanterns", "Hill Stage", "Festival", None, None, None, None, F],
    [date(2022, 7, 2), "Sydney", "Night Ferry", "Town Hall", "Sideshow", "Y", None, None, None, None],
    [date(2022, 7, 2), None, "Tin Comets", "?", "Tour", None, "Y", None, None, None],
    [date(2027, 2, 20), "Melbourne", "Velvet Harbour", "Town Hall", "Tour", "Y", "Y", None, None, None],
    ["31/02/2021", "Melbourne", "Tin Comets", "Corner Arcade", "Tour", "Y", None, None, None, None],
    [date(2021, 5, 5), "Melbourne", None, "Corner Arcade", "Tour", "Y", None, None, None, None],
]
for r in rows:
    ws.append(r)
    if isinstance(r[0], date):
        ws.cell(ws.max_row, 1).number_format = "dd/mm/yyyy"
ts = wb.create_sheet("Festival t-shirts")
ts.append(["Festival", "Year", "Type", "Description"])
ts.append([F, 2020, "T-shirt", "Black with dates"])
wb.save("tests/fixtures/sample-a.xlsx")
