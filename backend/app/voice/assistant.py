"""The engineer's questions. 105B may work out which question was asked; code finds the facts and writes the answer.

Call `snapshot(world)` under the session lock, then `ask(snap, client, ...)` without it. The assistant only
reads: approving, clearing and holding stay with a person.
"""
import base64
import difflib
import json
import re
from datetime import datetime

from app.engine.plan import inr
from app.engine.types import public

from .keywords import words
from .sarvam import Sarvam, SarvamError

FUZZY = 0.82
TOP = 5
DEVANAGARI = re.compile(r"[\u0900-\u097f]")


def snapshot(world, ops=None) -> dict:
    """Everything a question can be about, as plain public data. In the console the forecast on the screens is used."""
    state = world.state()
    keep = ("id", "name", "name_hi", "people", "capacity_l", "level_l", "hours_left", "p_dry_48h", "asked_h_ago")
    off = public(world.off_road)
    bills = {}
    for row in state["bills"]:
        detail = world.bill_detail(row["id"])
        bills[row["id"]] = {k: row[k] for k in (
            "id", "reg", "vehicle_class", "village_id", "village_name", "well_name", "litres", "rupees",
            "status", "why")} | {"checks": [dict(c) for c in detail["checks"]]}  # fmt: skip
    names = {v["id"]: (v["name"], v["name_hi"]) for v in state["villages"]}
    names[off["id"]] = (off["name"], off["name_hi"])
    planned = [
        {k: t[k] for k in ("village_id", "tanker_id", "depart_h", "litres", "approved")} for t in state["planned"]
    ]
    villages = [{k: v[k] for k in keep} for v in state["villages"]]
    if ops:
        forecast = ops._forecasts()[0]
        for v in villages:
            v["p_dry_48h"] = forecast.summary(v["id"])["p_dry_48h"]
            v["likely_dry_48h"] = v["p_dry_48h"] >= 0.5  # the same line the overview draws
    return {
        "now_h": state["now_h"],
        "day0": state["day0"],
        "villages": villages,
        "off_road": {off["id"]: names[off["id"]]},
        "names": names,
        "bills": bills,
        "planned": planned,
        "waiting": [{"village_id": w["village_id"], "litres": w["litres"]} for w in state["waiting"]],
        "storm": world.storm_window(),
        "totals": dict(state["totals"]),
    }


# understanding the question

HINGLISH = set(words(
    "hai hain kya kab kitna kitne kitni paani pani gaon gaanv mein ka ki ke ko karo batao bataiye kyun kyu kyon "
    "roka ruka aandhi andhi toofan kaun kaunsa kis nahi haan aaj kal dikhao wala wale hoga aayegi haal kar kardo rok bhej isko karna"
))  # fmt: skip


def language(text: str) -> str:
    if DEVANAGARI.search(text):
        return "hi"
    return "hinglish" if HINGLISH & set(words(text)) else "en"


def _numbers_by_word() -> dict[str, int]:
    hindi = (
        "शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस "
        "इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस"
    )
    hinglish = (
        "shunya ek do teen char paanch chheh saat aath nau das gyarah barah terah chaudah pandrah solah satrah "
        "atharah unnis bees ikkis bais teis chaubis pachis chhabbis sattais atthais untees tees"
    )
    english = (
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
        "seventeen eighteen nineteen twenty"
    )
    table = {word: n for line in (hindi, hinglish, english) for n, word in enumerate(words(line))}
    for word, n in (("छः", 6), ("che", 6), ("chhe", 6), ("chaar", 4), ("panch", 5), ("thirty", 30), ("सेवन", 7)):
        table[words(word)[0]] = n
    return table


NUMBER_WORDS = _numbers_by_word()
BILL_MARK = set(words("b bill bil बी बिल"))
BILL_SKIP = set(words("number no num नंबर nambar b bill बी"))


def bill_ids(text: str) -> list[str]:
    """"B 7", "bill saat" and "B-07" are all B-07."""
    tokens = words(re.sub(r"(?<![a-z])(b|bill)(?=\d)", r"\1 ", text.lower()))
    found = []
    for i, token in enumerate(tokens):
        if token not in BILL_MARK:
            continue
        j = i + 1
        while j < len(tokens) and tokens[j] in BILL_SKIP:
            j += 1
        if j < len(tokens):
            word = tokens[j]
            number = int(word) if word.isdecimal() else NUMBER_WORDS.get(word)
            if number is not None and f"B-{number:02d}" not in found:
                found.append(f"B-{number:02d}")
    return sorted(found)


