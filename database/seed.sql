-- Тестові дані. Запускайте один раз, на порожній базі, після schema.sql.
-- Пароль усіх тестових користувачів: demo1234 (у базі лежить лише його хеш bcrypt).
-- Дати рахуються від сьогодні, тому історія завжди свіжа.

SET NAMES utf8mb4;
USE evshare_db;
START TRANSACTION;

SET @password = '$2b$12$zXyj0csW9TjJ8E02PdTXgu63CzOy4S0up.CFV80e5OoOPMya1OTqO';
SET @today = TIMESTAMP(UTC_DATE());

INSERT INTO users (id, name, email, password_hash, role, battery_kwh) VALUES
  (1, 'Олена Водій',    'driver@evshare.test',  @password, 'driver', 60),
  (2, 'Андрій Власник', 'owner@evshare.test',   @password, 'owner',  60),
  (3, 'Ірина Адмін',    'admin@evshare.test',   @password, 'admin',  60),
  (4, 'Марко Власник',  'owner2@evshare.test',  @password, 'owner',  60),
  (5, 'Тарас Водій',    'driver2@evshare.test', @password, 'driver', 50);

-- Дев'ять станцій у Львові. Назви й адреси вигадані
INSERT INTO charging_stations
  (id, owner_id, name_uk, name_en, address_uk, address_en, latitude, longitude, connectors) VALUES
  (1, 2, 'Левова брама', 'Lion Gate',
   'Галицький район, вул. Ліхтарників, 7', 'Halytskyi District, 7 Likhtarnykiv St', 49.84150, 24.03100,
   '[{"number":1,"type":"CCS2","powerKw":120},{"number":2,"type":"CCS2","powerKw":120},{"number":3,"type":"Type 2","powerKw":22}]'),
  (2, 4, 'Тиха іскра', 'Quiet Spark',
   'Франківський район, вул. Кавових Зерен, 24', 'Frankivskyi District, 24 Kavovykh Zeren St', 49.82300, 24.00000,
   '[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CHAdeMO","powerKw":50}]'),
  (3, 2, 'Зелений вольт', 'Green Volt',
   'Сихівський район, вул. Соснової Шишки, 15', 'Sykhivskyi District, 15 Sosnovoi Shyshky St', 49.79500, 24.05600,
   '[{"number":1,"type":"Type 2","powerKw":22},{"number":2,"type":"Type 2","powerKw":22},{"number":3,"type":"CCS2","powerKw":60}]'),
  (4, 2, 'Північний заряд', 'North Charge',
   'Шевченківський район, вул. Вітряних Млинів, 48', 'Shevchenkivskyi District, 48 Vitrianykh Mlyniv St', 49.86500, 24.02000,
   '[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CCS2","powerKw":90},{"number":3,"type":"CHAdeMO","powerKw":50}]'),
  (5, 4, 'Перон', 'Platform',
   'Залізничний район, вул. Семафорна Петля, 3', 'Zaliznychnyi District, 3 Semaforna Petlia St', 49.83700, 23.97500,
   '[{"number":1,"type":"CCS2","powerKw":60}]'),
  (6, 4, 'Старий ліхтар', 'Old Lantern',
   'Личаківський район, вул. Кам’яного Саду, 31', 'Lychakivskyi District, 31 Kamianoho Sadu St', 49.83800, 24.06800,
   '[{"number":1,"type":"CCS2","powerKw":100},{"number":2,"type":"Type 2","powerKw":22}]'),
  (7, 2, 'Трамвайне коло', 'Tram Loop',
   'Франківський район, вул. Мідних Дзвоників, 9', 'Frankivskyi District, 9 Midnykh Dzvonykiv St', 49.81000, 24.01500,
   '[{"number":1,"type":"CCS2","powerKw":75},{"number":2,"type":"Type 2","powerKw":11}]'),
  (8, 4, 'Дощовий двір', 'Rainy Yard',
   'Залізничний район, вул. Синіх Парасоль, 52', 'Zaliznychnyi District, 52 Synikh Parasol St', 49.85000, 23.95500,
   '[{"number":1,"type":"CCS2","powerKw":50},{"number":2,"type":"CHAdeMO","powerKw":50}]'),
  (9, 2, 'Сонячний пагорб', 'Sunny Hill',
   'Личаківський район, вул. Яблуневих Садів, 18', 'Lychakivskyi District, 18 Yablunevykh Sadiv St', 49.82200, 24.09000,
   '[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180}]');

