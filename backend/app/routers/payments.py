"""Баланс і картки водія. Усе це імітація: справжніх платежів немає.

Повного номера картки сервер не приймає й не зберігає: лише бренд і чотири останні цифри.
"""

from fastapi import APIRouter
from sqlalchemy.orm import Session

from ..charging import round2
from ..database import Db, lock
from ..errors import AppError, not_found
from ..models import Transaction, User
from ..schemas import AutoPayIn, Card, CardIn, PaymentSettings, TopUpIn, UserOut
from ..security import Driver

router = APIRouter(prefix="/payments", tags=["Оплата"])
MAX_CARDS = 5


def open_wallet(db: Session, user_id: int) -> tuple[User, PaymentSettings]:
    """Замикає водія, щоб два одночасні запити не затерли зміни один одного."""
    user = lock(db, User, user_id)
    return user, PaymentSettings.model_validate(user.payment)


def save(db: Session, user: User, payment: PaymentSettings) -> UserOut:
    user.payment = payment.model_dump(by_alias=True)
    db.commit()
    return UserOut.model_validate(user)


@router.post("/cards", status_code=201)
def add_card(data: CardIn, driver: Driver, db: Db) -> UserOut:
    user, payment = open_wallet(db, driver.id)
    if len(payment.cards) >= MAX_CARDS:
        raise AppError(409, "tooManyCards", "Забагато карток")
    number = max((card.id for card in payment.cards), default=0) + 1
    payment.cards.append(Card(id=number, brand=data.brand, last4=data.last4))
    return save(db, user, payment)


@router.delete("/cards/{card_id}")
def delete_card(card_id: int, driver: Driver, db: Db) -> UserOut:
    user, payment = open_wallet(db, driver.id)
    payment.cards = [card for card in payment.cards if card.id != card_id]
    if payment.source == str(card_id):
        payment.source = "balance"
    return save(db, user, payment)


@router.put("/auto")
def set_auto_pay(data: AutoPayIn, driver: Driver, db: Db) -> UserOut:
    """Автосписання після зарядки та звідки брати гроші."""
    user, payment = open_wallet(db, driver.id)
    if data.source != "balance" and data.source not in {str(card.id) for card in payment.cards}:
        raise not_found()
    payment.auto_pay = data.auto_pay
    payment.source = data.source
    return save(db, user, payment)


@router.post("/topup")
def top_up(data: TopUpIn, driver: Driver, db: Db) -> UserOut:
    """Поповнює баланс із картки."""
    user, payment = open_wallet(db, driver.id)
    if data.card_id not in {card.id for card in payment.cards}:
        raise not_found()
    amount = round2(data.amount)
    user.balance += amount
    db.add(Transaction(user_id=user.id, type="topup", amount=amount))
    return save(db, user, payment)
