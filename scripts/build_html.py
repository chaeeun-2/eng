#!/usr/bin/env python3
"""data/vocab.jsonl + web/(page.html · style.css · app.js · stat.js) -> views/wordlist.html 생성.

퀴즈 단어장 한 파일. 화면을 고칠 때는 web/ 을 고치고 다시 빌드한다.
"""
import hashlib
import json
from pathlib import Path

import blanks

ROOT = Path(__file__).resolve().parent.parent
VOCAB = ROOT / "data" / "vocab.jsonl"
VIEWS = ROOT / "views"
WEB = ROOT / "web"


def load():
    return [json.loads(l) for l in VOCAB.read_text(encoding="utf-8").splitlines() if l.strip()]


def item(e):
    """화면에 쓰는 칸만 남긴다. 예문은 (앞 a · 빈칸 b · 뒤 c)로 나눈다. b 가 없으면 빈칸을 못 찾은 문장."""
    sents = []
    for s in e["sentences"]:
        got = blanks.find(e, s)
        row = {"a": got[0], "b": got[1], "c": got[2]} if got else {"a": s["en"]}
        row["ko"] = s["ko"]
        if s.get("note"):
            row["note"] = s["note"]
        sents.append(row)
    out = {"id": e["id"], "w": e["word"], "pos": e["pos"], "ko": e["meaning_ko"], "def": e.get("meaning_en"),
           "ipa": e.get("ipa"), "level": e.get("level"), "reg": e.get("register", "neutral"), "at": e["added_at"],
           "s": sents, "syn": e.get("synonyms"), "cf": e.get("confusables"), "tags": e.get("tags")}
    return {k: v for k, v in out.items() if v}


def main():
    entries = load()
    # 최근 등록순 — 같은 날 넣은 것은 뒷줄이 더 최근이다
    order = sorted(range(len(entries)), key=lambda i: (entries[i]["added_at"], i), reverse=True)
    items = [item(entries[i]) for i in order]
    icon = VIEWS / "icons" / "icon-180.png"   # 아이콘이 바뀌면 주소도 바뀌어야 iPhone 이 새로 받는다
    icon_v = hashlib.sha256(icon.read_bytes()).hexdigest()[:8] if icon.exists() else "1"
    data = json.dumps(items, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    doc = (WEB / "page.html").read_text(encoding="utf-8")
    for key, val in (("__ICON__", icon_v), ("__CSS__", (WEB / "style.css").read_text(encoding="utf-8")),
                     ("__JS__", "".join((WEB / f).read_text(encoding="utf-8") for f in ("app.js", "stat.js"))), ("__DATA__", data)):
        doc = doc.replace(key, val)
    VIEWS.mkdir(exist_ok=True)
    (VIEWS / "wordlist.html").write_text(doc, encoding="utf-8")

    # 홈 화면 위젯(클로드 위젯 등)이 읽는 작은 파일 — 단어 · 뜻 · 예문 하나
    rows = [{"word": e["word"], "meaning": e["meaning_ko"], "example": e["sentences"][0]["en"],
             "example_ko": e["sentences"][0]["ko"]} for e in (entries[i] for i in order)]
    (VIEWS / "widget.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")

    none = [x["w"] for x in items if not any(s.get("b") for s in x["s"])]
    print(f"wrote views/wordlist.html ({len(items)} entries)")
    if none:
        print(f'  ! 빈칸을 뚫을 예문이 없는 단어 {len(none)}개 — 뜻만 보고 고르는 문제로 나온다. '
              f'예문에 "blank" 를 적어 주면 된다: {", ".join(none)}')


if __name__ == "__main__":
    main()
