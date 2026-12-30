"""Plain word matching, used when Prism cannot be reached.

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


DOUBT = _phrases(
    "पता नहीं", "पता नही", "नहीं पता", "मालूम नहीं", "मालूम नही", "नहीं मालूम", "शायद",
    "pata nahi", "pata nahin", "nahi pata", "maloom nahi", "malum nahi", "shayad", "dont know", "not sure",
    # "cannot say for sure" was read as "no" in the recorded test of 30 Dec 2026
    "पक्का नहीं", "नहीं कह सकता", "नहीं कह सकती", "नहीं कह सकते", "कह नहीं सकता", "कह नहीं सकती", "कह नहीं सकते",
    "pakka nahi", "pakka nahin", "nahi keh sakta", "nahi keh sakti", "nahi keh sakte", "nahi kah sakta", "nahi kah sakti",
    "keh nahi sakta", "keh nahi sakti", "keh nahi sakte", "kah nahi sakta", "kah nahi sakti",
    # a bad line is not an answer
    "आवाज़ नहीं", "सुनाई नहीं", "awaaz nahi", "awaz nahi", "sunai nahi",
    # complaints whose words point the wrong way: ask again
    "कहाँ आया", "इंतज़ार", "kahan aaya", "intezar", "intezaar",
)  # fmt: skip
# "no problem" is not "no tanker".
IDIOM = re.compile(
    " (?:कोई|koi) (?:दिक्कत|परेशानी|समस्या|बात|कमी|शिकायत|dikkat|pareshani|problem|baat|kami|shikayat) (?:नहीं|नही|nahi|nahin) "
)
NEGATIONS = _phrases("नहीं", "नही", "nahi", "nahin", "nai", "no")
TAG = _phrases("ना", "na")  # also a question tag, as in "आया ना"
AGREE = _phrases("हाँ", "हा", "haan", "han", "yes")
ARRIVED = _phrases(
    "जी", "आया", "आ गया", "आ गई", "आ गए", "पहुंच गया", "ji", "aaya", "aya", "aa gaya", "aa gya", "aa gayi",
    "a gaya", "came",
)  # fmt: skip
EXTRA = {
    "arrived": (ARRIVED, []),
    "clean": (_phrases("साफ", "ठीक", "जी", "saaf", "saf", "theek", "thik", "ji"),
              _phrases("गंदा", "गंदी", "ganda", "gandi", "dirty")),
    "confirm": (_phrases("सही", "ठीक", "जी", "sahi", "theek", "thik", "ji", "correct"), _phrases("गलत", "galat", "wrong")),
}  # fmt: skip


FILLER = {w for item in ("हम्म", "हम", "हूँ", "उम्म", "अं", "हेलो", "हैलो", "hmm", "hm", "um", "uh", "mm", "hello")
          for w in words(item)}  # fmt: skip


def only_filler(text: str) -> bool:
    """A grunt or a "hello" is not an answer, whatever a model makes of it."""
    return all(word in FILLER for word in words(text))


def yes_no(text: str, step: str = "arrived") -> str:
    tokens = words(text)
    tokens = IDIOM.sub(" ", f" {' '.join(tokens)} ").split()
    if _found(tokens, DOUBT):
        return "unsure"
    more_yes, more_no = EXTRA[step]
    agrees = _found(tokens, AGREE)
    # "no" is looked for first, since "नहीं आया" contains "आया".
    if _found(tokens, NEGATIONS + more_no):
        return "unsure" if agrees else "no"
    yes = agrees or _found(tokens, more_yes)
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
