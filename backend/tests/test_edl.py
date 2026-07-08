import pytest

from app.edl import (
    Word,
    detect_gaps,
    excluded_intervals,
    kept_ranges,
    merge_intervals,
    source_to_virtual,
    virtual_duration,
    virtual_to_source,
)


def w(word, start, end, excluded=False):
    return Word(word=word, start=start, end=end, excluded=excluded)


SENTENCE = [
    w("hello", 0.5, 0.9),
    w("um", 1.0, 1.2, excluded=True),
    w("world", 1.4, 1.8),
    w("this", 2.0, 2.3),
    w("is", 2.35, 2.5, excluded=True),
    w("a", 2.55, 2.6, excluded=True),
    w("test", 2.8, 3.2),
]
DURATION = 4.0


class TestMergeIntervals:
    def test_overlapping(self):
        assert merge_intervals([(0, 2), (1, 3), (5, 6)]) == [(0, 3), (5, 6)]

    def test_epsilon_joins_near_intervals(self):
        assert merge_intervals([(0, 1), (1.2, 2)], epsilon=0.3) == [(0, 2)]

    def test_drops_empty(self):
        assert merge_intervals([(2, 2), (3, 1)]) == []


class TestExcludedIntervals:
    def test_single_word(self):
        spans = excluded_intervals(SENTENCE)
        assert (1.0, 1.2) in spans

    def test_consecutive_excluded_words_merge_across_gap(self):
        # "is" (2.35-2.5) and "a" (2.55-2.6) merge including the 0.05s gap
        spans = excluded_intervals(SENTENCE)
        assert (2.35, 2.6) in spans

    def test_kept_word_breaks_merge(self):
        words = [
            w("x", 0.0, 0.5, excluded=True),
            w("keep", 0.6, 0.7),
            w("y", 0.8, 1.0, excluded=True),
        ]
        assert excluded_intervals(words) == [(0.0, 0.5), (0.8, 1.0)]

    def test_gap_exclusions_merged_in(self):
        spans = excluded_intervals(SENTENCE, gap_exclusions=[(3.2, 4.0)])
        assert spans[-1] == (3.2, 4.0)


class TestKeptRanges:
    def test_complement(self):
        kept = kept_ranges(SENTENCE, DURATION)
        assert kept == [(0.0, 1.0), (1.2, 2.35), (2.6, 4.0)]

    def test_nothing_excluded(self):
        words = [w("a", 0, 1), w("b", 1, 2)]
        assert kept_ranges(words, 5.0) == [(0.0, 5.0)]

    def test_everything_excluded(self):
        words = [w("a", 0, 5, excluded=True)]
        assert kept_ranges(words, 5.0) == []

    def test_tiny_slivers_dropped(self):
        words = [
            w("a", 0.0, 2.0, excluded=True),
            w("b", 2.02, 4.0, excluded=True),  # merged: join_gap covers 0.02
        ]
        assert kept_ranges(words, 4.01, min_range=0.05) == []


class TestTimeMapping:
    kept = [(0.0, 1.0), (1.2, 2.35), (2.6, 4.0)]

    def test_virtual_duration(self):
        assert virtual_duration(self.kept) == pytest.approx(1.0 + 1.15 + 1.4)

    def test_roundtrip(self):
        for t in (0.0, 0.5, 1.1, 2.0, 3.5):
            v = source_to_virtual(virtual_to_source(t, self.kept), self.kept)
            assert v == pytest.approx(t, abs=1e-9)

    def test_virtual_to_source_second_range(self):
        # virtual 1.5 = 1.0 into range 2 → source 1.2 + 0.5
        assert virtual_to_source(1.5, self.kept) == pytest.approx(1.7)

    def test_source_inside_excluded_maps_to_resume_point(self):
        # source 1.1 is excluded; playback resumes at virtual 1.0
        assert source_to_virtual(1.1, self.kept) == pytest.approx(1.0)

    def test_clamps(self):
        assert virtual_to_source(99, self.kept) == 4.0
        assert virtual_to_source(-1, self.kept) == 0.0
        assert source_to_virtual(99, self.kept) == pytest.approx(3.55)


class TestDetectGaps:
    def test_finds_long_gap(self):
        words = [w("a", 0.0, 1.0), w("b", 3.0, 3.5)]
        assert detect_gaps(words, threshold=1.0) == [(1.0, 3.0)]

    def test_keep_padding(self):
        words = [w("a", 0.0, 1.0), w("b", 3.0, 3.5)]
        assert detect_gaps(words, threshold=1.0, keep=0.25) == [(1.25, 2.75)]

    def test_ignores_short_gaps(self):
        words = [w("a", 0.0, 1.0), w("b", 1.5, 2.0)]
        assert detect_gaps(words, threshold=1.0) == []

    def test_excluded_words_do_not_shield_gaps(self):
        words = [w("a", 0.0, 1.0), w("um", 2.0, 2.2, excluded=True), w("b", 4.0, 4.5)]
        assert detect_gaps(words, threshold=1.0) == [(1.0, 4.0)]

    def test_leading_and_trailing_silence(self):
        words = [w("a", 2.0, 2.5)]
        assert detect_gaps(words, threshold=1.0, duration=6.0) == [(0.0, 2.0), (2.5, 6.0)]
