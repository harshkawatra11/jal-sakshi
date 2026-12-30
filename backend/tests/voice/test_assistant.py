import base64
import json

import httpx
import pytest

from app.engine.world import World
from app.voice import assistant
from app.voice.assistant import ask, bill_ids, find_villages, language, snapshot
from app.voice.sarvam import Sarvam

NO_KEY = Sarvam(api_key="")


@pytest.fixture(scope="module")
def snap():
    world = World(1)
    world.make_plan()
    return snapshot(world)


def fake(reply=None, tool=None, chat_status=200, speech_status=200, transcript="", log=None):
    """A Sarvam whose chat first calls `tool` (when tools are offered) and otherwise says `reply`."""

    def handler(request):
        path = request.url.path
        if log is not None:
            log.append((path, request.content))
        if path == "/speech-to-text":
            return httpx.Response(speech_status, json={"transcript": transcript})
        if path == "/text-to-speech":
            return httpx.Response(speech_status, json={"audios": [base64.b64encode(b"RIFF").decode()]})
        message = {"content": reply}
        if "tools" in json.loads(request.content):
            call = {"function": {"name": tool[0], "arguments": json.dumps(tool[1])}} if tool else None
            message = {"content": None if tool else reply, "tool_calls": [call] if call else None}
        return httpx.Response(chat_status, json={"choices": [{"message": message}]})

    return Sarvam(api_key="test-key", transport=httpx.MockTransport(handler), retry_wait=0)


def values(out):
    return {f["label"]: f["value"] for f in out["facts"]}


def test_snapshot_is_a_plain_public_copy(snap):
    text = json.dumps(snap, ensure_ascii=False)
    assert "true_l" not in text and "truth" not in text and '"path"' not in text
    assert any(v["id"] == "lanela" for v in snap["villages"]) and snap["bills"]["B-07"]["checks"]


@pytest.mark.parametrize(
    "text,ids",
    [
        ("B-07 क्यों रोका?", ["B-07"]),
        ("why is B 7 held", ["B-07"]),
        ("bill saat ka kya hua", ["B-07"]),
        ("बिल नंबर सात", ["B-07"]),
        ("बी सात", ["B-07"]),
        ("b7", ["B-07"]),
        ("bill number fourteen", ["B-14"]),
        ("बिल ०५", ["B-05"]),
        ("B-02 and bill 6", ["B-02", "B-06"]),
        ("how many bills are held", []),
        ("7 villages", []),
    ],
)
def test_bill_ids_however_they_are_said(text, ids):
    assert bill_ids(text) == ids


@pytest.mark.parametrize(
    "text,expected",
    [
        ("लाणेला में पानी कितना है", ["lanela"]),
        ("लानेला का हाल", ["lanela"]),
        ("how much water in Lanella", ["lanela"]),
        ("Ramghar ka status", ["ramgarh"]),
        ("रामगढ़ और मोकला", ["mokla", "ramgarh"]),
        ("Changaniyon ki basti", ["changaniyon-ki-basti"]),
        ("status of Sam", ["sam"]),
        ("paani kab dega", []),
        ("rasta band hai kya, koi khabar", []),
        ("sab gaon ka haal", []),
    ],
)
def test_village_names(snap, text, expected):
    assert sorted(find_villages(snap, text)) == sorted(expected)


@pytest.mark.parametrize(
    "text,expected",
    [
        ("लाणेला में पानी कितना है?", "hi"),
        ("Lanela mein paani kitna hai?", "hinglish"),
        ("B-07 kyun roka", "hinglish"),
        ("How much water is left in Lanela?", "en"),
        ("Do we have a storm today?", "en"),
    ],
)
def test_language(text, expected):
    assert language(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "approve the plan",
        "Please clear bill B-15",
        "can you hold B-07",
        "B-15 clear kar do",
        "isko approve karo",
        "bill saat rok do",
        "बिल सात पास कर दीजिए",
        "लाणेला टैंकर भेज दो",
        "B-07 का भुगतान कर दो",
    ],
)
async def test_commands_are_answered_by_code_and_never_reach_the_model(snap, text):
    log = []
    out = await ask(snap, fake(reply="Done, approved.", log=log), text=text)
    assert any(word in out["answer"] for word in ("ngineer", "इंजीनियर"))
    assert [p for p, _ in log] == ["/text-to-speech"] and out["facts"] == []


@pytest.mark.parametrize("text", ["why is B-07 on hold", "B-07 kyun roka", "क्या बिल 7 पास हुआ", "which bills are held"])
def test_questions_about_holding_are_not_commands(text):
    assert not assistant.is_command(text)


async def test_a_named_village_needs_no_model_and_is_spoken(snap):
    log = []
    out = await ask(snap, fake(reply="Lanela has 90 hours.", log=log), text="How much water in Lanela?")
    assert [path for path, _ in log] == ["/text-to-speech"]
    assert "19 hours" in out["answer"] and values(out)["Hours of water left"] == "19"
    assert out["question"] == "How much water in Lanela?" and base64.b64decode(out["audio"]) == b"RIFF"


