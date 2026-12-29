-- Тестові дані. Запускайте один раз, після schema.sql.
-- Пароль усіх тестових користувачів: demo1234 (у базі лежить лише його хеш bcrypt).
-- Дати рахуються від сьогодні, тому історія завжди свіжа.
-- Літера N перед лапками означає «текст Юнікод»: без неї українські літери можуть зіпсуватися.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE evshare_db;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON; -- якщо станеться помилка, скасується все, а не половина

IF EXISTS (SELECT 1 FROM dbo.users)
  THROW 50001, N'У базі вже є дані. Тестові дані додаються лише в порожню базу.', 1;

BEGIN TRANSACTION;

DECLARE @password VARCHAR(100) = '$2b$12$zXyj0csW9TjJ8E02PdTXgu63CzOy4S0up.CFV80e5OoOPMya1OTqO';
DECLARE @today DATETIME2(3) = CAST(SYSUTCDATETIME() AS DATE); -- північ за UTC

-- IDENTITY_INSERT дозволяє самим указати id, які зазвичай видає база
SET IDENTITY_INSERT dbo.users ON;
INSERT INTO dbo.users (id, name, email, password_hash, role, battery_kwh) VALUES
  (1, N'Олена Водій',    N'driver@evshare.test',  @password, 'driver', 60),
  (2, N'Андрій Власник', N'owner@evshare.test',   @password, 'owner',  60),
  (3, N'Ірина Адмін',    N'admin@evshare.test',   @password, 'admin',  60),
  (4, N'Марко Власник',  N'owner2@evshare.test',  @password, 'owner',  60),
  (5, N'Тарас Водій',    N'driver2@evshare.test', @password, 'driver', 50);
SET IDENTITY_INSERT dbo.users OFF;

-- Авто, баланс і несправжні картки водіїв
UPDATE dbo.users SET phone = N'+380 67 000 00 01', phone_verified = 1, balance = 500,
  car_brand = N'Renault', car_model = N'Megane E-Tech', connector_type = 'CCS2', max_power_kw = 130,
  payment = N'{"autoPay":true,"source":"balance","cards":[{"id":1,"brand":"Visa","last4":"4242"}]}'
WHERE id = 1;
UPDATE dbo.users SET car_brand = N'Peugeot', car_model = N'e-208', connector_type = 'CCS2', max_power_kw = 100
WHERE id = 5;

