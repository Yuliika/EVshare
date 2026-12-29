-- Оновлення бази, створеної до етапу 4: додає нові поля, а наявні дані лишає на місці.
-- Нову базу створює schema.sql, для неї цей скрипт не потрібен.
-- Запускати можна повторно: те, що вже є, пропускається.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO
USE evshare_db;
GO

-- users
IF COL_LENGTH(N'dbo.users', N'payment') IS NULL
ALTER TABLE dbo.users ADD
  avatar VARCHAR(50) NULL,
  phone_verified BIT NOT NULL CONSTRAINT df_users_verified DEFAULT 0,
  phone_code VARCHAR(6) NULL,
  phone_code_expires_at DATETIME2(3) NULL,
  car_brand NVARCHAR(40) NOT NULL CONSTRAINT df_users_brand DEFAULT N'',
  car_model NVARCHAR(40) NOT NULL CONSTRAINT df_users_model DEFAULT N'',
  connector_type VARCHAR(10) NULL,
  max_power_kw DECIMAL(5,1) NULL,
  language VARCHAR(5) NULL,
  theme VARCHAR(10) NULL,
  route_app VARCHAR(10) NOT NULL CONSTRAINT df_users_route DEFAULT 'google',
  city VARCHAR(20) NOT NULL CONSTRAINT df_users_city DEFAULT 'lviv',
  notifications NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_notifications DEFAULT N'{}',
  default_filters NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_filters DEFAULT N'{}',
  balance DECIMAL(10,2) NOT NULL CONSTRAINT df_users_balance DEFAULT 0,
  payment NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_payment DEFAULT N'{}';
GO
IF OBJECT_ID(N'dbo.ck_users_connector') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_connector CHECK (connector_type IN ('Type 1', 'Type 2', 'CCS2', 'CHAdeMO', 'GB/T'));
IF OBJECT_ID(N'dbo.ck_users_power') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_power CHECK (max_power_kw BETWEEN 1 AND 400);
IF OBJECT_ID(N'dbo.ck_users_theme') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_theme CHECK (theme IN ('light', 'dark', 'auto'));
IF OBJECT_ID(N'dbo.ck_users_route') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_route CHECK (route_app IN ('google', 'waze', 'apple'));
IF OBJECT_ID(N'dbo.ck_users_balance') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_balance CHECK (balance >= 0);
IF OBJECT_ID(N'dbo.ck_users_json') IS NULL
  ALTER TABLE dbo.users ADD CONSTRAINT ck_users_json CHECK (ISJSON(notifications) = 1 AND ISJSON(default_filters) = 1 AND ISJSON(payment) = 1);
GO

-- charging_stations
IF COL_LENGTH(N'dbo.charging_stations', N'power_limit_kw') IS NULL
ALTER TABLE dbo.charging_stations ADD
  has_parking BIT NOT NULL CONSTRAINT df_stations_parking DEFAULT 0,
  is_gated BIT NOT NULL CONSTRAINT df_stations_gated DEFAULT 0,
  is_guarded BIT NOT NULL CONSTRAINT df_stations_guarded DEFAULT 0,
  access_instructions NVARCHAR(500) NOT NULL CONSTRAINT df_stations_access DEFAULT N'',
  gate_code NVARCHAR(20) NOT NULL CONSTRAINT df_stations_gate DEFAULT N'',
  booking_mode VARCHAR(10) NOT NULL CONSTRAINT df_stations_mode DEFAULT 'instant',
  power_limit_kw DECIMAL(5,1) NULL;
GO
IF OBJECT_ID(N'dbo.ck_stations_mode') IS NULL
  ALTER TABLE dbo.charging_stations ADD CONSTRAINT ck_stations_mode CHECK (booking_mode IN ('instant', 'manual'));
IF OBJECT_ID(N'dbo.ck_stations_limit') IS NULL
  ALTER TABLE dbo.charging_stations ADD CONSTRAINT ck_stations_limit CHECK (power_limit_kw BETWEEN 1 AND 400);
GO

-- station_schedules_tariffs
IF COL_LENGTH(N'dbo.station_schedules_tariffs', N'idle_fee') IS NULL
ALTER TABLE dbo.station_schedules_tariffs ADD
  session_fee DECIMAL(6,2) NOT NULL CONSTRAINT df_schedule_session_fee DEFAULT 0,
  idle_fee DECIMAL(6,2) NOT NULL CONSTRAINT df_schedule_idle_fee DEFAULT 0;
GO
IF OBJECT_ID(N'dbo.ck_schedule_fees') IS NULL
  ALTER TABLE dbo.station_schedules_tariffs ADD CONSTRAINT ck_schedule_fees CHECK (session_fee >= 0 AND idle_fee >= 0);
GO

-- bookings
IF COL_LENGTH(N'dbo.bookings', N'idle_fee') IS NULL
ALTER TABLE dbo.bookings ADD
  session_fee DECIMAL(6,2) NOT NULL CONSTRAINT df_bookings_session_fee DEFAULT 0,
  idle_fee DECIMAL(6,2) NOT NULL CONSTRAINT df_bookings_idle_fee DEFAULT 0;
GO

-- charging_sessions
IF COL_LENGTH(N'dbo.charging_sessions', N'payment_method') IS NULL
ALTER TABLE dbo.charging_sessions ADD
  max_power_kw DECIMAL(5,1) NULL,
  session_fee DECIMAL(6,2) NOT NULL CONSTRAINT df_sessions_session_fee DEFAULT 0,
  idle_minutes INT NOT NULL CONSTRAINT df_sessions_idle_minutes DEFAULT 0,
  idle_cost DECIMAL(10,2) NOT NULL CONSTRAINT df_sessions_idle_cost DEFAULT 0,
  paid BIT NOT NULL CONSTRAINT df_sessions_paid DEFAULT 0,
  payment_method VARCHAR(20) NULL;
