# EVshare

Курсова робота: шеринг зарядних станцій для електромобілів у Львові. Пошук станцій, бронювання слота з утриманням на 5 хвилин, зарядка в реальному часі, кабінети водія, власника станції та адміністратора.

## Склад проєкту

| Папка | Що це | Стан |
| --- | --- | --- |
| `frontend/` | Сайт: React, TypeScript, Vite | Готово |
| `backend/` | Сервер: Python, FastAPI, SQLAlchemy | Готово |
| `database/` | База даних: Microsoft SQL Server 2022 | Готово |
| `simulator/` | Симулятор зарядної станції: Node.js | Заплановано |

Сайт надсилає запити серверу, а сервер читає й змінює базу даних.

## Перше налаштування (Windows, PowerShell)

Потрібні [Node.js](https://nodejs.org), [Python 3.12](https://www.python.org/downloads/) або новіший, Microsoft SQL Server 2022 і SQL Server Management Studio (SSMS). Команди виконуйте з папки проєкту.

### 1. Підготувати SQL Server

Перевірте, що служба бази працює (має бути `Running`):

```powershell
Get-Service MSSQLSERVER
```

Якщо вона зупинена, відкрийте **SQL Server 2022 Configuration Manager** → SQL Server Services → правою кнопкою на SQL Server (MSSQLSERVER) → Start.

Щоб Python міг говорити з базою, потрібен драйвер **ODBC Driver 18 for SQL Server**. Чи є він:

```powershell
Get-OdbcDriver -Name "ODBC Driver 1* for SQL Server" -Platform 64-bit
```

Якщо версії 18 у списку немає, встановіть (Windows попросить дозвіл адміністратора):

```powershell
winget install --id Microsoft.msodbcsql.18 --source winget
```

Або завантажте x64-інсталятор зі сторінки https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server.

### 2. Створити базу

**У SSMS:**

1. Відкрийте SSMS і під'єднайтеся: Server name `localhost`, Authentication `Windows Authentication`. Якщо є поле Trust server certificate, увімкніть його.
2. File → Open → File (Ctrl+O), виберіть `database/schema.sql`, натисніть Execute (F5). Унизу з'явиться «Готово: база evshare_db і 8 таблиць».
3. Так само відкрийте й виконайте `database/seed.sql`.
4. Ліворуч на Databases натисніть правою кнопкою → Refresh. З'явиться `evshare_db`.

Подивитися дані: правою кнопкою на таблиці → Select Top 1000 Rows.

**Або в PowerShell** (`-f 65001` означає кодування UTF-8):

```powershell
sqlcmd -S localhost -E -b -f 65001 -i database/schema.sql
sqlcmd -S localhost -E -b -f 65001 -i database/seed.sql
```

`schema.sql` можна запускати повторно, наявні таблиці він не чіпає. `seed.sql` додає тестові дані лише в порожню базу, вдруге він нічого не змінить і покаже повідомлення.

**Якщо база вже створена до етапу 4** (профіль, налаштування, оплата), не видаляйте її, а додайте нові поля:

```powershell
sqlcmd -S localhost -E -I -b -f 65001 -i database/upgrade_stage4.sql
```

Ваші бронювання та станції залишаться. Скрипт можна запускати повторно.

### 3. Налаштувати сервер

```powershell
cd backend
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
```

Відкрийте `backend/.env` і впишіть `JWT_SECRET`: довгий випадковий рядок. Створити його можна так: `py -c "import secrets; print(secrets.token_hex(32))"`.

Рядки бази вже готові для Windows Authentication: `DB_USER` порожній, тож сервер входить у базу як ваш користувач Windows (`Trusted_Connection=yes`) і пароль не потрібен.

Файл `.env` не потрапляє в Git, у репозиторії є лише зразок `.env.example`.

<details>
<summary>Необов'язково: вхід у базу за паролем (SQL Server Authentication)</summary>

Так сервер матиме лише мінімальні права: читати, додавати, змінювати й видаляти рядки, але не таблиці.

1. У SSMS: правою кнопкою на сервері → Properties → Security → SQL Server and Windows Authentication mode. Потім перезапустіть службу SQL Server.
2. Виконайте, вписавши свій пароль:

   ```sql
   CREATE LOGIN evshare WITH PASSWORD = N'ваш_пароль', DEFAULT_DATABASE = evshare_db;
   GO
   USE evshare_db;
   CREATE USER evshare FOR LOGIN evshare;
   GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO evshare;
   ```

3. У `backend/.env` вкажіть `DB_USER=evshare` і цей пароль у `DB_PASSWORD`.

</details>

### 4. Встановити бібліотеки сайту

```powershell
cd frontend
npm install
```

## Щоденний запуск

Потрібні два вікна термінала. SQL Server запускається разом із Windows.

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

## Ролі, профіль і налаштування

| Розділ налаштувань | Хто бачить |
| --- | --- |
| Загальні: тема, мова (гість), програма для маршруту, місто | Усі |
| Сповіщення, безпека | Усі, хто увійшов |
| Авто й зарядка, фільтри карти, оплата | Водій |
| Мої станції: тарифи, графік, доступ, підтвердження, ліміт потужності, зручності | Власник |

- Тема й мова зберігаються в браузері, а для того, хто увійшов, ще й у базі. На іншому комп'ютері після входу вони будуть ті самі.
- Аватарки (JPG, PNG, WebP, до 2 МБ) лежать у `backend/uploads/`. Цієї папки в Git немає.
- Кольори обох тем записано в одному файлі: `frontend/src/styles/themes.css`.

**Додати мову:** скопіюйте `frontend/src/i18n/locales/en.ts`, перекладіть тексти й допишіть мову в `LANGUAGES` у `frontend/src/i18n/index.ts` та в перелік `language` на сервері (`backend/app/schemas.py`). Якщо якийсь текст забуто, `npm run build` покаже помилку.

**Що тут імітація:** SMS (код і повідомлення з'являються на екрані), гроші та картки. Повного номера картки сайт не питає й не зберігає, лише платіжну систему й останні 4 цифри.

## Правила бронювання

- Слот триває 30 хвилин. Після вибору він утримується 5 хвилин (`pending`), потім звільняється сам (`cancelled`).
- На станціях із ручним підтвердженням (серед тестових це «Північний заряд» і «Старий ліхтар») після водія має погодитися ще й власник (`requested`). Якщо він не відповість за 30 хвилин, запит скасується.
- Два бронювання одного конектора не перетинаються, навіть якщо кілька водіїв натиснули кнопку одночасно: сервер замикає станцію (`UPDLOCK, HOLDLOCK`), і решта чекає своєї черги. Водій не може мати два бронювання на один час.
- Код шлагбаума й інструкцію заїзду водій бачить лише після підтвердженого бронювання.
- Зарядку можна почати від 15 хвилин до початку слота й до 15 хвилин після. Далі бронювання отримує статус `no_show`.
- Потужність обмежує найслабше з трьох: конектор, ліміт власника, авто водія.
- Вартість = енергія × ціна + плата за сесію + простій. Простій рахується після 100%: перші 10 хвилин безкоштовні, а за годину зарядка завершується сама. Ціни діють ті, що були в момент бронювання.
- Після зарядки гроші списуються автоматично з балансу або картки. Якщо на балансі бракує грошей чи автосписання вимкнено, з'являється кнопка «Оплатити».
- Комісія сервісу 10%.
- Зарядку поки імітує сервер: 1 секунда дорівнює 1 хвилині. Швидкість змінює `CHARGING_SPEED` у `.env`.

## Автотести

```powershell
cd backend
.venv\Scripts\python -m pytest
```

SQL Server для них не потрібен: тести працюють у тимчасовій базі SQLite в пам'яті й не чіпають ваші дані. Один тест (десять водіїв бронюють той самий слот) позначено як пропущений: SQLite не вміє такої перевірки.

Щоб виконати всі тести на SQL Server, потрібна окрема порожня база:

```powershell
sqlcmd -S localhost -E -Q "CREATE DATABASE evshare_test; ALTER DATABASE evshare_test SET READ_COMMITTED_SNAPSHOT ON"
$env:TEST_DATABASE_URL = "mssql+pyodbc://@localhost/evshare_test?driver=ODBC+Driver+18+for+SQL+Server&Trusted_Connection=yes&TrustServerCertificate=yes"
.venv\Scripts\python -m pytest
Remove-Item env:TEST_DATABASE_URL
```

## Якщо щось не працює

- **«Сервер або база даних не відповідає»**: перевірте, чи запущено uvicorn і службу бази (`Get-Service MSSQLSERVER`). Точну причину видно у вікні сервера:
  - `Data source name not found`: немає драйвера, вказаного в `DB_DRIVER`. Встановіть ODBC Driver 18 (крок 1). Якщо у вас є версія 17, можна просто написати `DB_DRIVER=ODBC Driver 17 for SQL Server`;
  - `Cannot open database "evshare_db"`: базу ще не створено (крок 2);
  - `Login failed`: ваш користувач Windows не має доступу до бази або неправильний пароль у `.env`.
- **Почати з чистих даних**: зупиніть сервер, у SSMS натисніть правою кнопкою на `evshare_db` → Delete → позначте Close existing connections → OK. Потім повторіть крок 2. Усі ваші бронювання та станції зникнуть.