-- Дев'ять станцій у Львові. Назви й адреси вигадані
SET IDENTITY_INSERT dbo.charging_stations ON;
INSERT INTO dbo.charging_stations
  (id, owner_id, name_uk, name_en, address_uk, address_en, latitude, longitude, connectors) VALUES
  (1, 2, N'Левова брама', N'Lion Gate',
   N'Галицький район, вул. Ліхтарників, 7', N'Halytskyi District, 7 Likhtarnykiv St', 49.84150, 24.03100,
   N'[{"number":1,"type":"CCS2","powerKw":120},{"number":2,"type":"CCS2","powerKw":120},{"number":3,"type":"Type 2","powerKw":22}]'),
  (2, 4, N'Тиха іскра', N'Quiet Spark',
   N'Франківський район, вул. Кавових Зерен, 24', N'Frankivskyi District, 24 Kavovykh Zeren St', 49.82300, 24.00000,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CHAdeMO","powerKw":50}]'),
  (3, 2, N'Зелений вольт', N'Green Volt',
   N'Сихівський район, вул. Соснової Шишки, 15', N'Sykhivskyi District, 15 Sosnovoi Shyshky St', 49.79500, 24.05600,
   N'[{"number":1,"type":"Type 2","powerKw":22},{"number":2,"type":"Type 2","powerKw":22},{"number":3,"type":"CCS2","powerKw":60}]'),
  (4, 2, N'Північний заряд', N'North Charge',
   N'Шевченківський район, вул. Вітряних Млинів, 48', N'Shevchenkivskyi District, 48 Vitrianykh Mlyniv St', 49.86500, 24.02000,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CCS2","powerKw":90},{"number":3,"type":"CHAdeMO","powerKw":50}]'),
  (5, 4, N'Перон', N'Platform',
   N'Залізничний район, вул. Семафорна Петля, 3', N'Zaliznychnyi District, 3 Semaforna Petlia St', 49.83700, 23.97500,
   N'[{"number":1,"type":"CCS2","powerKw":60}]'),
  (6, 4, N'Старий ліхтар', N'Old Lantern',
   N'Личаківський район, вул. Кам’яного Саду, 31', N'Lychakivskyi District, 31 Kamianoho Sadu St', 49.83800, 24.06800,
   N'[{"number":1,"type":"CCS2","powerKw":100},{"number":2,"type":"Type 2","powerKw":22}]'),
  (7, 2, N'Трамвайне коло', N'Tram Loop',
   N'Франківський район, вул. Мідних Дзвоників, 9', N'Frankivskyi District, 9 Midnykh Dzvonykiv St', 49.81000, 24.01500,
   N'[{"number":1,"type":"CCS2","powerKw":75},{"number":2,"type":"Type 2","powerKw":11},{"number":3,"type":"Type 1","powerKw":7}]'),
  (8, 4, N'Дощовий двір', N'Rainy Yard',
   N'Залізничний район, вул. Синіх Парасоль, 52', N'Zaliznychnyi District, 52 Synikh Parasol St', 49.85000, 23.95500,
   N'[{"number":1,"type":"CCS2","powerKw":50},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"GB/T","powerKw":60}]'),
  (9, 2, N'Сонячний пагорб', N'Sunny Hill',
   N'Личаківський район, вул. Яблуневих Садів, 18', N'Lychakivskyi District, 18 Yablunevykh Sadiv St', 49.82200, 24.09000,
   N'[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180}]');
SET IDENTITY_INSERT dbo.charging_stations OFF;

-- Зручності й правила заїзду
UPDATE s SET has_parking = x.parking, is_gated = x.gated, is_guarded = x.guarded, booking_mode = x.mode,
             gate_code = x.code, access_instructions = x.instructions
FROM dbo.charging_stations AS s
JOIN (VALUES
  (1, 1, 0, 1, 'instant', N'',      N''),
  (2, 1, 1, 1, 'instant', N'2580#', N'Заїзд з двору. Наберіть код на панелі ліворуч від воріт.'),
  (3, 1, 0, 0, 'instant', N'',      N''),
  (4, 1, 1, 1, 'manual',  N'4711',  N'Шлагбаум праворуч від головного входу. Після заїзду тримайтеся лівого ряду.'),
  (5, 0, 0, 0, 'instant', N'',      N''),
  (6, 1, 1, 0, 'manual',  N'1905',  N'Хвіртка відчинена, код потрібен лише для воріт.'),
  (7, 0, 0, 0, 'instant', N'',      N''),
  (8, 1, 1, 0, 'instant', N'0808',  N'Станція в глибині двору, під навісом.'),
  (9, 1, 0, 1, 'instant', N'',      N'')
) AS x (id, parking, gated, guarded, mode, code, instructions) ON x.id = s.id;

-- Графік і тариф. Номери днів: 0 - неділя ... 6 - субота
INSERT INTO dbo.station_schedules_tariffs (station_id, weekday, open_time, close_time, price_per_kwh)
SELECT s.station_id, d.weekday, s.open_time, s.close_time, s.price
FROM (VALUES
  (1, '00:00:00', '00:00:00', 16.00, 0),
  (2, '00:00:00', '00:00:00', 18.50, 0),
  (3, '07:00:00', '23:00:00', 14.00, 0),
  (4, '00:00:00', '00:00:00', 15.50, 0),
  (5, '08:00:00', '20:00:00', 15.00, 1),
  (6, '06:00:00', '00:00:00', 17.00, 0),
  (7, '07:00:00', '22:00:00', 14.50, 0),
  (8, '08:00:00', '21:00:00', 13.50, 1),
  (9, '00:00:00', '00:00:00', 19.00, 0)
) AS s (station_id, open_time, close_time, price, closed_sunday)
CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS d (weekday)
WHERE NOT (s.closed_sunday = 1 AND d.weekday = 0)
ORDER BY s.station_id, d.weekday;

-- На станції 3 вихідні коротші, на станції 1 платний простій, на станції 4 плата за сесію
UPDATE dbo.station_schedules_tariffs SET open_time = '09:00:00', close_time = '21:00:00'
WHERE station_id = 3 AND weekday IN (0, 6);
UPDATE dbo.station_schedules_tariffs SET idle_fee = 2 WHERE station_id = 1;
UPDATE dbo.station_schedules_tariffs SET session_fee = 10 WHERE station_id = 4;

-- Аварії: дві активні й дві вже усунені. Час записано хвилинами від сьогоднішньої півночі
-- (1440 хвилин - це доба)
INSERT INTO dbo.event_logs (event_type, code, station_id, connector_number, created_at, resolved_at) VALUES
  ('incident', 'offline',  3, 3, DATEADD(MINUTE, -1  * 1440 + 980,  @today), NULL),
  ('incident', 'overheat', 5, 1, DATEADD(MINUTE, -3  * 1440 + 725,  @today), NULL),
  ('incident', 'cable',    1, 2, DATEADD(MINUTE, -8  * 1440 + 220,  @today), DATEADD(MINUTE, -8  * 1440 + 300,  @today)),
  ('incident', 'offline',  4, 3, DATEADD(MINUTE, -11 * 1440 + 1155, @today), DATEADD(MINUTE, -11 * 1440 + 1230, @today));

-- Історія за 14 днів: по дві зарядки на день на кожній станції (водій Тарас).
-- Час тут за UTC: 08:00 - це 10:00 або 11:00 у Львові
INSERT INTO dbo.bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, created_at)
SELECT 5, s.id, 1 + (d.n + v.n) % c.amount,
       x.start_time, DATEADD(MINUTE, 30, x.start_time),
       'completed', t.price_per_kwh, DATEADD(HOUR, -1, x.start_time)
FROM (VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11), (12), (13), (14)) AS d (n)
CROSS JOIN (VALUES (0), (1)) AS v (n)
CROSS JOIN dbo.charging_stations AS s
CROSS APPLY (SELECT DATEADD(HOUR, -24 * d.n + 8 + v.n * 4, @today) AS start_time) AS x
CROSS APPLY (SELECT COUNT(*) AS amount FROM OPENJSON(s.connectors)) AS c
JOIN dbo.station_schedules_tariffs AS t
  ON t.station_id = s.id
  -- 7 січня 1900 року була неділя, тож остача від ділення на 7 дає номер дня тижня
 AND t.weekday = DATEDIFF(DAY, '19000107', x.start_time) % 7
