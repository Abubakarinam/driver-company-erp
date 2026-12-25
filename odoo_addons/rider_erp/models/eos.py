"""End-of-service award under the Saudi Labour Law (articles 84, 85 and 87).

Pure Python so it can be tested on its own.

Art. 84: half a month's wage for each of the first five years of service, and a full month's
wage for each year after that, with part years paid pro rata.
Art. 85: a worker who resigns gets one third of the award after 2 to 5 years of service,
two thirds after 5 to 10 years, the full award after 10 years, and nothing under 2 years.
Art. 87: the full award is due when the worker leaves because of force majeure, and in
the other cases that article lists. Art. 80: dismissal for serious misconduct, no award.
The wage is the last actual wage (basic plus housing and other fixed allowances).
"""
from datetime import date

EXIT_REASONS = [
    ("contract_end", "Contract ended or employer terminated (art. 84)"),
    ("resignation", "Resigned (art. 85)"),
    ("full_award", "Left for a reason under art. 87 (force majeure and the other cases)"),
    ("dismissed_art80", "Dismissed for misconduct under art. 80 (no award)"),
]


def service_years(start: date, end: date) -> float:
    """Years of service including part years, counted in days / 365."""
    if not start or not end or end < start:
        return 0.0
    return ((end - start).days + 1) / 365.0


def full_award(monthly_wage: float, years: float) -> float:
    first = min(years, 5.0)
    rest = max(years - 5.0, 0.0)
    return monthly_wage * (first * 0.5 + rest * 1.0)


def resignation_share(years: float) -> float:
    if years < 2:
        return 0.0
    if years < 5:
        return 1 / 3
    if years < 10:
        return 2 / 3
    return 1.0


def end_of_service(monthly_wage: float, start: date, end: date, reason: str) -> dict:
    years = service_years(start, end)
    award = full_award(monthly_wage, years)
    if reason == "resignation":
        share = resignation_share(years)
    elif reason == "dismissed_art80":
        share = 0.0
    else:
        share = 1.0
    return {
        "years": round(years, 4),
        "full_award": round(award, 2),
        "share": share,
        "amount": round(award * share, 2),
    }
