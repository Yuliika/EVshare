"""Міста, у яких є станції. Назви різними мовами лежать у словниках сайту."""

from math import cos, radians
from typing import Literal, get_args

City = Literal[
    "lviv", "kyiv", "ivanoFrankivsk", "ternopil", "uzhhorod", "odesa", "kharkiv", "dnipro"
]  # fmt: skip

# Центри міст: широта й довгота. Такий самий список має сайт (frontend/src/utils/cities.ts)
CENTERS: dict[City, tuple[float, float]] = {
    "lviv": (49.8397, 24.0297),
    "kyiv": (50.4501, 30.5234),
    "ivanoFrankivsk": (48.9226, 24.7111),
    "ternopil": (49.5535, 25.5948),
    "uzhhorod": (48.6208, 22.2879),
    "odesa": (46.4825, 30.7233),
    "kharkiv": (49.9935, 36.2304),
    "dnipro": (48.4647, 35.0462),
}
assert set(CENTERS) == set(get_args(City))


def nearest_city(lat: float, lng: float) -> City:
    """Місто, центр якого найближче до точки."""

    def distance(city: City) -> float:
        city_lat, city_lng = CENTERS[city]
        # Що далі від екватора, то коротший градус довготи
        return (lat - city_lat) ** 2 + ((lng - city_lng) * cos(radians(lat))) ** 2

    return min(CENTERS, key=distance)
