from app.voice import call


def test_an_unconfirmed_call_claims_nothing():
    state = call.start("98xxxxxx12")
    for key in ("2", "3", "2", "2", "3", "2"):  # no, little, rejected; again; rejected
        step = call.advance(state, key=key)
    assert step.done
    a = step.answer
    assert (a.arrived, a.fill, a.clean, a.confidence) == ("unsure", "unknown", "unknown", 0.0)
