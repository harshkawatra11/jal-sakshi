"""Our own parser for a villager's reply. It is used when Prism is unsure or cannot be reached.

A wrong "no" holds an honest bill, so anything mixed or doubtful comes back "unsure" and is asked again.
"""
import re
import unicodedata

NUKTA, CHANDRABINDU, ANUSVARA = "\u093c", "\u0901", "\u0902"
# Devanagari letters, matras and digits (the danda is left out), plus Latin.
NOT_WORD = re.compile(r"[^\u0900-\u0963\u0966-\u097fa-z0-9]+")


def words(text: str) -> list[str]:
    """Whole words, with nukta and chandrabindu spellings folded together."""
    text = unicodedata.normalize("NFD", text).lower()
    for drop in (NUKTA, "\u200c", "\u200d", "'", "\u2019"):
        text = text.replace(drop, "")
    return NOT_WORD.sub(" ", text.replace(CHANDRABINDU, ANUSVARA)).split()


def _phrases(*items: str) -> list[list[str]]:
    return [words(item) for item in items]


def _found(tokens: list[str], phrases: list[list[str]]) -> bool:
    return any(tokens[i : i + len(p)] == p for p in phrases for i in range(len(tokens) - len(p) + 1))


UNSURE = _phrases(
    "पता नहीं", "पता नही", "नहीं पता", "मालूम नहीं", "मालूम नही", "नहीं मालूम", "शायद",
    "pata nahi", "pata nahin", "nahi pata", "maloom nahi", "malum nahi", "shayad", "dont know", "not sure",
    # "cannot say for sure" was read as "no" in the recorded test of 30 Dec 2026
    "पक्का नहीं", "नहीं कह सकता", "नहीं कह सकती", "नहीं कह सकते", "कह नहीं सकता", "कह नहीं सकती", "कह नहीं सकते",
    "pakka nahi", "pakka nahin", "nahi keh sakta", "nahi keh sakti", "nahi keh sakte", "nahi kah sakta", "nahi kah sakti",
    "keh nahi sakta", "keh nahi sakti", "keh nahi sakte", "kah nahi sakta", "kah nahi sakti",
    # a bad line is not an answer
    "आवाज़ नहीं", "सुनाई नहीं", "awaaz nahi", "awaz nahi", "sunai nahi",
)  # fmt: skip
# Complaints whose words point the wrong way. The parser leaves them to 105B.
DOUBT = UNSURE + _phrases(
    "कहाँ आया", "इंतज़ार", "kahan aaya", "intezar", "intezaar",
)  # fmt: skip
# "no problem" is not "no tanker".
IDIOM = re.compile(
    " (?:कोई|koi) (?:दिक्कत|परेशानी|समस्या|बात|कमी|शिकायत|dikkat|pareshani|problem|baat|kami|shikayat) (?:नहीं|नही|nahi|nahin) "
)
NEGATIONS = _phrases("नहीं", "नही", "nahi", "nahin", "nai", "no")
TAG = _phrases("ना", "na")  # also a question tag, as in "आया ना"
AGREE = _phrases("हाँ", "हा", "हाँजी", "haan", "han", "haanji", "yes")
POLITE = _phrases("जी", "ji")
ARRIVED = _phrases(
    "आया", "आ गया", "आ गई", "आ गए", "आ चुका", "आ चुकी", "पहुंच गया", "पहुंच गई", "पहुंचा है", "मिल गया", "मिल गई",
    "aaya", "aya", "aa gaya", "aa gya", "aa gayi", "a gaya", "aa chuka", "pahunch gaya", "pahuncha hai", "mil gaya", "came",
    # the tanker emptied its water, without the word "came"
    "डाल गया", "डाल गए", "डालकर गया", "डालकर गए", "डाल दिया", "डाला है", "डल गया", "दे गया", "दे गए", "भर दी", "भर दिया",
    "भर गई", "भर गया", "भर ली", "भर लिया", "खाली करके", "उतारकर", "उतार गया",
    "daal gaya", "dal gaya", "daalkar gaya", "daal diya", "de gaya", "de gaye", "bhar di", "bhar diya", "bhar gaya", "khali karke",
    # Marwari forms, taken from written sources and not yet tested with speakers
    "आयो", "आ गयो", "आ ग्यो", "आयग्यो", "घाल ग्यो", "घाल गयो", "aayo", "aa gayo", "aa gyo", "aaygyo",
)  # fmt: skip
NOT_ARRIVED = _phrases(
    "कोनी", "कोन्या", "कोणी", "koni", "konya", "सूखी पड़ी", "सूखा पड़ा", "प्यासे", "राह देख", "लौट गया",
    "sukhi padi", "sookhi padi", "pyase", "raah dekh", "laut gaya",
)  # fmt: skip
# Words that turn an "it came" into something else: an empty tanker, a question, a joke, an electricity bill.
TURNS = _phrases("कब", "कौन", "मज़ाक", "खाली टैंकर", "दूसरे गांव", "बिल", "बिजली", "bijli", "kab", "kaun", "mazak", "khali tanker", "dusre gaon")
ASKED_BACK = re.compile(r"(?:आया|आ गया|aaya|aa gaya)\s*\?", re.IGNORECASE)
OTHER_DAY = _phrases("कल", "परसों", "पिछले", "kal", "parso", "parson", "pichle", "yesterday")
TODAY = _phrases("आज", "अभी", "सुबह", "सवेरे", "aaj", "abhi", "subah", "savere", "today")
# "Yes, go ahead" is how people pick up a phone.
GREETING = _phrases("बोलिए", "बोलिये", "बोलो", "कौन बोल", "सुन रहा", "सुन रही", "boliye", "bolo", "kaun bol", "sun raha", "sun rahi")
EXTRA = {
    "arrived": (ARRIVED, NOT_ARRIVED),
    "clean": (_phrases("साफ", "ठीक", "जी", "saaf", "saf", "theek", "thik", "ji"),
              _phrases("गंदा", "गंदी", "ganda", "gandi", "dirty")),
    "confirm": (_phrases("सही", "ठीक", "जी", "sahi", "theek", "thik", "ji", "correct"), _phrases("गलत", "galat", "wrong")),
}  # fmt: skip


