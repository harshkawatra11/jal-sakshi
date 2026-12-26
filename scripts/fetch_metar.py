"""Weather reports from Jaisalmer airport (VIJR), Iowa State archive. One request only: the server limits callers."""
from common import DATA, get

URL = ("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=VIJR&data=vsby&data=metar"
       "&year1=2023&month1=1&day1=1&year2=2026&month2=12&day2=20&tz=Asia/Kolkata&format=onlycomma"
       "&latlon=no&missing=M&trace=T&report_type=3&report_type=4")

if __name__ == "__main__":
    raw = get(URL, timeout=90)
    (DATA / "metar_jsm.csv").write_bytes(raw)
    print(raw.count(b"\n"), "lines")