-- Графік і тариф. Номери днів: 0 - неділя ... 6 - субота
INSERT INTO station_schedules_tariffs (station_id, weekday, open_time, close_time, price_per_kwh)
SELECT s.station_id, d.weekday, s.open_time, s.close_time, s.price
FROM (
  SELECT 1 AS station_id, '00:00:00' AS open_time, '00:00:00' AS close_time, 16.00 AS price, 0 AS closed_sunday
  UNION ALL SELECT 2, '00:00:00', '00:00:00', 18.50, 0
  UNION ALL SELECT 3, '07:00:00', '23:00:00', 14.00, 0
  UNION ALL SELECT 4, '00:00:00', '00:00:00', 15.50, 0
  UNION ALL SELECT 5, '08:00:00', '20:00:00', 15.00, 1
  UNION ALL SELECT 6, '06:00:00', '00:00:00', 17.00, 0
  UNION ALL SELECT 7, '07:00:00', '22:00:00', 14.50, 0
  UNION ALL SELECT 8, '08:00:00', '21:00:00', 13.50, 1
  UNION ALL SELECT 9, '00:00:00', '00:00:00', 19.00, 0
) AS s
CROSS JOIN (
  SELECT 0 AS weekday UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
  UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
) AS d
WHERE NOT (s.closed_sunday = 1 AND d.weekday = 0);

-- Аварії: дві активні й дві вже усунені
INSERT INTO event_logs (event_type, code, station_id, connector_number, created_at, resolved_at) VALUES
  ('incident', 'offline',  3, 3, @today - INTERVAL 1 DAY + INTERVAL 980 MINUTE, NULL),
  ('incident', 'overheat', 5, 1, @today - INTERVAL 3 DAY + INTERVAL 725 MINUTE, NULL),
  ('incident', 'cable',    1, 2, @today - INTERVAL 8 DAY + INTERVAL 220 MINUTE, @today - INTERVAL 8 DAY + INTERVAL 300 MINUTE),
  ('incident', 'offline',  4, 3, @today - INTERVAL 11 DAY + INTERVAL 1155 MINUTE, @today - INTERVAL 11 DAY + INTERVAL 1230 MINUTE);

-- Історія за 14 днів: по дві зарядки на день на кожній станції (водій Тарас).
-- Час тут за UTC: 08:00 — це 10:00 або 11:00 у Львові
INSERT INTO bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, created_at)
WITH RECURSIVE days AS (
  SELECT 1 AS n UNION ALL SELECT n + 1 FROM days WHERE n < 14
)
SELECT 5, s.id, 1 + MOD(d.n + v.n, JSON_LENGTH(s.connectors)),
       @today - INTERVAL d.n DAY + INTERVAL (8 + v.n * 4) HOUR,
       @today - INTERVAL d.n DAY + INTERVAL (8 + v.n * 4) * 60 + 30 MINUTE,
       'completed', t.price_per_kwh,
       @today - INTERVAL d.n DAY + INTERVAL (7 + v.n * 4) HOUR
FROM days AS d
CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1) AS v
CROSS JOIN charging_stations AS s
JOIN station_schedules_tariffs AS t
  ON t.station_id = s.id
 AND t.weekday = DAYOFWEEK(@today - INTERVAL d.n DAY) - 1
WHERE NOT (s.id = 5 AND d.n <= 3); -- ця станція вже не працювала

-- Історія водійки Олени: три зарядки, одна неявка й одне скасування
INSERT INTO bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, created_at) VALUES
  (1, 1, 1, @today - INTERVAL 9 DAY + INTERVAL 16 HOUR, @today - INTERVAL 9 DAY + INTERVAL 990 MINUTE, 'completed', 16.00, @today - INTERVAL 9 DAY + INTERVAL 14 HOUR),
  (1, 4, 2, @today - INTERVAL 5 DAY + INTERVAL 10 HOUR, @today - INTERVAL 5 DAY + INTERVAL 630 MINUTE, 'completed', 15.50, @today - INTERVAL 5 DAY + INTERVAL 9 HOUR),
  (1, 2, 2, @today - INTERVAL 4 DAY + INTERVAL 7 HOUR,  @today - INTERVAL 4 DAY + INTERVAL 450 MINUTE, 'no_show',   18.50, @today - INTERVAL 4 DAY + INTERVAL 6 HOUR),
  (1, 9, 1, @today - INTERVAL 3 DAY + INTERVAL 15 HOUR, @today - INTERVAL 3 DAY + INTERVAL 930 MINUTE, 'cancelled', 19.00, @today - INTERVAL 3 DAY + INTERVAL 13 HOUR),
  (1, 3, 1, @today - INTERVAL 2 DAY + INTERVAL 17 HOUR, @today - INTERVAL 2 DAY + INTERVAL 1050 MINUTE, 'completed', 14.00, @today - INTERVAL 2 DAY + INTERVAL 15 HOUR);