# ordinary words that sit close to a village name
NOT_NAMES = set(words("dega degi band bandh khabar seva lane same badha होगा देगा देगी बंद खबर"))


def _aliases(snap: dict) -> list[tuple[str, list[str]]]:
    out = []
    for vid, (name, name_hi) in snap["names"].items():
        for alias in (name, name_hi, vid.replace("-", " ")):
            if words(alias):
                out.append((vid, words(alias)))
    return out


def find_villages(snap: dict, text: str) -> list[str]:
    tokens = words(text)
    found = []
    for vid, alias in _aliases(snap):
        target = " ".join(alias)
        for i in range(len(tokens) - len(alias) + 1):
            said = " ".join(tokens[i : i + len(alias)])
            close = (
                len(target) >= 5
                and said not in NOT_NAMES
                and difflib.SequenceMatcher(None, said, target).ratio() >= FUZZY
            )
            if (said == target or close) and vid not in found:
                found.append(vid)
    return found


ASKED_NAME = (
    r"(?:status of|water in|how is|what about) (\S+)",
    r"(\S+) (?:village|gaon|gaanv|गांव)(?: |$)",
    r"(\S+) (?:में|mein) (?:पानी|paani|pani)(?: |$)",
    r"(\S+) (?:का|ka) (?:हाल|haal)(?: |$)",
)
NOT_A_NAME = set(words(
    "the a an this that which what every each any all my our one district village water gaon gaanv kis kaun kaunsa "
    "kaunse kitne har sab is us ye yeh wo woh apne mere tanker plan bill storm road today aaj kal "
    "किस कौन कौनसा कौनसे कितने हर सब इस उस यह वह ये वो अपने मेरे जिले गांव टंकी टैंकर पानी आज कल"
))  # fmt: skip


def unknown_name(text: str) -> str | None:
    """A place the question asks about that matched nothing in the district."""
    joined = " ".join(words(text))
    for pattern in ASKED_NAME:
        match = re.search(pattern, joined)
        if match and match[1] not in NOT_A_NAME:
            return next((w.strip("?.,!।") for w in text.split() if words(w) == [match[1]]), match[1])
    return None


ENGLISH_ORDER = re.compile(
    r"^(?:please |kindly )?(?:(?:can|could|will) you (?:please )?)?"
    r"(?:approve|clear|hold|release|reject|pay|cancel|dispatch|send|stop)\b"
)
_DO = "करो|करें|कर दो|कर दें|कर दीजिए|कर दीजिये|कीजिए|कर दे|karo|karen|kar do|kardo|kar dijiye|kar den|kar de|kijiye"
_WHAT = (
    "approve|clear|hold|pass|release|reject|pay|payment|cancel|dispatch|send|manzoor|"
    "मंज़ूर|अप्रूव|क्लियर|होल्ड|पास|भुगतान|पेमेंट|रिजेक्ट|कैंसल|रद्द"
)
ORDERS = [
    " ".join(words(a)) + " (?:\\S+ ){0,2}?" + " ".join(words(b)) for a in _WHAT.split("|") for b in _DO.split("|")
] + [
    " ".join(words(p))
    for p in ("रोक दो", "रोको", "रोक दें", "रोक दीजिए", "भेज दो", "भेजो", "भेज दीजिए", "rok do", "roko",
              "rok dijiye", "bhej do", "bhejo", "bhej dijiye")
]  # fmt: skip
ORDER = re.compile(r"(?:^| )(?:" + "|".join(ORDERS) + r")(?: |$)")


def is_command(text: str) -> bool:
    joined = " ".join(words(text))
    return bool(ENGLISH_ORDER.search(joined) or ORDER.search(joined))


TOPICS = (
    ("storm_window", "storm toofan tufan aandhi andhi dust gust आंधी तूफान धूल"),
    ("list_shortages", "shortage shortages short dry khatam shortfall खत्म सूख सूखे कमी"),
    ("plan_summary", "plan tanker tankers trip trips schedule bills held प्लान योजना टैंकर ट्रिप बिल रोके भुगतान"),
)  # fmt: skip


# "which village", but not "who is the prime minister"
WHICH = set(words("which kis kaun kaunsa kaunse kahan किस कौन कहां"))
VILLAGE = set(words("village villages gaon gaanv गांव गांवों"))


def topic(text: str) -> str | None:
    said = set(words(text))
    if not said & set(words(TOPICS[0][1])) and said & WHICH and said & VILLAGE:
        return "list_shortages"
    return next((tool for tool, keys in TOPICS if said & set(words(keys))), None)


