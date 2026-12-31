-- Оновлення бази, створеної до етапу 6: станції переїжджають в об'єкти (житлові комплекси
-- й бізнес-центри), з'являються пільговий час, сповіщення та черга.
-- Спершу запустіть schema.sql: він створить нові таблиці. Команда npm run db:setup робить усе сама.
-- Наявні бронювання, зарядки, гроші й користувачі лишаються. Запускати можна повторно.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
GO
USE evshare_db;
GO

-- ---------- Нові поля ----------

IF COL_LENGTH(N'dbo.charging_stations', N'property_id') IS NULL
  ALTER TABLE dbo.charging_stations ADD
    property_id   INT NULL,
    spot_number   NVARCHAR(10) NULL,
    charging_only BIT NOT NULL CONSTRAINT df_stations_charging_only DEFAULT 1;

IF COL_LENGTH(N'dbo.station_schedules_tariffs', N'grace_minutes') IS NULL
  ALTER TABLE dbo.station_schedules_tariffs ADD
    grace_minutes INT NOT NULL CONSTRAINT df_schedule_grace DEFAULT 10
      CONSTRAINT ck_schedule_grace CHECK (grace_minutes BETWEEN 0 AND 240);

IF COL_LENGTH(N'dbo.bookings', N'grace_minutes') IS NULL
  ALTER TABLE dbo.bookings ADD grace_minutes INT NOT NULL CONSTRAINT df_bookings_grace DEFAULT 10;

IF COL_LENGTH(N'dbo.charging_sessions', N'charged_at') IS NULL
  ALTER TABLE dbo.charging_sessions ADD charged_at DATETIME2(3) NULL;
GO

-- Новий тип руху грошей: плата за простій
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_transactions_type' AND definition LIKE '%idle_fee%')
BEGIN
  BEGIN TRANSACTION;
  ALTER TABLE dbo.financial_transactions DROP CONSTRAINT ck_transactions_type;
  ALTER TABLE dbo.financial_transactions ADD CONSTRAINT ck_transactions_type
    CHECK (type IN ('payment', 'idle_fee', 'owner_income', 'service_fee', 'payout', 'topup'));
  COMMIT;
END;
GO

-- ---------- Станції → об'єкти й паркомісця ----------

