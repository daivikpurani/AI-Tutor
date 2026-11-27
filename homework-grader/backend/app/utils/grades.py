"""Grade helpers shared by models, services and API serializers."""

_LETTER_CUTOFFS = [
    (93, "A"), (90, "A-"), (87, "B+"), (83, "B"), (80, "B-"), (77, "C+"),
    (73, "C"), (70, "C-"), (67, "D+"), (63, "D"), (60, "D-"),
]


def letter_grade(percentage: float) -> str:
    for cutoff, letter in _LETTER_CUTOFFS:
        if percentage >= cutoff:
            return letter
    return "F"


def percentage(score: float, max_score: float) -> float:
    return round(score / max_score * 100, 1) if max_score else 0.0
