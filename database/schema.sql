-- База даних EVshare для Microsoft SQL Server 2022.
-- Скрипт можна запускати повторно: наявні таблиці він не чіпає.
-- Якщо база створена до етапу 4, нові поля додадуть upgrade_stage4.sql та upgrade_stage5.sql.
-- Увесь час зберігаємо в UTC, а сайт показує його за місцевим часом.
-- Графік роботи станцій, навпаки, записано за київським часом.
-- Тексти, де може бути українська, мають тип NVARCHAR, а службові слова - VARCHAR.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON; -- потрібно для JSON-перевірок та індексу з умовою
GO

IF DB_ID(N'evshare_db') IS NULL
  CREATE DATABASE evshare_db COLLATE Ukrainian_CI_AS;
GO

-- Хто лише читає, не чекає на того, хто саме змінює дані, а бачить останню збережену версію.
-- Від подвійного бронювання захищають окремі замки, див. backend/app/database.py
IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'evshare_db' AND is_read_committed_snapshot_on = 0)
  ALTER DATABASE evshare_db SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
GO

USE evshare_db;
GO

-- 1. Користувачі всіх ролей
IF OBJECT_ID(N'dbo.users') IS NULL
CREATE TABLE dbo.users (
  id            INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_users PRIMARY KEY,
  name          NVARCHAR(60)  NOT NULL,
  email         NVARCHAR(255) NOT NULL CONSTRAINT uq_users_email UNIQUE,
  password_hash VARCHAR(100)  NOT NULL, -- хеш bcrypt, а не сам пароль
  role          VARCHAR(10)   NOT NULL,
  phone         NVARCHAR(20)  NOT NULL CONSTRAINT df_users_phone DEFAULT N'',
  battery_kwh   DECIMAL(5,1)  NOT NULL CONSTRAINT df_users_battery DEFAULT 60, -- ємність батареї авто водія
  created_at    DATETIME2(3)  NOT NULL CONSTRAINT df_users_created DEFAULT SYSUTCDATETIME(),
  avatar        VARCHAR(50)   NULL, -- назва файлу в backend/uploads
  phone_verified        BIT          NOT NULL CONSTRAINT df_users_verified DEFAULT 0,
  phone_code            VARCHAR(6)   NULL, -- код із (несправжнього) SMS
  phone_code_expires_at DATETIME2(3) NULL,
  -- Авто
  car_brand      NVARCHAR(40) NOT NULL CONSTRAINT df_users_brand DEFAULT N'',
  car_model      NVARCHAR(40) NOT NULL CONSTRAINT df_users_model DEFAULT N'',
  connector_type VARCHAR(10)  NULL,
  max_power_kw   DECIMAL(5,1) NULL, -- скільки щонайбільше приймає авто
  -- Налаштування. NULL у мові й темі: людина ще нічого не вибирала
  language       VARCHAR(5)   NULL,
  theme          VARCHAR(10)  NULL,
  route_app      VARCHAR(10)  NOT NULL CONSTRAINT df_users_route DEFAULT 'google',
  city           VARCHAR(20)  NOT NULL CONSTRAINT df_users_city DEFAULT 'lviv',
  notifications   NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_notifications DEFAULT N'{}', -- {"push": true, "sms": false, "muted": ["charge80"]}
  default_filters NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_filters DEFAULT N'{}', -- {"parking": true, "gated": false, ...}
  -- Гроші водія. У картках лише бренд і 4 останні цифри, повних номерів немає ніде:
  -- {"autoPay": true, "source": "balance", "cards": [{"id": 1, "brand": "Visa", "last4": "4242"}]}
  balance        DECIMAL(10,2) NOT NULL CONSTRAINT df_users_balance DEFAULT 0,
  payment        NVARCHAR(MAX) NOT NULL CONSTRAINT df_users_payment DEFAULT N'{}',
  CONSTRAINT ck_users_role CHECK (role IN ('driver', 'owner', 'admin')),
  CONSTRAINT ck_users_battery CHECK (battery_kwh BETWEEN 10 AND 250),
  CONSTRAINT ck_users_connector CHECK (connector_type IN ('Type 1', 'Type 2', 'CCS2', 'CHAdeMO', 'GB/T')),
  CONSTRAINT ck_users_power CHECK (max_power_kw BETWEEN 1 AND 400),
  CONSTRAINT ck_users_theme CHECK (theme IN ('light', 'dark', 'auto')),
  CONSTRAINT ck_users_route CHECK (route_app IN ('google', 'waze', 'apple')),
  CONSTRAINT ck_users_balance CHECK (balance >= 0),
  CONSTRAINT ck_users_json CHECK (ISJSON(notifications) = 1 AND ISJSON(default_filters) = 1 AND ISJSON(payment) = 1)
);
GO

