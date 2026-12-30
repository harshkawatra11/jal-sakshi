import unicodedata

import pytest

from app.voice.keywords import fill_level, words, yes_no


@pytest.mark.parametrize(
    "text",
    [
        "नहीं आया",
        "अभी तक नहीं",
        "नही आया",
        "टैंकर आया ही नहीं",
        "आया तो नहीं",
        "जी नहीं",
        "ना",
        "nahi aaya",
        "Nahin, abhi tak nahi",
        "no",
        "कोई टैंकर नहीं आया",
    ],
)
def test_no_replies(text):
    assert yes_no(text) == "no"


@pytest.mark.parametrize(
    "text",
    [
        "हाँ आ गया",
        "हां",
        "जी",
        "जी हाँ, आया था",
        "आ गया है",
        "haan ji aa gaya",
        "han aya tha",
        "Yes, it came.",
        "हाँ आ गया, कोई दिक्कत नहीं",
    ],
)
def test_yes_replies(text):
    assert yes_no(text) == "yes"


@pytest.mark.parametrize(
    "text",
    [
        "पता नहीं",
        "नहीं पता",
        "मालूम नहीं",
        "pata nahi",
        "I don't know",
        "शायद आया",
        "",
        "   ",
        "...।",
        "खर्र खर्र हम्म",
        "मौसम अच्छा है",
        "आया ना",
        "हाँ, नहीं",
    ],
)
def test_unsure_replies(text):
    assert yes_no(text) == "unsure"


@pytest.mark.parametrize("text", ["जीप खड़ी है", "पुराना पानी", "नायक गया", "notice", "jile mein"])
def test_words_inside_other_words_do_not_count(text):
    assert yes_no(text) == "unsure"


def test_chandrabindu_and_nukta_spellings_are_the_same_word():
    assert words("हाँ") == words("हां")
    assert words("थोड़ा") == words(unicodedata.normalize("NFD", "थोड़ा")) == words("थोडा")
    assert words("\u095b") == words("ज")  # precomposed nukta letter
    assert words("आया।") == ["आया"]


def test_clean_step_words():
    assert yes_no("साफ है", step="clean") == "yes"
    assert yes_no("साफ़ नहीं है", step="clean") == "no"
    assert yes_no("गंदा है", step="clean") == "no"
    assert yes_no("साफ है", step="arrived") == "unsure"


def test_confirm_step_words():
    assert yes_no("सही है", step="confirm") == "yes"
    assert yes_no("गलत है", step="confirm") == "no"


@pytest.mark.parametrize(
    "text,level",
    [
        ("पूरा भरा है", "full"),
        ("poori bhari hai", "full"),
        ("आधी टंकी", "half"),
        ("aadha", "half"),
        ("थोड़ा सा है", "little"),
        ("थोडा", "little"),
        ("thoda hai", "little"),
        ("खाली है", "little"),
        ("पूरा नहीं, आधा है", "half"),
        ("पूरा नहीं भरा", "unknown"),
        ("आधे से भी कम", "unknown"),
        ("पता नहीं", "unknown"),
        ("", "unknown"),
        ("कमरा", "unknown"),
    ],
)
def test_fill_level(text, level):
    assert fill_level(text) == level


@pytest.mark.parametrize(
    "text",
    ["हेलो, आवाज़ नहीं आ रही", "सुनाई नहीं दे रहा", "awaaz nahi aa rahi", "कहाँ आया", "अभी इंतज़ार है", "kahan aaya"],
)
def test_bad_line_and_complaints_are_asked_again(text):
    assert yes_no(text) == "unsure"


@pytest.mark.parametrize("text", [
    "मैं पक्का नहीं कह सकता", "पक्का नहीं है", "नहीं कह सकती जी", "main keh nahi sakta", "pakka nahi keh sakte",
])  # fmt: skip
def test_cannot_say_for_sure_is_not_a_no(text):
    assert yes_no(text) == "unsure"
