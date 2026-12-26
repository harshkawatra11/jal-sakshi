import json

from app.engine.types import Answer, Bill, Village, public


def test_answer_key_never_leaves():
    v = Village("a", "A", "ए", 27.0, 70.0, 100, 50, 9000, 4000, 500, true_l=1.0)
    b = Bill("b1", "RJ15", "tanker", "w", "a", 8, 10, 5000, 2000, Answer("yes"), truth="no_water")
    for out in (public(v), public(b)):
        assert "true_l" not in json.dumps(out) and "truth" not in json.dumps(out)
    assert public(b)["answer"]["arrived"] == "yes"