WHERE NOT (s.id = 5 AND d.n <= 3) -- ця станція вже не працювала
ORDER BY d.n, v.n, s.id;

-- Історія водійки Олени: три зарядки, одна неявка й одне скасування
INSERT INTO dbo.bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, created_at)
SELECT 1, h.station_id, h.connector_number, x.start_time, DATEADD(MINUTE, 30, x.start_time),
       h.status, h.price, DATEADD(HOUR, -h.booked_before, x.start_time)
FROM (VALUES
  -- станція, конектор, днів тому, година UTC, статус, ціна, за скільки годин заброньовано
  (1, 1, 9, 16, 'completed', 16.00, 2),
  (4, 2, 5, 10, 'completed', 15.50, 1),
  (2, 2, 4, 7,  'no_show',   18.50, 1),
  (9, 1, 3, 15, 'cancelled', 19.00, 2),
  (3, 1, 2, 17, 'completed', 14.00, 2)
) AS h (station_id, connector_number, days_ago, start_hour, status, price, booked_before)
CROSS APPLY (SELECT DATEADD(HOUR, -24 * h.days_ago + h.start_hour, @today) AS start_time) AS x
ORDER BY h.days_ago DESC;

-- Майбутні бронювання Тараса: ці слоти в календарі вже зайняті
INSERT INTO dbo.bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh)
SELECT 5, f.station_id, f.connector_number, x.start_time, DATEADD(MINUTE, 30, x.start_time), 'confirmed', f.price
FROM (VALUES
  -- станція, конектор, через скільки днів, година UTC, ціна
  (1, 1, 1, 8,  16.00),
  (2, 1, 1, 13, 18.50),
  (4, 1, 2, 10, 15.50),
  (9, 2, 3, 11, 19.00)
) AS f (station_id, connector_number, days_ahead, start_hour, price)
CROSS APPLY (SELECT DATEADD(HOUR, 24 * f.days_ahead + f.start_hour, @today) AS start_time) AS x;

