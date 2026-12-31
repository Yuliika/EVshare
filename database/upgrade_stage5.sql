-- Оновлення бази, створеної до етапу 5: станції отримують місто. Наявні дані лишаються на місці.
-- Нову базу створює schema.sql, для неї цей скрипт не потрібен.
-- Запускати можна повторно: те, що вже є, пропускається.
-- Після нього запустіть seed_cities.sql: він додасть тестові станції в інших містах.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO
USE evshare_db;
GO

IF COL_LENGTH(N'dbo.charging_stations', N'city') IS NULL
BEGIN
  ALTER TABLE dbo.charging_stations ADD city VARCHAR(20) NOT NULL CONSTRAINT df_stations_city DEFAULT 'lviv';

  -- Кожній наявній станції записуємо найближче місто.
  -- EXEC потрібен, бо в тому самому блоці сервер ще не знає про нове поле
  EXEC (N'
    UPDATE s SET city = nearest.code
    FROM dbo.charging_stations AS s
    CROSS APPLY (
      SELECT TOP 1 c.code
      FROM (VALUES
        (''lviv'', 49.8397, 24.0297), (''kyiv'', 50.4501, 30.5234),
        (''ivanoFrankivsk'', 48.9226, 24.7111), (''ternopil'', 49.5535, 25.5948),
        (''uzhhorod'', 48.6208, 22.2879), (''odesa'', 46.4825, 30.7233),
        (''kharkiv'', 49.9935, 36.2304), (''dnipro'', 48.4647, 35.0462)
      ) AS c (code, lat, lng)
      -- 0.65: градус довготи в Україні коротший за градус широти
      ORDER BY SQUARE(s.latitude - c.lat) + SQUARE((s.longitude - c.lng) * 0.65)
    ) AS nearest;
  ');
END;
GO

IF OBJECT_ID(N'dbo.ck_stations_city') IS NULL
  ALTER TABLE dbo.charging_stations ADD CONSTRAINT ck_stations_city CHECK (city IN ('lviv', 'kyiv', 'ivanoFrankivsk', 'ternopil', 'uzhhorod', 'odesa', 'kharkiv', 'dnipro'));
GO

PRINT N'Готово: базу оновлено до етапу 5.';
GO
