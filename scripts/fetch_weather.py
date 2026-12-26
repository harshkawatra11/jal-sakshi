"""Weather and dust fields at Jaisalmer: the replay week, and 2022 to 2024 for training. Open-Meteo."""
import json
from concurrent.futures import ThreadPoolExecutor

from common import get, save

SPOT = "latitude=26.91&longitude=70.91&timezone=Asia/Kolkata"
WX = "https://archive-api.open-meteo.com/v1/archive?" + SPOT
AQ = "https://air-quality-api.open-meteo.com/v1/air-quality?" + SPOT
HOURLY = "wind_gusts_10m,wind_direction_10m,temperature_2m,precipitation,soil_moisture_0_to_7cm"


def pull(span: tuple[str, str]) -> dict:
    dates = f"&start_date={span[0]}&end_date={span[1]}&hourly="
    out = json.loads(get(WX + dates + HOURLY))["hourly"]
    dust = json.loads(get(AQ + dates + "dust"))["hourly"]
    assert dust["time"] == out["time"]
    return {**out, "dust": dust["dust"]}


def main() -> None:
    with ThreadPoolExecutor(2) as pool:
        storm, train = pool.map(pull, [("2026-03-20", "2026-06-02"), ("2022-10-01", "2024-12-31")])
    save("weather_storm.json", storm)
    save("weather_train.json", train)
    print(len(storm["time"]), len(train["time"]), "missing dust", sum(d is None for d in train["dust"]))


if __name__ == "__main__":
    main()