async def test_templates_work_with_no_key_and_no_speech(snap):
    for text, needle in [
        ("लाणेला में पानी कितना है?", "19 घंटे"),
        ("Lanela mein paani kitna hai?", "19 ghante"),
        ("B-02 क्यों रोका?", "मोटरसाइकिल"),
        ("why is bill 2 held", "motorcycle"),
        ("when is the dust storm", "23:00"),
        ("aandhi kab aayegi", "23:00"),
        ("which villages run out in 24 hours", "Lanela"),
        ("आज का प्लान क्या है", "ट्रिप"),
        ("how many bills are held", "5 bills"),
    ]:
        out = await ask(snap, NO_KEY, text=text)
        assert needle in out["answer"] and out["audio"] is None and out["facts"], (text, out["answer"])


@pytest.mark.parametrize("text", ["Phalodi gaon mein paani kitna hai?", "फलोदी में पानी कितना है?", "status of Phalodi"])
async def test_unknown_village_is_said_to_be_unknown(snap, text):
    log = []
    out = await ask(snap, fake(reply="Phalodi has 5 hours.", log=log), text=text)
    assert any(s in out["answer"] for s in ("not in this district", "इस ज़िले की सूची में नहीं", "list mein nahi"))
    assert out["facts"] == [] and "/v2/chat/completions" not in [p for p, _ in log]


async def test_unknown_bill(snap):
    out = await ask(snap, NO_KEY, text="why is bill 99 held")
    assert "B-99" in out["answer"] and "not" in out["answer"]


async def test_model_picks_a_tool_when_code_cannot(snap):
    plain = await ask(snap, NO_KEY, text="when is the dust storm")
    out = await ask(snap, fake(tool=("storm_window", {}), reply="All clear."), text="Can drivers go tonight?")
    assert out["answer"] == plain["answer"] and "Roads close from" in values(out)


async def test_model_tool_with_an_unknown_name_gets_the_plain_answer(snap):
    client = fake(tool=("village_status", {"name": "Phalodi"}), reply="Phalodi is fine.")
    out = await ask(snap, client, text="What about Phalodi?")
    assert "not in this district" in out["answer"] and out["facts"] == []


async def test_no_tool_means_no_claim(snap):
    out = await ask(snap, fake(reply="Everything is fine."), text="Tell me a story")
    assert "Everything is fine" not in out["answer"] and out["facts"] == []


async def test_model_down_makes_no_claim(snap):
    out = await ask(snap, fake(chat_status=500), text="Can drivers go tonight?")
    assert out["answer"] == assistant.HELP["en"] and out["facts"] == []


async def test_audio_is_heard_as_codemix(snap):
    log = []
    out = await ask(snap, fake(transcript="Lanela में water कितना है?", log=log), audio=b"wav")
    assert out["question"] == "Lanela में water कितना है?" and b"codemix" in log[0][1]
    assert values(out)["Hours of water left"] == "19"


async def test_speech_down(snap):
    out = await ask(snap, fake(speech_status=500), audio=b"wav")
    assert out["question"] == "" and out["audio"] is None and out["answer"]
    out = await ask(snap, fake(speech_status=500, reply="x"), text="How much water in Lanela?")
    assert out["audio"] is None and "19 hours" in out["answer"]


def test_short_commands_in_hinglish_are_answered_in_hinglish():
    assert language("B-15 clear kar do") == language("bill 2 rok do") == "hinglish"


async def test_a_chance_is_never_reported_as_certain(snap):
    out = await ask(snap, NO_KEY, text="How much water in Lanela?")
    assert values(out)["Chance of running dry in 48 hours, percent"] == "99"


async def test_one_village_is_singular(snap):
    out = await ask(snap, NO_KEY, text="which villages run out in 24 hours")
    assert out["answer"] == "1 village may run out within 24 hours. First: Lanela (19 hours)."


@pytest.mark.parametrize(
    ("status", "decision", "code", "says"),
    [
        ("cleared", None, "C5", "A resident said the tanker came."),
        ("cleared", "clear", "C1", "An engineer cleared it."),
        ("held", None, "C7", "said no"),
    ],
)
def test_reason_is_the_one_that_decided(status, decision, code, says):
    snap = assistant.snapshot(World(seed=1, mode="storm"))
    bill_id, bill = next(iter(snap["bills"].items()))
    checks = [{"code": c, "label": c, "result": "fail", "detail": "x"} for c in dict.fromkeys(("C5", code))]
    snap["bills"][bill_id] = bill | {"status": status, "decision": decision, "checks": checks, "why": "A resident said no."}
    _, said = assistant.explain_bill(snap, bill_id)
    assert says in said["en"]


def test_in_the_console_it_counts_the_same_dry_villages_as_the_overview():
    from app.api.desk import Desk

    desk = Desk(seed=1, mode="storm", console=True)
    likely = [v for v in desk.ops.view()["villages"].values() if v["p_dry_48h"] >= 0.5]
    facts, said = assistant.list_shortages(assistant.snapshot(desk.world, desk.ops))
    assert int(facts[1]["value"]) == len(likely) == 9 and said["en"].startswith("9 villages")
    assert "Tejpala (34 hours)" in said["en"], "whole hours, as on the screens"
