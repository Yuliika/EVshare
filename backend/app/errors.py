"""Помилки, зрозумілі сайту: {"code": "slotTaken", "message": "..."}.

Сайт показує текст за полем code зі своїх словників українською або англійською.
"""


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def not_found() -> AppError:
    return AppError(404, "notFound", "Запис не знайдено")


def invalid_data(message: str = "Неправильні дані") -> AppError:
    return AppError(422, "invalidData", message)


def bad_image() -> AppError:
    return AppError(422, "badImage", "Потрібне зображення JPG, PNG або WebP")


def booking_inactive() -> AppError:
    return AppError(409, "bookingInactive", "Бронювання вже не діє")