def hours_asked(text: str) -> int:
    tokens = words(text)
    for i, token in enumerate(tokens[1:], 1):
        before = tokens[i - 1]
        number = int(before) if before.isdecimal() else NUMBER_WORDS.get(before)
        if number is None:
            continue
        if token in words("hour hours ghante ghanta घंटे घंटा घंटों"):
            return min(max(number, 1), 72)
        if token in words("day days din दिन दिनों"):
            return min(max(number, 1), 3) * 24
    return 24 if set(tokens) & set(words("today tomorrow tonight आज")) else 48


# tools: each returns (facts, {language: template answer})


def _fact(label: str, value) -> dict:
    return {"label": label, "value": str(value)}


def _when(snap: dict, hour: float) -> str:
    day, rest = divmod(round(hour * 60), 24 * 60)
    date = datetime.fromisoformat(snap["day0"]).toordinal() + day
    return f"{datetime.fromordinal(date):%d %b} {rest // 60:02d}:{rest % 60:02d}"


def _place(snap: dict, vid: str, lang: str) -> str:
    name, name_hi = snap["names"][vid]
    return name_hi if lang == "hi" and name_hi else name


def _say(hi: str, hinglish: str, en: str) -> dict:
    return {"hi": hi, "hinglish": hinglish, "en": en}


def list_shortages(snap: dict, hours: int = 48) -> tuple[list, dict]:
    def runs_out(v):
        return v["likely_dry_48h"] if hours == 48 and "likely_dry_48h" in v else v["hours_left"] <= hours

    short = sorted(filter(runs_out, snap["villages"]), key=lambda v: v["hours_left"])
    facts = [_fact("Window in hours", hours), _fact("Villages running out", len(short))]
    facts += [
        _fact(f"{v['name']} ({v['name_hi']}), hours of water left", f"{int(v['hours_left'])}") for v in short[:TOP]
    ]
    if not short:
        return facts, _say(
            f"अगले {hours} घंटों में किसी गाँव का पानी खत्म होने का अनुमान नहीं है।",
            f"Agle {hours} ghante mein kisi gaon ka paani khatam hone ka andaza nahi hai.",
            f"No village is expected to run out in the next {hours} hours.",
        )
    def first(lang, unit):
        return ", ".join(f"{_place(snap, v['id'], lang)} ({int(v['hours_left'])} {unit})" for v in short[:3])
    n = len(short)
    return facts, _say(
        f"{n} {'गाँव' if n == 1 else 'गाँवों'} का पानी {hours} घंटों में खत्म हो सकता है। सबसे पहले: {first('hi', 'घंटे')}।",
        f"{n} gaon ka paani {hours} ghante mein khatam ho sakta hai. Sabse pehle: {first('hinglish', 'ghante')}.",
        f"{n} {'village' if n == 1 else 'villages'} may run out within {hours} hours. First: {first('en', 'hours')}.",
    )


def village_status(snap: dict, vid: str) -> tuple[list, dict]:
    name, name_hi = snap["names"][vid]
    head = _fact("Village", f"{name} ({name_hi})")
    if vid in snap["off_road"]:
        facts = [head, _fact("Road", "No mapped road reaches this village, so it is not in the plan")]
        return facts, _say(
            f"{name_hi or name} तक कोई सड़क नक्शे पर नहीं है, इसलिए यह प्लान में नहीं है।",
            f"{name} tak koi mapped road nahi hai, isliye yeh plan mein nahi hai.",
            f"No mapped road reaches {name}, so it is not in the plan.",
        )
    v = next(v for v in snap["villages"] if v["id"] == vid)
    hours, chance = f"{int(v['hours_left'])}", f"{min(99, 100 * v['p_dry_48h']):.0f}"
    facts = [
        head,
        _fact("Hours of water left", hours),
        _fact("Chance of running dry in 48 hours, percent", chance),
        _fact("Water now in the tank, estimated litres", inr(v["level_l"])),
        _fact("Tank size in litres", inr(v["capacity_l"])),
    ]
    trips = sorted((t for t in snap["planned"] if t["village_id"] == vid), key=lambda t: t["depart_h"])
    if trips:
        t = trips[0]
        leaves, approved = _when(snap, t["depart_h"]), t["approved"]
        facts.append(_fact("Next tanker leaves", f"{leaves}, {'approved' if approved else 'not yet approved'}"))
        clock = leaves[-5:]
        trip = _say(
            f"अगला टैंकर {clock} बजे निकलेगा{'' if approved else ', मंज़ूरी बाकी है'}।",
            f"Agla tanker {clock} baje niklega{'' if approved else ', approval baaki hai'}.",
            f"The next tanker leaves at {clock}{'' if approved else ' and is not yet approved'}.",
        )
    elif any(w["village_id"] == vid for w in snap["waiting"]):
        facts.append(_fact("Next tanker", "A load is waiting for a slot"))
        trip = _say("एक लोड अभी जगह का इंतज़ार कर रहा है।", "Ek load abhi slot ka wait kar raha hai.",
                    "A load is waiting for a slot.")
    else:
        facts.append(_fact("Next tanker", "No trip is planned"))
        trip = _say("अभी कोई ट्रिप तय नहीं है।", "Abhi koi trip plan nahi hai.", "No trip is planned.")
    return facts, _say(
        f"{name_hi or name} में लगभग {hours} घंटे का पानी है। {trip['hi']}",
        f"{name} mein lagbhag {hours} ghante ka paani hai. {trip['hinglish']}",
        f"{name} has about {hours} hours of water. {trip['en']}",
    )