-- Зарядки до кожного завершеного бронювання.
-- Енергія «випадкова», але однакова під час кожного запуску: від 10 до 40 кВт·год
INSERT INTO dbo.charging_sessions
  (booking_id, status, started_at, ended_at, battery_kwh, start_percent, end_percent,
   energy_kwh, duration_minutes, price_per_kwh, total_cost, paid, payment_method)
SELECT b.id, 'completed', b.start_time, DATEADD(MINUTE, m.minutes, b.start_time),
       60, 20, 20 + e.energy / 60 * 100, e.energy, m.minutes, b.price_per_kwh,
       ROUND(e.energy * b.price_per_kwh, 2), 1, 'balance'
FROM dbo.bookings AS b
JOIN dbo.charging_stations AS s ON s.id = b.station_id
-- Потужність саме того конектора, який заброньовано
CROSS APPLY OPENJSON(s.connectors) WITH (number INT '$.number', power DECIMAL(6,1) '$.powerKw') AS c
CROSS APPLY (SELECT CAST(10 + (b.id * 37 % 300) / 10.0 AS DECIMAL(8,2)) AS energy) AS e
CROSS APPLY (SELECT CAST(CEILING(e.energy / LEAST(c.power, 90) * 60) AS INT) AS minutes) AS m
WHERE b.status = 'completed' AND c.number = b.connector_number
ORDER BY b.id;

-- Показники лічильника: на початку й наприкінці кожної зарядки
INSERT INTO dbo.meter_values (session_id, recorded_at, energy_kwh, power_kw, battery_percent)
SELECT id, started_at, 0, 0, start_percent FROM dbo.charging_sessions
UNION ALL
SELECT id, ended_at, energy_kwh, 0, end_percent FROM dbo.charging_sessions;

-- Гроші за кожну зарядку: оплата водія, комісія 10% і дохід власника
INSERT INTO dbo.financial_transactions (user_id, session_id, type, amount, created_at)
SELECT p.user_id, c.id, p.type, p.amount, c.ended_at
FROM dbo.charging_sessions AS c
JOIN dbo.bookings AS b ON b.id = c.booking_id
JOIN dbo.charging_stations AS s ON s.id = b.station_id
CROSS APPLY (SELECT ROUND(c.total_cost * 0.10, 2) AS fee) AS f
CROSS APPLY (VALUES
  (b.user_id,  'payment',      c.total_cost),
  (s.owner_id, 'service_fee',  f.fee),
  (s.owner_id, 'owner_income', c.total_cost - f.fee)
) AS p (user_id, type, amount);

-- Власники вже вивели приблизно половину доходу
INSERT INTO dbo.financial_transactions (user_id, type, status, amount, created_at)
SELECT user_id, 'payout', 'completed', ROUND(SUM(amount) * 0.5, 2), DATEADD(HOUR, -24 + 8, @today)
FROM dbo.financial_transactions
WHERE type = 'owner_income'
GROUP BY user_id;

COMMIT;
PRINT N'Готово: тестові дані додано.';
GO
