#!/usr/bin/env python3
"""예문에서 표제어가 들어 있는 자리를 찾는다 — 퀴즈가 그 자리를 빈칸으로 만든다.

활용형(ran into, scolding)과 one's · someone 자리까지 스스로 찾는다. 못 찾는 문장은
vocab.jsonl 의 그 예문에 "blank": "빈칸으로 만들 부분" 을 적어 준다(예문에 그대로 있는 글자여야 한다).
직접 실행하면 빈칸을 못 찾은 예문을 보여 준다.
"""
import json
import re
from pathlib import Path

VOCAB = Path(__file__).resolve().parent.parent / "data" / "vocab.jsonl"

IRREGULAR = {
    "be": "am is are was were been being", "have": "has had having", "do": "does did done doing",
    "go": "went gone", "take": "took taken", "make": "made", "come": "came", "run": "ran", "fall": "fell fallen",
    "get": "got gotten", "give": "gave given", "keep": "kept", "let": "let", "lie": "lay lain lying", "lose": "lost",
    "see": "saw seen", "say": "said", "seek": "sought", "set": "set", "shrink": "shrank shrunk shrunken", "sit": "sat",
    "speak": "spoke spoken", "stand": "stood", "strive": "strove striven", "swear": "swore sworn", "tear": "tore torn",
    "tell": "told", "think": "thought", "throw": "threw thrown", "undertake": "undertook undertaken", "wear": "wore worn",
    "write": "wrote written", "bear": "bore borne born", "beg": "begged", "bind": "bound", "break": "broke broken",
    "bring": "brought", "build": "built", "burst": "burst", "catch": "caught", "choose": "chose chosen", "cling": "clung",
    "deal": "dealt", "draw": "drew drawn", "drive": "drove driven", "eat": "ate eaten", "feel": "felt", "find": "found",
    "forgive": "forgave forgiven", "grow": "grew grown", "hold": "held", "know": "knew known", "lead": "led",
    "leave": "left", "mean": "meant", "meet": "met", "pay": "paid", "put": "put", "rise": "rose risen", "send": "sent",
    "shake": "shook shaken", "slip": "slipped", "spend": "spent", "stick": "stuck", "strike": "struck stricken",
    "sweep": "swept", "swing": "swung", "teach": "taught", "win": "won", "wind": "wound", "withdraw": "withdrew withdrawn",
    "withhold": "withheld", "withstand": "withstood", "overcome": "overcame", "begin": "began begun", "sell": "sold",
}
POSS = r"(?:my|your|his|her|our|their|its|one's|(?:the )?[\w-]+['’]s)"
SELF = r"(?:myself|yourself|himself|herself|ourselves|yourselves|themselves|itself|oneself)"
SOMEONE = r"(?:me|you|him|her|us|them|it|someone|anyone|everyone|(?:the |my |your |his |her |our |their )?[\w-]+)"


def plural(t):
    """명사 — 단수 · 복수만. purse(핸드백)에 pursed her lips 가 걸리지 않게 한다."""
    return {t, t + "s", t + "es"} | ({t[:-1] + "ies"} if t.endswith("y") else set())


def forms(t):
    """낱말 하나의 활용형 후보. 없는 꼴이 섞여도 예문에 나오지 않으니 해가 없다."""
    out = {t, t + "s", t + "es", t + "d", t + "ed", t + "ing"}
    out |= set(IRREGULAR.get(t, "").split())
    if t.endswith("e"):
        out |= {t[:-1] + "ing"}
    if t.endswith("y"):
        out |= {t[:-1] + "ies", t[:-1] + "ied"}
    if re.search(r"[aeiou][bcdfgklmnprtvz]$", t):
        out |= {t + t[-1] + "ed", t + t[-1] + "ing"}
    return out


def token(t, inflect=forms):
    low = t.lower()
    if low in ("one's", "someone's", "somebody's"):
        return POSS
    if low in ("oneself", "yourself"):
        return SELF
    if low in ("someone", "somebody", "sb"):
        return SOMEONE
    return "(?:" + "|".join(sorted(map(re.escape, inflect(low)), key=len, reverse=True)) + ")"


def pattern(tokens, inflect=forms):
    return re.compile(r"(?<![\w'’-])" + r"[\s,]+".join(token(t, inflect) for t in tokens) + r"(?![\w-])", re.I)


def find(entry, sent):
    """예문을 (앞, 빈칸, 뒤)로 나눈다. 못 찾으면 None. entry · sent 는 vocab.jsonl 의 단어와 예문."""
    word, en = entry["word"], sent["en"]
    # 뜻에 (동사)가 함께 적힌 명사 · 형용사는 동사 활용형도 받는다
    pos, both = entry["pos"], "동사" in entry["meaning_ko"]
    inflect = forms if both else plural if pos == "n" else (lambda t: {t}) if pos in ("adj", "adv") else forms
    if sent.get("blank"):
        i = en.find(sent["blank"])
        return None if i < 0 else (en[:i], sent["blank"], en[i + len(sent["blank"]):])
    toks = re.sub(r"\([^)]*\)", " ", word).split()
    if not toks or re.search(r"[~+가-힣…/]", word):
        return None
    tries = [toks]
    if len(toks) > 1 and toks[0].lower() == "be":
        tries.append(toks[1:])
    for t in tries:
        hits = list(pattern(t, inflect).finditer(en))
        if len(hits) == 1:
            m = hits[0]
            return en[:m.start()], m.group(), en[m.end():]
        if hits:                       # 두 번 나오면 남은 하나가 답을 보여 준다
            return None
    return None


if __name__ == "__main__":
    none, some = [], []
    for line in VOCAB.read_text(encoding="utf-8").splitlines():
        e = json.loads(line)
        got = [find(e, s) for s in e["sentences"]]
        if not any(got):
            none.append(e)
        some += [(e["word"], s["en"]) for s, g in zip(e["sentences"], got) if not g]
    print(f"빈칸을 못 찾은 예문 {len(some)}개 · 쓸 수 있는 예문이 하나도 없는 단어 {len(none)}개")
    for e in none:
        print(f"- {e['word']}")
        for s in e["sentences"]:
            print(f"    {s['en']}")
