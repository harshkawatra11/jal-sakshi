"""Hash-chained ledger. Limit: whoever can rewrite the whole chain can recompute it, so a real rollout
must publish each day's last hash somewhere else."""
import hashlib
import json

GENESIS = "0" * 64


def entry(prev: str, kind: str, body: dict) -> dict:
    core = json.dumps(
        {"prev": prev, "kind": kind, "body": body}, sort_keys=True, ensure_ascii=False, separators=(",", ":")
    )
    return {"prev": prev, "kind": kind, "body": body, "hash": hashlib.sha256(core.encode()).hexdigest()}


def append(chain: list[dict], kind: str, body: dict) -> dict:
    out = entry(chain[-1]["hash"] if chain else GENESIS, kind, body)
    chain.append(out)
    return out


def first_break(chain: list[dict]) -> int | None:
    prev = GENESIS
    for i, e in enumerate(chain):
        if e["prev"] != prev or entry(prev, e["kind"], e["body"])["hash"] != e["hash"]:
            return i
        prev = e["hash"]
    return None
