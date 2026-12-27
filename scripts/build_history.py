"""Turns the raw monthly data into one row per six months, saved as history.js.

Usage: python3 scripts/build_history.py <s-and-p-500 data.csv> <fhfa-states.csv>
Stocks: Robert Shiller's S&P 500 data. Home prices: FHFA House Price Index.
"""
import csv, json, sys

stocks = {r["Date"][:7]: r for r in csv.DictReader(open(sys.argv[1]))}
homes = {(r["state_code"], r["date"][:7]): float(r["index_nsa"]) for r in csv.DictReader(open(sys.argv[2]))}
STATES = ["OH", "FL", "CA"]

rows = []
for year in range(1975, 2027):
    for start, end, half in [(f"{year}-01", f"{year}-07", 1), (f"{year}-07", f"{year+1}-01", 2)]:
        if start not in stocks or end not in stocks or ("OH", end) not in homes:
            continue
        a, b = stocks[start], stocks[end]
        price = float(b["SP500"]) / float(a["SP500"]) - 1
        dividend = float(a["Dividend"]) / 2 / float(a["SP500"])   # Dividend is per year, so take half
        inflation = float(b["Consumer Price Index"]) / float(a["Consumer Price Index"]) - 1
        home = [round(homes[s, end] / homes[s, start] - 1, 3) for s in STATES]
        rows.append([year, half, round(price + dividend, 3), round(inflation, 4), float(a["Long Interest Rate"]), *home])

with open("history.js", "w") as f:
    f.write("// Made by scripts/build_history.py. One row per six months of real history.\n")
    f.write("// [year, half, stock return with dividends, inflation, 10-year rate %, Ohio homes, Florida homes, California homes]\n")
    f.write("const HISTORY = [\n" + ",\n".join(json.dumps(r) for r in rows) + "\n];\n")
    f.write("if (typeof module !== 'undefined') module.exports = HISTORY;\n")
print(len(rows), "rows", rows[0][:2], "to", rows[-1][:2])
