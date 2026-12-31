# EVshare

Сайт для пошуку й бронювання зарядних станцій для електромобілів у восьми містах України.

## Що вміє сайт

**Водій**
- знаходить станції на мапі: за містом, за своїм місцеположенням або за фільтрами;
- бронює час: слот утримується 5 хвилин, доки водій його підтвердить;
- заряджає авто й бачить енергію, потужність і вартість у реальному часі;
- платить із балансу або карткою та отримує чек.

**Власник станції**
- додає свої станції, встановлює ціну, графік і правила заїзду;
- підтверджує бронювання, бачить дохід і виводить кошти.

**Адміністратор**
- бачить усі станції, аварії та статистику сервісу.

Сайт працює 8 мовами, має світлу й темну теми та зручний на телефоні.

Це навчальний проєкт: станції та відгуки вигадані, а зарядка, оплата й SMS імітуються.

## З чого зроблено

- `frontend/`: сайт на React і TypeScript
- `backend/`: сервер на Python (FastAPI)
- `database/`: база даних SQL Server 2022

## Як встановити

Потрібні Node.js, Python 3.12, SQL Server 2022 та ODBC Driver 18.

База даних:

```powershell
sqlcmd -S localhost -E -b -f 65001 -i database/schema.sql
sqlcmd -S localhost -E -b -f 65001 -i database/seed.sql
sqlcmd -S localhost -E -I -b -f 65001 -i database/seed_cities.sql
```

Сервер:

```powershell
cd backend
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
```

У файлі `backend/.env` впишіть у `JWT_SECRET` довгий випадковий рядок.

Сайт (з папки проєкту):

```powershell
cd frontend
npm install
```

## Як запустити

У першому терміналі:

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload
```

У другому:

```powershell
cd frontend
npm run dev
```

Відкрийте http://localhost:5173

## Тестові користувачі

Пароль у всіх `demo1234`:

- водій: `driver@evshare.test`
- власник: `owner@evshare.test`
- адміністратор: `admin@evshare.test`

## Тести

```powershell
cd backend
.venv\Scripts\python -m pytest
```