IF EXISTS (SELECT 1 FROM dbo.charging_stations WHERE property_id IS NULL)
BEGIN
  BEGIN TRANSACTION;

  -- Кожна стара станція стає об'єктом із тією самою назвою, адресою та правилами заїзду.
  -- MERGE тут замість INSERT, бо лише він уміє повернути пару «стара станція - новий об'єкт»
  DECLARE @homes TABLE (station_id INT, property_id INT);
  MERGE dbo.properties AS p
  USING (SELECT * FROM dbo.charging_stations WHERE property_id IS NULL) AS s ON 1 = 0
  WHEN NOT MATCHED THEN INSERT
    (owner_id, name_uk, name_en, type, city, address_uk, address_en, latitude, longitude,
     access_instructions, gate_code, created_at)
    VALUES (s.owner_id, s.name_uk, s.name_en, 'business', s.city, s.address_uk, s.address_en, s.latitude, s.longitude,
     s.access_instructions, s.gate_code, s.created_at)
  OUTPUT s.id, inserted.id INTO @homes;

  UPDATE s SET property_id = h.property_id, spot_number = N'1', access_instructions = N'', gate_code = N''
  FROM dbo.charging_stations AS s JOIN @homes AS h ON h.station_id = s.id;

  -- Одна станція - одне паркомісце. Де було кілька портів, для другого й наступних
  -- створюємо окремі місця. Номер самого порту не змінюється
  DECLARE @spots TABLE (old_id INT, connector_number INT, new_id INT);
  MERGE dbo.charging_stations AS t
  USING (
    SELECT s.*, c.value AS connector, JSON_VALUE(c.value, '$.number') AS connector_number, c.[key] + 1 AS spot
    FROM dbo.charging_stations AS s
    JOIN @homes AS h ON h.station_id = s.id
    CROSS APPLY OPENJSON(s.connectors) AS c
    WHERE c.[key] > 0
  ) AS s ON 1 = 0
  WHEN NOT MATCHED THEN INSERT
    (owner_id, property_id, spot_number, name_uk, name_en, address_uk, address_en, latitude, longitude, city,
     connectors, created_at, has_parking, is_gated, is_guarded, booking_mode, power_limit_kw)
    VALUES (s.owner_id, s.property_id, s.spot, s.name_uk, s.name_en, s.address_uk, s.address_en,
     s.latitude, s.longitude, s.city, N'[' + s.connector + N']', s.created_at,
     s.has_parking, s.is_gated, s.is_guarded, s.booking_mode, s.power_limit_kw)
  OUTPUT s.id, s.connector_number, inserted.id INTO @spots;

  INSERT INTO dbo.station_schedules_tariffs
    (station_id, weekday, open_time, close_time, price_per_kwh, session_fee, idle_fee, grace_minutes)
  SELECT n.new_id, t.weekday, t.open_time, t.close_time, t.price_per_kwh, t.session_fee, t.idle_fee, t.grace_minutes
  FROM @spots AS n JOIN dbo.station_schedules_tariffs AS t ON t.station_id = n.old_id;

  -- Історія переїжджає разом із портом: зарядки й гроші прив'язані до бронювань, тож їх не чіпаємо
  UPDATE b SET station_id = n.new_id
  FROM dbo.bookings AS b
  JOIN @spots AS n ON n.old_id = b.station_id AND n.connector_number = b.connector_number;

  UPDATE e SET station_id = n.new_id
  FROM dbo.event_logs AS e
  JOIN @spots AS n ON n.old_id = e.station_id AND n.connector_number = e.connector_number;

  -- На старому місці лишається перший порт
  UPDATE s SET connectors = N'[' + JSON_QUERY(s.connectors, '$[0]') + N']'
  FROM dbo.charging_stations AS s
  WHERE s.id IN (SELECT old_id FROM @spots);

  COMMIT;
END;
GO

-- Тепер кожна станція має об'єкт і номер місця: робимо ці поля обов'язковими
IF COLUMNPROPERTY(OBJECT_ID(N'dbo.charging_stations'), 'property_id', 'AllowsNull') = 1
BEGIN
  BEGIN TRANSACTION;
  ALTER TABLE dbo.charging_stations ALTER COLUMN property_id INT NOT NULL;
  ALTER TABLE dbo.charging_stations ALTER COLUMN spot_number NVARCHAR(10) NOT NULL;
  ALTER TABLE dbo.charging_stations ADD
    CONSTRAINT uq_stations_spot UNIQUE (property_id, spot_number),
    CONSTRAINT fk_stations_property FOREIGN KEY (property_id) REFERENCES dbo.properties (id);
  COMMIT;
END;
GO

-- ---------- Сповіщення з журналу подій → окрема таблиця ----------
-- EXEC: у новій базі полів channels та amount у журналі вже немає, і без нього скрипт не запустився б

IF COL_LENGTH(N'dbo.event_logs', N'channels') IS NOT NULL
BEGIN
  BEGIN TRANSACTION;
  EXEC (N'
    INSERT INTO dbo.notifications (user_id, type, text, is_read, created_at, station_id, booking_id, amount, channels, shown_at)
    SELECT user_id, code, code, IIF(resolved_at IS NULL, 0, 1), created_at, station_id, booking_id, amount,
           ISNULL(channels, ''push''), resolved_at
    FROM dbo.event_logs WHERE event_type = ''notification'' AND user_id IS NOT NULL ORDER BY id;
    DELETE FROM dbo.event_logs WHERE event_type = ''notification'';
    ALTER TABLE dbo.event_logs DROP COLUMN channels, amount;
  ');
  COMMIT;
END;
GO

PRINT N'Готово: базу оновлено до етапу 6.';
GO