-- 2. Зарядні станції. Конектори лежать списком JSON у полі connectors:
--    [{"number": 1, "type": "CCS2", "powerKw": 120}, ...]
IF OBJECT_ID(N'dbo.charging_stations') IS NULL
CREATE TABLE dbo.charging_stations (
  id         INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_stations PRIMARY KEY,
  owner_id   INT           NOT NULL,
  name_uk    NVARCHAR(60)  NOT NULL,
  name_en    NVARCHAR(60)  NOT NULL,
  address_uk NVARCHAR(120) NOT NULL,
  address_en NVARCHAR(120) NOT NULL,
  latitude   DECIMAL(8,5)  NOT NULL,
  longitude  DECIMAL(8,5)  NOT NULL,
  city       VARCHAR(20)   NOT NULL CONSTRAINT df_stations_city DEFAULT 'lviv', -- код міста, назви перекладає сайт
  connectors NVARCHAR(MAX) NOT NULL,
  created_at DATETIME2(3)  NOT NULL CONSTRAINT df_stations_created DEFAULT SYSUTCDATETIME(),
  has_parking BIT NOT NULL CONSTRAINT df_stations_parking DEFAULT 0, -- є вільне паркомісце
  is_gated    BIT NOT NULL CONSTRAINT df_stations_gated DEFAULT 0,   -- закрита територія
  is_guarded  BIT NOT NULL CONSTRAINT df_stations_guarded DEFAULT 0, -- є охорона
  -- Як заїхати. Водій бачить це лише після підтвердженого бронювання
  access_instructions NVARCHAR(500) NOT NULL CONSTRAINT df_stations_access DEFAULT N'',
  gate_code           NVARCHAR(20)  NOT NULL CONSTRAINT df_stations_gate DEFAULT N'',
  booking_mode   VARCHAR(10)  NOT NULL CONSTRAINT df_stations_mode DEFAULT 'instant', -- manual: власник відповідає сам
  power_limit_kw DECIMAL(5,1) NULL, -- NULL: без обмеження
  INDEX ix_stations_owner (owner_id),
  CONSTRAINT fk_stations_owner FOREIGN KEY (owner_id) REFERENCES dbo.users (id),
  CONSTRAINT ck_stations_place CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
  CONSTRAINT ck_stations_city CHECK (city IN ('lviv', 'kyiv', 'ivanoFrankivsk', 'ternopil', 'uzhhorod', 'odesa', 'kharkiv', 'dnipro')),
  CONSTRAINT ck_stations_json CHECK (ISJSON(connectors) = 1),
  CONSTRAINT ck_stations_mode CHECK (booking_mode IN ('instant', 'manual')),
  CONSTRAINT ck_stations_limit CHECK (power_limit_kw BETWEEN 1 AND 400),
  -- Це має бути список, у якому є хоча б один конектор
  CONSTRAINT ck_stations_connectors CHECK (JSON_QUERY(connectors, '$[0]') IS NOT NULL)
);
GO

-- 3. Графік і тариф: один рядок на кожен робочий день станції.
--    Немає рядка - цього дня станція зачинена
IF OBJECT_ID(N'dbo.station_schedules_tariffs') IS NULL
CREATE TABLE dbo.station_schedules_tariffs (
  id            INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_schedule PRIMARY KEY,
  station_id    INT          NOT NULL,
  weekday       TINYINT      NOT NULL, -- 0 - неділя, 1 - понеділок ... 6 - субота
  open_time     TIME(0)      NOT NULL,
  close_time    TIME(0)      NOT NULL, -- 00:00:00 означає північ, кінець доби
  price_per_kwh DECIMAL(6,2) NOT NULL,
  session_fee   DECIMAL(6,2) NOT NULL CONSTRAINT df_schedule_session_fee DEFAULT 0, -- фіксована плата за зарядку
  idle_fee      DECIMAL(6,2) NOT NULL CONSTRAINT df_schedule_idle_fee DEFAULT 0,    -- плата за хвилину простою
  CONSTRAINT uq_schedule_day UNIQUE (station_id, weekday),
  CONSTRAINT fk_schedule_station FOREIGN KEY (station_id) REFERENCES dbo.charging_stations (id) ON DELETE CASCADE,
  CONSTRAINT ck_schedule_weekday CHECK (weekday BETWEEN 0 AND 6),
  CONSTRAINT ck_schedule_time CHECK (close_time > open_time OR close_time = '00:00:00'),
  CONSTRAINT ck_schedule_price CHECK (price_per_kwh > 0),
  CONSTRAINT ck_schedule_fees CHECK (session_fee >= 0 AND idle_fee >= 0)
);
GO

