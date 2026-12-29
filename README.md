# EVshare

Курсова робота: шеринг зарядних станцій для електромобілів у Львові. Пошук станцій, бронювання слота з утриманням на 5 хвилин, зарядка в реальному часі, кабінети водія, власника станції та адміністратора.

## Склад проєкту

| Папка | Що це | Стан |
| --- | --- | --- |
| `frontend/` | Сайт: React, TypeScript, Vite | Готово |
| `backend/` | Сервер: Python, FastAPI, SQLAlchemy | Готово |
| `database/` | База даних: MySQL 8 | Готово |
| `simulator/` | Симулятор зарядної станції: Node.js | Заплановано |

Сайт надсилає запити серверу, а сервер читає й змінює базу даних.

## Перше налаштування (Windows, PowerShell)

Потрібні [Node.js](https://nodejs.org), [Python 3.12](https://www.python.org/downloads/) або новіший і MySQL 8. Команди виконуйте з папки проєкту.

### 1. Встановити MySQL 8

```powershell
winget install --id Oracle.MySQL
```

Або завантажте MySQL Community Server 8.4 (MSI) з https://dev.mysql.com/downloads/mysql/.

Після встановлення відкрийте з меню «Пуск» програму **MySQL Configurator**. Усі налаштування лишіть стандартними (порт 3306, запуск як служба Windows), придумайте й запам'ятайте пароль користувача `root`.

Щоб у поточному вікні PowerShell працювала команда `mysql`:

```powershell
$env:Path += ";C:\Program Files\MySQL\MySQL Server 8.4\bin"
mysql --version
```

### 2. Створити базу

Кожна команда запитає пароль `root`:

```powershell
mysql -u root -p --default-character-set=utf8mb4 -e "source database/schema.sql"
mysql -u root -p --default-character-set=utf8mb4 -e "source database/seed.sql"
```

`schema.sql` створює базу `evshare_db` і 8 таблиць, `seed.sql` додає тестові дані (запускайте його один раз).

Тепер створіть для сервера окремого користувача бази. Увійдіть командою `mysql -u root -p` і виконайте, вписавши свій пароль:

```sql
CREATE USER 'evshare'@'localhost' IDENTIFIED BY 'ваш_пароль';
GRANT SELECT, INSERT, UPDATE, DELETE ON evshare_db.* TO 'evshare'@'localhost';
EXIT;
```

### 3. Налаштувати сервер

```powershell
cd backend
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
```

Відкрийте `backend/.env` і впишіть:

- `DB_PASSWORD`: пароль користувача `evshare` з кроку 2;
- `JWT_SECRET`: довгий випадковий рядок. Створити його можна так: `py -c "import secrets; print(secrets.token_hex(32))"`.

Файл `.env` не потрапляє в Git, у репозиторії є лише зразок `.env.example`.

### 4. Встановити бібліотеки сайту

```powershell
cd frontend
npm install
```

## Щоденний запуск

Потрібні два вікна термінала. MySQL запускається разом із Windows.

Сервер:

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload
```

Сайт:

```powershell
cd frontend
npm run dev
```

- Сайт: http://localhost:5173
- Опис усіх запитів, які можна спробувати в браузері: http://127.0.0.1:8000/docs

## Тестові користувачі

Пароль у всіх `demo1234`. На сторінці входу є кнопки швидкого входу.

| Пошта | Роль |
| --- | --- |
| `driver@evshare.test`, `driver2@evshare.test` | Водій |
| `owner@evshare.test`, `owner2@evshare.test` | Власник станції |
| `admin@evshare.test` | Адміністратор |

## Правила бронювання

- Слот триває 30 хвилин. Після вибору він утримується 5 хвилин (`pending`), потім звільняється сам (`cancelled`).
- Два бронювання одного конектора не перетинаються. Водій не може мати два бронювання на один час.
- Зарядку можна почати від 15 хвилин до початку слота й до 15 хвилин після. Далі бронювання отримує статус `no_show`.
- Комісія сервісу 10%.
- Зарядку поки імітує сервер: 1 секунда дорівнює 1 хвилині. Швидкість змінює `CHARGING_SPEED` у `.env`.

## Автотести

```powershell
cd backend
.venv\Scripts\python -m pytest
```

MySQL для них не потрібен: тести працюють у тимчасовій базі в пам'яті й не чіпають ваші дані.

## Якщо щось не працює

- **«Сервер або база даних не відповідає»**: перевірте, чи запущено uvicorn і службу MySQL (у PowerShell: `Get-Service MySQL*`).
- **Access denied у вікні сервера**: пароль у `backend/.env` не збігається з паролем користувача `evshare`.
- **Почати з чистих даних**: виконайте `mysql -u root -p -e "DROP DATABASE evshare_db"` і повторіть дві перші команди кроку 2. Усі ваші бронювання та станції зникнуть.
