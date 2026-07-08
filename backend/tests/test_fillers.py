from app.edl import Word
from app.fillers import classification_prompt, detect_fillers, parse_classification


def w(word, start, end, excluded=False):
    return Word(word=word, start=start, end=end, excluded=excluded)


def test_vocalized_fillers_high_confidence():
    words = [w("Um,", 0.0, 0.2), w("hello", 0.3, 0.6), w("uh", 0.8, 0.9)]
    cands = detect_fillers(words)
    assert [c["text"] for c in cands] == ["Um,", "uh"]
    assert all(c["confidence"] == "high" for c in cands)


def test_context_fillers_low_confidence():
    words = [w("I", 0, 0.1), w("like", 0.1, 0.3), w("pizza", 0.4, 0.7)]
    cands = detect_fillers(words)
    assert len(cands) == 1
    assert cands[0]["text"] == "like"
    assert cands[0]["confidence"] == "low"


def test_phrase_filler_you_know():
    words = [w("it's", 0, 0.2), w("you", 0.3, 0.4), w("know", 0.45, 0.6), w("fine", 0.7, 1.0)]
    cands = detect_fillers(words)
    phrase = [c for c in cands if c["reason"] == "phrase filler"]
    assert len(phrase) == 1
    assert phrase[0]["text"] == "you know"
    assert phrase[0]["indices"] == [1, 2]


def test_phrase_not_matched_across_long_pause():
    words = [w("you", 0.0, 0.2), w("know", 2.0, 2.2)]
    assert not [c for c in detect_fillers(words) if c["reason"] == "phrase filler"]


def test_excluded_words_skipped():
    words = [w("um", 0, 0.2, excluded=True)]
    assert detect_fillers(words) == []


def test_extra_terms():
    words = [w("basically", 0, 0.4)]
    cands = detect_fillers(words, extra_terms={"basically"})
    assert cands[0]["confidence"] == "high"


def test_classification_prompt_marks_candidate():
    words = [w("I", 0, 0.1), w("like", 0.1, 0.3), w("pizza", 0.4, 0.7)]
    cands = detect_fillers(words)
    prompt = classification_prompt(words, cands)
    assert "[[like]]" in prompt
    assert "1." in prompt


def test_parse_classification():
    cands = [{"text": "like"}, {"text": "so"}, {"text": "well"}]
    decided = parse_classification("1: REMOVE\n2: KEEP\ngarbage", cands)
    assert [d["verdict"] for d in decided] == ["REMOVE", "KEEP", "KEEP"]