-- Майбутні бронювання Тараса: ці слоти в календарі вже зайняті
INSERT INTO bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh) VALUES
  (5, 1, 1, @today + INTERVAL 1 DAY + INTERVAL 8 HOUR,  @today + INTERVAL 1 DAY + INTERVAL 510 MINUTE, 'confirmed', 16.00),
  (5, 2, 1, @today + INTERVAL 1 DAY + INTERVAL 13 HOUR, @today + INTERVAL 1 DAY + INTERVAL 810 MINUTE, 'confirmed', 18.50),
  (5, 4, 1, @today + INTERVAL 2 DAY + INTERVAL 10 HOUR, @today + INTERVAL 2 DAY + INTERVAL 630 MINUTE, 'confirmed', 15.50),
  (5, 9, 2, @today + INTERVAL 3 DAY + INTERVAL 11 HOUR, @today + INTERVAL 3 DAY + INTERVAL 690 MINUTE, 'confirmed', 19.00);

-- Зарядки до кожного завершеного бронювання.
-- Енергія «випадкова», але однакова під час кожного запуску: від 10 до 40 кВт·год
INSERT INTO charging_sessions
  (booking_id, status, started_at, ended_at, battery_kwh, start_percent, end_percent,
   energy_kwh, duration_minutes, price_per_kwh, total_cost)
SELECT x.booking_id, 'completed', x.start_time, x.start_time + INTERVAL x.minutes MINUTE,
       60, 20, 20 + x.energy / 60 * 100, x.energy, x.minutes, x.price, ROUND(x.energy * x.price, 2)
FROM (
  SELECT e.*, CEIL(e.energy / LEAST(e.power, 90) * 60) AS minutes
  FROM (
    SELECT b.id AS booking_id, b.start_time, b.price_per_kwh AS price,
           10 + MOD(b.id * 37, 300) / 10 AS energy,
           CAST(JSON_EXTRACT(s.connectors, CONCAT('$[', b.connector_number - 1, '].powerKw')) AS DECIMAL(6,1)) AS power
    FROM bookings AS b
    JOIN charging_stations AS s ON s.id = b.station_id
    WHERE b.status = 'completed'
  ) AS e
) AS x;

-- Показники лічильника: на початку й наприкінці кожної зарядки
INSERT INTO meter_values (session_id, recorded_at, energy_kwh, power_kw, battery_percent)
SELECT id, started_at, 0, 0, start_percent FROM charging_sessions
UNION ALL
SELECT id, ended_at, energy_kwh, 0, end_percent FROM charging_sessions;

-- Гроші за кожну зарядку: оплата водія, комісія 10% і дохід власника
INSERT INTO financial_transactions (user_id, session_id, type, amount, created_at)
SELECT b.user_id, c.id, 'payment', c.total_cost, c.ended_at
FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id;

INSERT INTO financial_transactions (user_id, session_id, type, amount, created_at)
SELECT s.owner_id, c.id, 'service_fee', ROUND(c.total_cost * 0.10, 2), c.ended_at
FROM charging_sessions AS c
JOIN bookings AS b ON b.id = c.booking_id
JOIN charging_stations AS s ON s.id = b.station_id;

INSERT INTO financial_transactions (user_id, session_id, type, amount, created_at)
SELECT s.owner_id, c.id, 'owner_income', c.total_cost - ROUND(c.total_cost * 0.10, 2), c.ended_at
FROM charging_sessions AS c
JOIN bookings AS b ON b.id = c.booking_id
JOIN charging_stations AS s ON s.id = b.station_id;

-- Власники вже вивели приблизно половину доходу
INSERT INTO financial_transactions (user_id, type, status, amount, created_at)
SELECT user_id, 'payout', 'completed', ROUND(SUM(amount) * 0.5, 2), @today - INTERVAL 1 DAY + INTERVAL 8 HOUR
FROM financial_transactions
WHERE type = 'owner_income'
GROUP BY user_id;

COMMIT;