FILLER = {w for item in ("हम्म", "हम", "हूँ", "उम्म", "अं", "हेलो", "हैलो", "hmm", "hm", "um", "uh", "mm", "hello")
          for w in words(item)}  # fmt: skip


def only_filler(text: str) -> bool:
    """A grunt or a "hello" is not an answer, whatever a model makes of it."""
    return all(word in FILLER for word in words(text))


def not_an_answer(text: str, step: str) -> bool:
    """True where even a sure model must not be believed: a greeting, or a tanker that came on another day."""
    if only_filler(text):
        return True
    if step != "arrived":
        return False
    tokens = words(text)
    if _found(tokens, NEGATIONS + NOT_ARRIVED):
        return False
    came = _found(tokens, ARRIVED)
    if _found(tokens, GREETING):
        return not came
    return came and _found(tokens, OTHER_DAY) and not _found(tokens, TODAY)


def says_unsure(text: str) -> bool:
    """The person says they do not know. No model may turn that into an answer."""
    return _found(words(text), UNSURE)


def yes_no(text: str, step: str = "arrived") -> str:
    """yes, no, or unsure when the words are mixed, doubtful or not in the lists."""
    if not_an_answer(text, step):
        return "unsure"
    tokens = words(text)
    tokens = IDIOM.sub(" ", f" {' '.join(tokens)} ").split()
    if _found(tokens, DOUBT):
        return "unsure"
    more_yes, more_no = EXTRA[step]
    agrees = _found(tokens, AGREE)
    # "no" is looked for first, since "नहीं आया" contains "आया".
    if _found(tokens, NEGATIONS + more_no):
        return "unsure" if agrees else "no"
    if step == "arrived" and (_found(tokens, TURNS) or ASKED_BACK.search(text)):
        return "unsure"
    polite = len(tokens) <= 3 and _found(tokens, POLITE)  # in a longer reply "जी" is only good manners
    yes = agrees or polite or _found(tokens, more_yes)
    if _found(tokens, TAG):
        return "unsure" if yes else "no"
    return "yes" if yes else "unsure"


LEVELS = {
    "full": _phrases("पूरा", "पूरी", "भरा", "भरी", "फुल", "poora", "poori", "pura", "puri", "bhara", "bhari", "full"),
    "half": _phrases("आधा", "आधी", "आधे", "हाफ", "aadha", "aadhi", "adha", "adhi", "half"),
    "little": _phrases(
        "थोड़ा", "थोड़ी", "थोड़े", "कम", "खाली", "thoda", "thodi", "thora", "kam", "khali", "little", "empty"
    ),
}


def fill_level(text: str) -> str:
    tokens = words(text)
    negated = _found(tokens, NEGATIONS)
    found = set()
    for level, phrases in LEVELS.items():
        for i, token in enumerate(tokens):
            if [token] in phrases and not _found(tokens[i + 1 : i + 2], NEGATIONS):
                found.add(level)
    if len(found) != 1 or (negated and found == {"full"}):
        return "unknown"
    return found.pop()