STATUS = {"cleared": ("पास", "clear", "cleared"), "held": ("रोका हुआ", "hold par", "on hold"),
          "waiting": ("जाँच के इंतज़ार में", "call ke intezaar mein", "waiting for a call")}  # fmt: skip
REASONS = {
    "C1": ("गाड़ी टैंकर के रूप में दर्ज नहीं है", "gaadi tanker ke roop mein darj nahi hai"),
    "C2": ("वहाँ तक कोई सड़क नक्शे पर नहीं है", "wahan tak koi mapped road nahi hai"),
    "C3": ("दर्ज समय में इतनी दूरी तय नहीं हो सकती", "darj time mein itni doori tay nahi ho sakti"),
    "C4": ("वही गाड़ी उसी समय दूसरे बिल पर भी है", "wahi gaadi usi time doosre bill par bhi hai"),
    "C5": ("ट्यूबवेल के मीटर से बिल का पानी मेल नहीं खाता", "tubewell ke meter se bill ka paani match nahi karta"),
    "C6": ("उस समय रास्ता बंद था", "us time raasta band tha"),
    "C7": ("गाँव के निवासी ने कहा कि टैंकर नहीं आया", "gaon ke resident ne kaha ki tanker nahi aaya"),
    "C8": ("गाँव में बताया गया पानी का स्तर इस लोड से मेल नहीं खाता",
           "gaon mein bataya gaya water level is load se match nahi karta"),
}  # fmt: skip


def explain_bill(snap: dict, bill_id: str) -> tuple[list, dict]:
    bill = snap["bills"].get(bill_id)
    if bill is None:
        return [], _say(
            f"{bill_id} नाम का कोई बिल सूची में नहीं है।",
            f"{bill_id} naam ka koi bill list mein nahi hai.",
            f"Bill {bill_id} is not in the list.",
        )
    hi, hinglish, en = STATUS[bill["status"]]
    failed = [c for c in bill["checks"] if c["result"] == "fail"]
    facts = [
        _fact("Bill", bill_id),
        _fact("Village", f"{bill['village_name']} ({snap['names'][bill['village_id']][1]})"),
        _fact("Well", bill["well_name"]),
        _fact("Registration", bill["reg"]),
        _fact("Litres", inr(bill["litres"])),
        _fact("Amount in rupees", inr(bill["rupees"])),
        _fact("Status", en),
        _fact("Reason", bill["why"]),
    ] + [_fact(f"Failed check: {c['label']}", c["detail"]) for c in failed]
    head = _say(f"बिल {bill_id} {hi} है।", f"Bill {bill_id} {hinglish} hai.", f"Bill {bill_id} is {en}.")
    deciding = [c for c in failed if c["code"] != "C5"]  # the well total covers many trips and never holds one bill
    if deciding and bill["status"] != "cleared":
        code = deciding[0]["code"]
        why = (f"कारण: {REASONS[code][0]}।", f"Wajah: {REASONS[code][1]}.", bill["why"])
        if code == "C1" and bill["vehicle_class"] == "motorcycle":
            why = ("कारण: यह गाड़ी मोटरसाइकिल के रूप में दर्ज है।", "Wajah: yeh gaadi motorcycle darj hai.", why[2])
    elif bill["status"] == "waiting":
        why = ("गाँव से अभी पक्का जवाब नहीं मिला है।", "Gaon se abhi pakka jawab nahi mila hai.", bill["why"])
    elif bill["status"] == "held":
        why = ("इसे इंजीनियर ने रोका है।", "Ise engineer ne roka hai.", "An engineer held it.")
    elif bill["decision"] == "clear":
        why = ("इसे इंजीनियर ने पास किया है।", "Ise engineer ne pass kiya hai.", "An engineer cleared it.")
    else:
        why = ("गाँव के निवासी ने कहा कि टैंकर आया।", "Gaon ke nivasi ne kaha ki tanker aaya.", "A resident said the tanker came.")
    return facts, {lang: f"{head[lang]} {reason}" for lang, reason in zip(head, why, strict=True)}