-- 4. Бронювання. Ціни копіюємо зі станції, щоб новий тариф не змінив уже заброньоване.
--    requested: водій підтвердив, але на цій станції відповідь дає власник
IF OBJECT_ID(N'dbo.bookings') IS NULL
CREATE TABLE dbo.bookings (
  id               INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_bookings PRIMARY KEY,
  user_id          INT          NOT NULL,
  station_id       INT          NOT NULL,
  connector_number INT          NOT NULL, -- number зі списку charging_stations.connectors
  start_time       DATETIME2(3) NOT NULL,
  end_time         DATETIME2(3) NOT NULL,
  status           VARCHAR(10)  NOT NULL CONSTRAINT df_bookings_status DEFAULT 'pending',
  hold_expires_at  DATETIME2(3) NULL,     -- до якого часу чекаємо на водія (pending) або власника (requested)
  price_per_kwh    DECIMAL(6,2) NOT NULL, -- ціна на момент бронювання
  created_at       DATETIME2(3) NOT NULL CONSTRAINT df_bookings_created DEFAULT SYSUTCDATETIME(),
  session_fee      DECIMAL(6,2) NOT NULL CONSTRAINT df_bookings_session_fee DEFAULT 0,
  idle_fee         DECIMAL(6,2) NOT NULL CONSTRAINT df_bookings_idle_fee DEFAULT 0,
  INDEX ix_bookings_slot (station_id, connector_number, start_time),
  INDEX ix_bookings_user (user_id, start_time),
  INDEX ix_bookings_status (status, start_time),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES dbo.users (id),
  CONSTRAINT fk_bookings_station FOREIGN KEY (station_id) REFERENCES dbo.charging_stations (id),
  CONSTRAINT ck_bookings_status CHECK (status IN ('pending', 'requested', 'confirmed', 'completed', 'no_show', 'cancelled')),
  CONSTRAINT ck_bookings_time CHECK (end_time > start_time)
);
GO

-- 5. Зарядки. Водія, станцію й конектор беремо з бронювання
IF OBJECT_ID(N'dbo.charging_sessions') IS NULL
CREATE TABLE dbo.charging_sessions (
  id               INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_sessions PRIMARY KEY,
  booking_id       INT           NOT NULL CONSTRAINT uq_sessions_booking UNIQUE,
  status           VARCHAR(10)   NOT NULL CONSTRAINT df_sessions_status DEFAULT 'active',
  started_at       DATETIME2(3)  NOT NULL,
  ended_at         DATETIME2(3)  NULL,
  battery_kwh      DECIMAL(5,1)  NOT NULL,
  start_percent    DECIMAL(5,2)  NOT NULL,
  end_percent      DECIMAL(5,2)  NULL,
  energy_kwh       DECIMAL(8,2)  NOT NULL CONSTRAINT df_sessions_energy DEFAULT 0,
  duration_minutes INT           NOT NULL CONSTRAINT df_sessions_duration DEFAULT 0,
  price_per_kwh    DECIMAL(6,2)  NOT NULL,
  total_cost       DECIMAL(10,2) NOT NULL CONSTRAINT df_sessions_cost DEFAULT 0, -- енергія + session_fee + idle_cost
  max_power_kw     DECIMAL(5,1)  NULL, -- найменше з трьох: конектор, ліміт власника, авто
  session_fee      DECIMAL(6,2)  NOT NULL CONSTRAINT df_sessions_session_fee DEFAULT 0,
  idle_minutes     INT           NOT NULL CONSTRAINT df_sessions_idle_minutes DEFAULT 0, -- скільки авто стояло повним
  idle_cost        DECIMAL(10,2) NOT NULL CONSTRAINT df_sessions_idle_cost DEFAULT 0,
  paid             BIT           NOT NULL CONSTRAINT df_sessions_paid DEFAULT 0,
  payment_method   VARCHAR(20)   NULL, -- 'balance' або, наприклад, 'Visa 4242'
  INDEX ix_sessions_status (status),
  CONSTRAINT fk_sessions_booking FOREIGN KEY (booking_id) REFERENCES dbo.bookings (id),
  CONSTRAINT ck_sessions_status CHECK (status IN ('active', 'completed'))
);
GO

