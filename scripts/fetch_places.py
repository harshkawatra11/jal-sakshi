"""Villages, wells and the district office near Jaisalmer, from OpenStreetMap."""
import json

from common import OVERPASS, get, metres, save

Q = '[out:json][timeout:40];(node["place"~"village|town|city|hamlet"](26.4,69.9,27.6,71.6););out;'
BOX = (26.78, 70.33, 27.42, 71.02)  # a little inside the road download, so every place has roads around it
WELLS = {"Biramsar": "Baramsar", "Moolsagar": "Mulsagar", "Kuchhri": "Kuchhadi"}  # OSM name, name in Down To Earth
NAMED = {"Lanela": "", "Mokla": "", "Bhadasar": "", "Parewar": "", "Bandha": "", "Khuiyala": "", "Siyambar": "",
         "Salkha": "", "Kanoi": "", "Damodara": "Domodra", "Sam": "", "Lodurva": "", "Hadda": ""}
HINDI = {"Salkha": "सलखा", "Lodurva": "लोद्रवा"}  # missing on the map, written by the team
OFF_ROAD = "Nibhiya"  # nearest mapped road is about 1.4 km away: used to test the "can a road reach it" check
TOTAL = 22


def inside(p) -> bool:
    return BOX[0] <= p["lat"] <= BOX[2] and BOX[1] <= p["lon"] <= BOX[3]


def main() -> None:
    found: dict[str, dict] = {}
    for e in json.loads(get(OVERPASS, {"data": Q}))["elements"]:
        t = e["tags"]
        name = t.get("name:en") or t.get("name")
        if name and name.isascii() and name not in found:
            found[name] = {"osm_id": e["id"], "osm_name": name, "name_hi": t.get("name:hi") or HINDI.get(name, ""),
                           "lat": e["lat"], "lon": e["lon"], "osm_population": t.get("population")}

    def item(osm: str, shown: str, source: str) -> dict:
        p = found[osm]
        return {"id": osm.lower().replace(" ", "-"), "name": shown or osm, "source": source, **p}

    wells = [item(k, v, "Down To Earth, 12 Dec 2026") for k, v in WELLS.items()]
    villages = [item(k, v, "OpenStreetMap") for k, v in NAMED.items()]
    taken = [(p["lat"], p["lon"]) for p in wells + villages] + [(26.9117, 70.9125)]
    pool = sorted(k for k, p in found.items() if inside(p) and p["name_hi"] and k not in WELLS and k not in NAMED
                  and k != OFF_ROAD)
    while len(villages) < TOTAL:
        best = max(pool, key=lambda k: min(metres((found[k]["lat"], found[k]["lon"]), q) for q in taken))
        pool.remove(best)
        villages.append(item(best, "", "OpenStreetMap"))
        taken.append((found[best]["lat"], found[best]["lon"]))
    office = {"id": "jaisalmer", "name": "Jaisalmer", "name_hi": "जैसलमेर", "lat": 26.9117, "lon": 70.9125}
    save("places.json", {"office": office, "wells": wells, "villages": villages,
                         "off_road": item(OFF_ROAD, "", "OpenStreetMap")}, indent=1)
    print(len(villages), [v["name"] for v in villages], [v["name"] for v in villages if not v["name_hi"]])


if __name__ == "__main__":
    main()