def storm_window(snap: dict) -> tuple[list, dict]:
    storm = snap["storm"]
    if storm is None:
        return [_fact("Road-closing hours", "None in the next 48 hours")], _say(
            "अगले 48 घंटों में रास्ता बंद करने वाली आँधी का अनुमान नहीं है।",
            "Agle 48 ghante mein raasta band karne wali aandhi ka andaza nahi hai.",
            "No road-closing storm is expected in the next 48 hours.",
        )
    start, end = _when(snap, storm["from_h"]), _when(snap, storm["to_h"])
    facts = [
        _fact("Roads close from", start),
        _fact("Roads open again", end),
        _fact("Dust storm risk to roads at its peak, percent", f"{100 * storm['peak']:.0f}"),
        _fact("Source", storm["source"]),
        _fact("Window looked ahead, hours", 48),
    ]
    return facts, _say(
        f"आँधी से रास्ते {start[-5:]} बजे से {end[-5:]} बजे तक बंद रह सकते हैं।",
        f"Aandhi se raaste {start[-5:]} se {end[-5:]} baje tak band reh sakte hain.",
        f"A dust storm may close roads from {start[-5:]} to {end[-5:]}.",
    )


def plan_summary(snap: dict) -> tuple[list, dict]:
    trips, totals = snap["planned"], snap["totals"]
    n, approved, waiting = len(trips), sum(t["approved"] for t in trips), len(snap["waiting"])
    litres = inr(sum(t["litres"] for t in trips))
    held, rupees = totals["bills_held"], inr(totals['rupees_held'])
    facts = [
        _fact("Trips planned", n),
        _fact("Trips approved", approved),
        _fact("Litres planned", litres),
        _fact("Loads waiting for a slot", waiting),
        _fact("Bills on hold", held),
        _fact("Rupees on hold", rupees),
    ]
    return facts, _say(
        f"प्लान में {n} ट्रिप हैं, जिनमें {approved} मंज़ूर हैं। {held} बिल रोके हुए हैं, कुल ₹{rupees}।",
        f"Plan mein {n} trips hain, jinmein {approved} approved hain. {held} bills hold par hain, total ₹{rupees}.",
        f"The plan has {n} trips, {approved} of them approved. {held} bills are on hold, ₹{rupees} in all.",
    )


TOOLS = [
    {"type": "function", "function": {"name": name, "description": about,
                                      "parameters": {"type": "object", "properties": props, "required": list(props)}}}
    for name, about, props in (
        ("list_shortages", "Villages that will run out of water within some hours", {"hours": {"type": "integer"}}),
        ("village_status", "Water, risk and next tanker for one village", {"name": {"type": "string"}}),
        ("explain_bill", "Why a tanker bill was cleared, held or is waiting", {"id": {"type": "string"}}),
        ("storm_window", "When a dust storm may close roads", {}),
        ("plan_summary", "The tanker plan, and bills and rupees on hold", {}),
    )
]  # fmt: skip

PRESS = _say(
    "यह काम मैं नहीं कर सकती। इंजीनियर को स्क्रीन पर बटन दबाना होगा।",
    "Yeh kaam main nahi kar sakti. Engineer ko screen par button dabana hoga.",
    "I cannot do that. An engineer must press the button on the screen.",
)
HELP = _say(
    "मैं पानी की कमी, किसी गाँव, किसी बिल, आँधी या प्लान के बारे में बता सकती हूँ।",
    "Main paani ki kami, kisi gaon, kisi bill, aandhi ya plan ke baare mein bata sakti hoon.",
    "I can answer about shortages, a village, a bill, the storm or the plan.",
)
NOT_HEARD = _say(
    "आवाज़ सुनाई नहीं दी। सवाल लिखकर पूछिए।",
    "Awaaz sunai nahi di. Sawaal likh kar poochiye.",
    "I could not hear that. Please type the question.",
)


