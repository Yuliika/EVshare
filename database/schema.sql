-- База даних EVshare для MySQL 8.
-- Увесь час зберігаємо в UTC, а сайт показує його за місцевим часом.
-- Графік роботи станцій, навпаки, записано за київським часом.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS evshare_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE evshare_db;

-- 1. Користувачі всіх ролей
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(60)  NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(100) NOT NULL COMMENT 'хеш bcrypt, а не сам пароль',
  role          ENUM('driver', 'owner', 'admin') NOT NULL,
  phone         VARCHAR(20)  NOT NULL DEFAULT '',
  battery_kwh   DECIMAL(5,1) NOT NULL DEFAULT 60 COMMENT 'ємність батареї авто водія',
  created_at    DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT ck_users_battery CHECK (battery_kwh BETWEEN 10 AND 250)
) ENGINE = InnoDB;

-- 2. Зарядні станції. Конектори лежать списком у полі connectors:
--    [{"number": 1, "type": "CCS2", "powerKw": 120}, ...]
CREATE TABLE IF NOT EXISTS charging_stations (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  owner_id   INT          NOT NULL,
  name_uk    VARCHAR(60)  NOT NULL,
  name_en    VARCHAR(60)  NOT NULL,
  address_uk VARCHAR(120) NOT NULL,
  address_en VARCHAR(120) NOT NULL,
  latitude   DECIMAL(8,5) NOT NULL,
  longitude  DECIMAL(8,5) NOT NULL,
  connectors JSON         NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY ix_stations_owner (owner_id),
  CONSTRAINT fk_stations_owner FOREIGN KEY (owner_id) REFERENCES users (id),
  CONSTRAINT ck_stations_place CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
  CONSTRAINT ck_stations_connectors CHECK (JSON_LENGTH(connectors) > 0)
) ENGINE = InnoDB;

-- 3. Графік і тариф: один рядок на кожен робочий день станції.
--    Немає рядка — цього дня станція зачинена
CREATE TABLE IF NOT EXISTS station_schedules_tariffs (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  station_id    INT          NOT NULL,
  weekday       TINYINT      NOT NULL COMMENT '0 - неділя, 1 - понеділок ... 6 - субота',
  open_time     TIME         NOT NULL,
  close_time    TIME         NOT NULL COMMENT '00:00:00 означає північ, кінець доби',
  price_per_kwh DECIMAL(6,2) NOT NULL,
  UNIQUE KEY uq_schedule_day (station_id, weekday),
  CONSTRAINT fk_schedule_station FOREIGN KEY (station_id) REFERENCES charging_stations (id) ON DELETE CASCADE,
  CONSTRAINT ck_schedule_weekday CHECK (weekday BETWEEN 0 AND 6),
  CONSTRAINT ck_schedule_time CHECK (close_time > open_time OR close_time = '00:00:00'),
  CONSTRAINT ck_schedule_price CHECK (price_per_kwh > 0)
) ENGINE = InnoDB;

-- 4. Бронювання
CREATE TABLE IF NOT EXISTS bookings (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT          NOT NULL,
  station_id       INT          NOT NULL,
  connector_number INT          NOT NULL COMMENT 'number зі списку charging_stations.connectors',
  start_time       DATETIME     NOT NULL,
  end_time         DATETIME     NOT NULL,
  status           ENUM('pending', 'confirmed', 'completed', 'no_show', 'cancelled') NOT NULL DEFAULT 'pending',
  hold_expires_at  DATETIME(3)  NULL COMMENT 'до якого часу тримаємо непідтверджений слот',
  price_per_kwh    DECIMAL(6,2) NOT NULL COMMENT 'ціна на момент бронювання',
  created_at       DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  KEY ix_bookings_slot (station_id, connector_number, start_time),
  KEY ix_bookings_user (user_id, start_time),
  KEY ix_bookings_status (status, start_time),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_bookings_station FOREIGN KEY (station_id) REFERENCES charging_stations (id),
  CONSTRAINT ck_bookings_time CHECK (end_time > start_time)
) ENGINE = InnoDB;

-- 5. Зарядки. Водія, станцію й конектор беремо з бронювання
CREATE TABLE IF NOT EXISTS charging_sessions (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  booking_id       INT           NOT NULL,
  status           ENUM('active', 'completed') NOT NULL DEFAULT 'active',
  started_at       DATETIME(3)   NOT NULL,
  ended_at         DATETIME(3)   NULL,
  battery_kwh      DECIMAL(5,1)  NOT NULL,
  start_percent    DECIMAL(5,2)  NOT NULL,
  end_percent      DECIMAL(5,2)  NULL,
  energy_kwh       DECIMAL(8,2)  NOT NULL DEFAULT 0,
  duration_minutes INT           NOT NULL DEFAULT 0,
  price_per_kwh    DECIMAL(6,2)  NOT NULL,
  total_cost       DECIMAL(10,2) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_sessions_booking (booking_id),
  KEY ix_sessions_status (status),
  CONSTRAINT fk_sessions_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
) ENGINE = InnoDB;

-- 6. Показники лічильника під час зарядки
CREATE TABLE IF NOT EXISTS meter_values (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id      INT          NOT NULL,
  recorded_at     DATETIME(3)  NOT NULL,
  energy_kwh      DECIMAL(8,2) NOT NULL,
  power_kw        DECIMAL(6,1) NOT NULL,
  battery_percent DECIMAL(5,2) NOT NULL,
  KEY ix_meter_session (session_id, recorded_at),
  CONSTRAINT fk_meter_session FOREIGN KEY (session_id) REFERENCES charging_sessions (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- 7. Рух грошей. Кожна зарядка дає три рядки: оплата водія (payment),
--    дохід власника (owner_income) і комісія сервісу (service_fee).
--    Виплата власнику (payout) із зарядкою не пов'язана
CREATE TABLE IF NOT EXISTS financial_transactions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT           NOT NULL COMMENT 'водій для payment, власник для решти',
  session_id INT           NULL,
  type       ENUM('payment', 'owner_income', 'service_fee', 'payout') NOT NULL,
  status     ENUM('processing', 'completed') NOT NULL DEFAULT 'completed',
  amount     DECIMAL(10,2) NOT NULL,
  created_at DATETIME      NOT NULL DEFAULT (UTC_TIMESTAMP()),
  UNIQUE KEY uq_transaction_session (session_id, type),
  KEY ix_transactions_user (user_id, type),
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_transactions_session FOREIGN KEY (session_id) REFERENCES charging_sessions (id),
  CONSTRAINT ck_transactions_amount CHECK (amount >= 0)
) ENGINE = InnoDB;

-- 8. Журнал подій. Аварії теж тут: event_type = 'incident',
--    code - що зламалося, resolved_at - коли полагодили
CREATE TABLE IF NOT EXISTS event_logs (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  event_type       VARCHAR(40) NOT NULL,
  code             VARCHAR(40) NULL,
  user_id          INT         NULL,
  station_id       INT         NULL,
  connector_number INT         NULL,
  booking_id       INT         NULL,
  created_at       DATETIME    NOT NULL DEFAULT (UTC_TIMESTAMP()),
  resolved_at      DATETIME    NULL,
  KEY ix_events_type (event_type, resolved_at),
  KEY ix_events_station (station_id),
  CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_events_station FOREIGN KEY (station_id) REFERENCES charging_stations (id),
  CONSTRAINT fk_events_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
) ENGINE = InnoDB;