GO

-- event_logs
IF COL_LENGTH(N'dbo.event_logs', N'amount') IS NULL
ALTER TABLE dbo.event_logs ADD
  channels VARCHAR(10) NULL,
  amount DECIMAL(10,2) NULL;
GO

-- Нові дозволені значення: бронювання чекає на власника (requested), поповнення балансу (topup)
ALTER TABLE dbo.bookings DROP CONSTRAINT IF EXISTS ck_bookings_status;
ALTER TABLE dbo.bookings ADD CONSTRAINT ck_bookings_status CHECK (status IN ('pending', 'requested', 'confirmed', 'completed', 'no_show', 'cancelled'));
ALTER TABLE dbo.financial_transactions DROP CONSTRAINT IF EXISTS ck_transactions_type;
ALTER TABLE dbo.financial_transactions ADD CONSTRAINT ck_transactions_type CHECK (type IN ('payment', 'owner_income', 'service_fee', 'payout', 'topup'));
GO

-- Зарядки, завершені до оновлення, вважалися оплаченими одразу
UPDATE c SET paid = 1
FROM dbo.charging_sessions AS c
JOIN dbo.financial_transactions AS t ON t.session_id = c.id AND t.type = 'payment' AND t.status = 'completed'
WHERE c.paid = 0;
GO

-- Тестовим станціям і водієві додаємо зручності, коди, тарифи й авто, щоб було що показати.
-- Лише один раз і лише там, де ще нічого не налаштовано. Ваших власних станцій це не стосується
IF NOT EXISTS (SELECT 1 FROM dbo.charging_stations
               WHERE has_parking = 1 OR is_gated = 1 OR is_guarded = 1 OR booking_mode = 'manual' OR gate_code <> N'')
BEGIN
  DECLARE @demo TABLE (id INT, name NVARCHAR(60));
  INSERT INTO @demo
  SELECT s.id, s.name_en FROM dbo.charging_stations AS s
  JOIN dbo.users AS u ON u.id = s.owner_id
  WHERE u.email IN (N'owner@evshare.test', N'owner2@evshare.test');

  UPDATE s SET has_parking = x.parking, is_gated = x.gated, is_guarded = x.guarded, booking_mode = x.mode,
               gate_code = x.code, access_instructions = x.instructions
  FROM dbo.charging_stations AS s
  JOIN @demo AS d ON d.id = s.id
  JOIN (VALUES
  (N'Lion Gate', 1, 0, 1, 'instant', N'',      N''),
  (N'Quiet Spark', 1, 1, 1, 'instant', N'2580#', N'Заїзд з двору. Наберіть код на панелі ліворуч від воріт.'),
  (N'Green Volt', 1, 0, 0, 'instant', N'',      N''),
  (N'North Charge', 1, 1, 1, 'manual',  N'4711',  N'Шлагбаум праворуч від головного входу. Після заїзду тримайтеся лівого ряду.'),
  (N'Platform', 0, 0, 0, 'instant', N'',      N''),
  (N'Old Lantern', 1, 1, 0, 'manual',  N'1905',  N'Хвіртка відчинена, код потрібен лише для воріт.'),
  (N'Tram Loop', 0, 0, 0, 'instant', N'',      N''),
  (N'Rainy Yard', 1, 1, 0, 'instant', N'0808',  N'Станція в глибині двору, під навісом.'),
  (N'Sunny Hill', 1, 0, 1, 'instant', N'',      N'')
  ) AS x (name, parking, gated, guarded, mode, code, instructions) ON x.name = d.name;

  UPDATE t SET idle_fee = 2 FROM dbo.station_schedules_tariffs AS t
  JOIN @demo AS d ON d.id = t.station_id WHERE d.name = N'Lion Gate' AND t.idle_fee = 0;
  UPDATE t SET session_fee = 10 FROM dbo.station_schedules_tariffs AS t
  JOIN @demo AS d ON d.id = t.station_id WHERE d.name = N'North Charge' AND t.session_fee = 0;

  -- Конектори нових типів: ще по одному на двох станціях
  UPDATE s SET connectors = JSON_MODIFY(s.connectors, 'append $', JSON_QUERY(x.connector))
  FROM dbo.charging_stations AS s
  JOIN @demo AS d ON d.id = s.id
  JOIN (VALUES
    (N'Tram Loop',  N'{"number":3,"type":"Type 1","powerKw":7}'),
    (N'Rainy Yard', N'{"number":3,"type":"GB/T","powerKw":60}')
  ) AS x (name, connector) ON x.name = d.name
  WHERE (SELECT COUNT(*) FROM OPENJSON(s.connectors)) = 2;

  UPDATE dbo.users SET balance = 500, car_brand = N'Renault', car_model = N'Megane E-Tech',
    connector_type = 'CCS2', max_power_kw = 130,
    payment = N'{"autoPay":true,"source":"balance","cards":[{"id":1,"brand":"Visa","last4":"4242"}]}'
  WHERE email = N'driver@evshare.test' AND car_brand = N'' AND balance = 0;
  UPDATE dbo.users SET phone = N'+380 67 000 00 01', phone_verified = 1
  WHERE email = N'driver@evshare.test' AND phone = N'';
  UPDATE dbo.users SET car_brand = N'Peugeot', car_model = N'e-208', connector_type = 'CCS2', max_power_kw = 100
  WHERE email = N'driver2@evshare.test' AND car_brand = N'';
END;
GO

PRINT N'Готово: базу оновлено до етапу 4.';
GO