-- 6. Показники лічильника під час зарядки
IF OBJECT_ID(N'dbo.meter_values') IS NULL
CREATE TABLE dbo.meter_values (
  id              BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT pk_meter PRIMARY KEY,
  session_id      INT          NOT NULL,
  recorded_at     DATETIME2(3) NOT NULL,
  energy_kwh      DECIMAL(8,2) NOT NULL,
  power_kw        DECIMAL(6,1) NOT NULL,
  battery_percent DECIMAL(5,2) NOT NULL,
  INDEX ix_meter_session (session_id, recorded_at),
  CONSTRAINT fk_meter_session FOREIGN KEY (session_id) REFERENCES dbo.charging_sessions (id) ON DELETE CASCADE
);
GO

-- 7. Рух грошей. Кожна зарядка дає три рядки: оплата водія (payment),
--    дохід власника (owner_income) і комісія сервісу (service_fee).
--    Виплата власнику (payout) і поповнення балансу водія (topup) із зарядкою не пов'язані
IF OBJECT_ID(N'dbo.financial_transactions') IS NULL
CREATE TABLE dbo.financial_transactions (
  id         INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_transactions PRIMARY KEY,
  user_id    INT           NOT NULL, -- водій для payment і topup, власник для решти
  session_id INT           NULL,
  type       VARCHAR(20)   NOT NULL,
  status     VARCHAR(10)   NOT NULL CONSTRAINT df_transactions_status DEFAULT 'completed',
  amount     DECIMAL(10,2) NOT NULL,
  created_at DATETIME2(3)  NOT NULL CONSTRAINT df_transactions_created DEFAULT SYSUTCDATETIME(),
  -- За одну зарядку не можна заплатити двічі. Умова WHERE потрібна, бо SQL Server
  -- вважає два NULL однаковими й інакше дозволив би лише одну виплату на всю таблицю
  INDEX uq_transactions_session UNIQUE (session_id, type) WHERE session_id IS NOT NULL,
  INDEX ix_transactions_user (user_id, type),
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES dbo.users (id),
  CONSTRAINT fk_transactions_session FOREIGN KEY (session_id) REFERENCES dbo.charging_sessions (id),
  CONSTRAINT ck_transactions_type CHECK (type IN ('payment', 'owner_income', 'service_fee', 'payout', 'topup')),
  CONSTRAINT ck_transactions_status CHECK (status IN ('processing', 'completed')),
  CONSTRAINT ck_transactions_amount CHECK (amount >= 0)
);
GO

-- 8. Журнал подій. Аварії теж тут: event_type = 'incident',
--    code - що зламалося, resolved_at - коли полагодили.
--    І сповіщення: event_type = 'notification', user_id - кому, code - про що,
--    channels - куди ('push', 'sms' або 'push,sms'), resolved_at - коли показано
IF OBJECT_ID(N'dbo.event_logs') IS NULL
CREATE TABLE dbo.event_logs (
  id               INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_events PRIMARY KEY,
  event_type       VARCHAR(40)  NOT NULL,
  code             VARCHAR(40)  NULL,
  user_id          INT          NULL,
  station_id       INT          NULL,
  connector_number INT          NULL,
  booking_id       INT          NULL,
  created_at       DATETIME2(3) NOT NULL CONSTRAINT df_events_created DEFAULT SYSUTCDATETIME(),
  resolved_at      DATETIME2(3) NULL,
  channels         VARCHAR(10)  NULL,
  amount           DECIMAL(10,2) NULL, -- сума для сповіщень про гроші
  INDEX ix_events_type (event_type, resolved_at),
  INDEX ix_events_station (station_id),
  -- MySQL створював ці два індекси для зовнішніх ключів сам, SQL Server - ні
  INDEX ix_events_user (user_id),
  INDEX ix_events_booking (booking_id),
  CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES dbo.users (id),
  CONSTRAINT fk_events_station FOREIGN KEY (station_id) REFERENCES dbo.charging_stations (id),
  CONSTRAINT fk_events_booking FOREIGN KEY (booking_id) REFERENCES dbo.bookings (id)
);
GO

PRINT N'Готово: база evshare_db і 8 таблиць.';
GO
