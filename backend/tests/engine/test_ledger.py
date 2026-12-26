import copy

from app.engine.ledger import GENESIS, append, entry, first_break


def chain():
    out = []
    for i in range(4):
        append(out, "bill", {"id": f"B-{i}", "rupees": 2000, "note": "पानी"})
    return out


def test_an_untouched_chain_has_no_break():
    c = chain()
    assert first_break(c) is None and c[0]["prev"] == GENESIS and c[2]["prev"] == c[1]["hash"]


def test_editing_any_past_entry_is_found_at_its_index():
    for i in range(4):
        c = chain()
        c[i]["body"]["rupees"] = 9000
        assert first_break(c) == i


def test_rehashing_one_entry_breaks_the_next():
    c = chain()
    body = copy.deepcopy(c[1]["body"]) | {"rupees": 1}
    c[1] = entry(c[1]["prev"], c[1]["kind"], body)
    assert first_break(c) == 2
