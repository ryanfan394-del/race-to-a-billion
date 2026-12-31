"""Saves the real months inside each half-year of history.js, so charts show true ups and downs.

Usage: python3 scripts/build_months.py <s-and-p-500 data.csv>
"""
import csv, json, math, re, sys

rows = {r["Date"][:7]: r for r in csv.DictReader(open(sys.argv[1]))}
out = []
for year, half, *_ in (json.loads(x) for x in re.findall(r"^\[.*?\](?=,?$)", open("history.js").read(), re.M)):
    keys = [f"{year + (m - 1) // 12}-{(m - 1) % 12 + 1:02d}" for m in (range(1, 8) if half == 1 else range(7, 14))]
    price = [math.log(float(rows[k]["SP500"])) for k in keys]
    rate = [float(rows[k]["Long Interest Rate"]) for k in keys]
    off = lambda v, scale: [round(scale * (v[i] - v[0] - (v[-1] - v[0]) * i / 6)) for i in range(1, 6)]
    out.append([off(price, 1000), off(rate, 100)])

with open("months.js", "w") as f:
    f.write("// Made by scripts/build_months.py. The real months inside each half-year in history.js, for the charts.\n")
    f.write("// [stock market, 10-year rate]: how far each month was from a straight line, in tenths of a percent and hundredths of a point\n")
    f.write("const MONTHS = " + json.dumps(out, separators=(",", ":")) + ";\n")