def not_listed(name: str) -> dict:
    return _say(
        f"{name} इस ज़िले की सूची में नहीं है।",
        f"{name} is district ki list mein nahi hai.",
        f"{name} is not in this district's list.",
    )


# answering


async def _choose(client: Sarvam, question: str) -> tuple[str, dict] | None:
    system = "Pick the one tool that answers the engineer's question. If none fits, do not call a tool."
    try:
        message = await client.converse(
            [{"role": "system", "content": system}, {"role": "user", "content": question}],
            tools=TOOLS,
            tool_choice="auto",
        )
        call = message["tool_calls"][0]["function"]
        arguments = json.loads(call.get("arguments") or "{}")
        return call["name"], arguments if isinstance(arguments, dict) else {}
    except (SarvamError, KeyError, IndexError, TypeError, ValueError):
        return None


def _run(snap: dict, name: str, arguments: dict) -> tuple[list, dict] | None:
    """A tool the model asked for. Its arguments are matched here, never trusted."""
    if name == "list_shortages":
        hours = arguments.get("hours")
        return list_shortages(snap, min(max(hours, 1), 72) if isinstance(hours, int) else 48)
    if name == "village_status":
        said = str(arguments.get("name", ""))
        found = find_villages(snap, said)
        return village_status(snap, found[0]) if found else ([], not_listed(said))
    if name == "explain_bill":
        ids = bill_ids(str(arguments.get("id", ""))) or bill_ids("bill " + str(arguments.get("id", "")))
        return explain_bill(snap, ids[0]) if ids else None
    return {"storm_window": storm_window, "plan_summary": plan_summary}.get(name, lambda s: None)(snap)


def _merge(results: list[tuple[list, dict]], lang: str) -> tuple[list, str]:
    """Up to two named things, one sentence each, so the answer stays at two sentences."""
    if len(results) == 1:
        return results[0][0], results[0][1][lang]
    firsts = [re.split(r"(?<=[.।])\s+", template[lang])[0] for _, template in results]
    return [fact for facts, _ in results for fact in facts], " ".join(firsts)


async def respond(snap: dict, client: Sarvam, question: str) -> dict:
    """Text answer, with `tool` and `source` for the evaluation."""
    lang = language(question)

    def out(answer: str, facts: list, tool: str | None, source: str = "code") -> dict:
        return {"question": question, "answer": answer, "facts": facts, "tool": tool, "source": source}

    if not words(question):
        return out(NOT_HEARD["en"], [], None)
    if is_command(question):
        return out(PRESS[lang], [], None)

    tool, results, source = None, [], "code"
    if ids := bill_ids(question):
        tool, results = "explain_bill", [explain_bill(snap, i) for i in ids[:2]]
    elif villages := find_villages(snap, question):
        tool, results = "village_status", [village_status(snap, v) for v in villages[:2]]
    elif name := unknown_name(question):
        return out(not_listed(name)[lang], [], "village_status")
    elif tool := topic(question):
        args = [hours_asked(question)] if tool == "list_shortages" else []
        results = [{"list_shortages": list_shortages, "storm_window": storm_window,
                    "plan_summary": plan_summary}[tool](snap, *args)]  # fmt: skip
    elif client.available and (chosen := await _choose(client, question)):
        result = _run(snap, *chosen)
        if result:
            tool, results, source = chosen[0], [result], "model picked the question"

    if not results:
        return out(HELP[lang], [], None)
    facts, template = _merge(results, lang)
    return out(template, facts, tool, source)


async def _speak(client: Sarvam, text: str) -> str | None:
    try:
        wav = await client.speak(text, language="en-IN" if language(text) == "en" else "hi-IN")
    except SarvamError:
        return None
    return base64.b64encode(wav).decode()


async def ask(snap: dict, client: Sarvam, *, text: str | None = None, audio: bytes | None = None) -> dict:
    """Pass typed text, or audio as 16 kHz mono WAV. Returns {question, answer, audio, facts}."""
    if audio is not None:
        try:
            # codemix keeps English words in Latin script, so the language of the question survives
            text = await client.hear(audio, mode="codemix")
        except SarvamError:
            text = ""
        if not words(text or ""):
            return {"question": "", "answer": NOT_HEARD["hi"], "audio": None, "facts": []}
    result = await respond(snap, client, (text or "").strip())
    spoken = await _speak(client, result["answer"]) if client.available else None
    return {"question": result["question"], "answer": result["answer"], "audio": spoken, "facts": result["facts"]}
