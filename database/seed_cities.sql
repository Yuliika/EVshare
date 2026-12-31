-- Тестові станції в інших містах України. Назви й адреси вигадані.
-- Запускайте після seed.sql (нова база) або після upgrade_stage5.sql (наявна база).
-- Запускати можна повторно: станцію, яка вже є в цьому місті, скрипт пропускає.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE evshare_db;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON; -- якщо станеться помилка, скасується все, а не половина

DECLARE @new TABLE (
  number INT IDENTITY(1,1), city VARCHAR(20), name_uk NVARCHAR(60), name_en NVARCHAR(60),
  address_uk NVARCHAR(120), address_en NVARCHAR(120), latitude DECIMAL(8,5), longitude DECIMAL(8,5),
  connectors NVARCHAR(MAX), price DECIMAL(6,2), open_time TIME(0), close_time TIME(0),
  has_parking BIT, is_gated BIT, is_guarded BIT, booking_mode VARCHAR(10), gate_code NVARCHAR(20), instructions NVARCHAR(500)
);
INSERT INTO @new VALUES
  ('kyiv', N'Каштановий струм', N'Chestnut Current',
   N'Шевченківський район, вул. Каштанових Свічок, 12', N'Shevchenkivskyi District, 12 Kashtanovykh Svichok St', 50.44780, 30.51200,
   N'[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180},{"number":3,"type":"CHAdeMO","powerKw":50},{"number":4,"type":"GB/T","powerKw":60}]',
   19.50, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('kyiv', N'Подільський вольт', N'Podil Volt',
   N'Подільський район, вул. Старих Трамваїв, 5', N'Podilskyi District, 5 Starykh Tramvaiv St', 50.46800, 30.50800,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   18.00, '07:00', '23:00', 0, 0, 0, 'instant', N'', N''),
  ('kyiv', N'Лівий берег', N'Left Bank',
   N'Дніпровський район, вул. Річкового Вітру, 40', N'Dniprovskyi District, 40 Richkovoho Vitru St', 50.45300, 30.61800,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   17.50, '00:00', '00:00', 1, 1, 1, 'manual', N'6512', N'В’їзд із боку річки. Код наберіть на стовпчику праворуч.'),
  ('kyiv', N'Голосіївський ліс', N'Holosiiv Woods',
   N'Голосіївський район, вул. Дубових Алей, 27', N'Holosiivskyi District, 27 Dubovykh Alei St', 50.39500, 30.50800,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   16.50, '06:00', '00:00', 1, 0, 0, 'instant', N'', N''),
  ('kyiv', N'Оболонський причал', N'Obolon Pier',
   N'Оболонський район, вул. Паперових Човнів, 8', N'Obolonskyi District, 8 Paperovykh Chovniv St', 50.51200, 30.49500,
   N'[{"number":1,"type":"CCS2","powerKw":75},{"number":2,"type":"Type 1","powerKw":7}]',
   17.00, '08:00', '22:00', 1, 0, 0, 'instant', N'', N''),
  ('kyiv', N'Озерний кіловат', N'Lake Kilowatt',
   N'Дарницький район, вул. Очеретяна Затока, 61', N'Darnytskyi District, 61 Ocheretiana Zatoka St', 50.40100, 30.63400,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   18.50, '00:00', '00:00', 1, 1, 0, 'instant', N'', N''),
  ('ivanoFrankivsk', N'Карпатський заряд', N'Carpathian Charge',
   N'Центр, вул. Гірського Повітря, 3', N'City centre, 3 Hirskoho Povitria St', 48.92400, 24.70800,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   16.00, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('ivanoFrankivsk', N'Смерека', N'Spruce',
   N'Район Пасічна, вул. Зелених Смерек, 19', N'Pasichna area, 19 Zelenykh Smerek St', 48.93500, 24.72500,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   14.50, '07:00', '22:00', 1, 0, 0, 'instant', N'', N''),
  ('ivanoFrankivsk', N'Бистриця', N'Bystrytsia',
   N'Район Опришівці, вул. Швидкої Води, 44', N'Opryshivtsi area, 44 Shvydkoi Vody St', 48.91100, 24.72300,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   15.00, '06:00', '00:00', 1, 1, 0, 'instant', N'', N''),
  ('ivanoFrankivsk', N'Тепла бруківка', N'Warm Cobblestone',
   N'Район Вокзал, вул. Вечірніх Потягів, 2', N'Station area, 2 Vechirnikh Potiahiv St', 48.91800, 24.69800,
   N'[{"number":1,"type":"Type 2","powerKw":22},{"number":2,"type":"Type 2","powerKw":22}]',
   13.50, '08:00', '21:00', 0, 0, 0, 'instant', N'', N''),
  ('ternopil', N'Файний заряд', N'Fine Charge',
   N'Центр, вул. Файних Людей, 10', N'City centre, 10 Fainykh Liudei St', 49.55200, 25.60100,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   15.50, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('ternopil', N'Сонячна затока', N'Sunny Bay',
   N'Район Сонячний, вул. Ранкового Туману, 33', N'Soniachnyi area, 33 Rankovoho Tumanu St', 49.56800, 25.60800,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   14.00, '07:00', '23:00', 1, 0, 0, 'instant', N'', N''),
  ('ternopil', N'Дружба+', N'Druzhba Plus',
   N'Район Дружба, вул. Добрих Сусідів, 21', N'Druzhba area, 21 Dobrykh Susidiv St', 49.53900, 25.59600,
   N'[{"number":1,"type":"CCS2","powerKw":75},{"number":2,"type":"Type 1","powerKw":7}]',
   14.50, '08:00', '22:00', 0, 0, 0, 'instant', N'', N''),
  ('uzhhorod', N'Сакура', N'Sakura',
   N'Центр, вул. Рожевих Пелюсток, 7', N'City centre, 7 Rozhevykh Peliustok St', 48.62400, 22.29900,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   16.00, '00:00', '00:00', 1, 0, 0, 'instant', N'', N''),
  ('uzhhorod', N'Західна брама', N'Western Gate',
   N'Район Новий, вул. Далекої Дороги, 58', N'Novyi area, 58 Dalekoi Dorohy St', 48.61100, 22.28700,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   17.00, '00:00', '00:00', 1, 1, 1, 'manual', N'2290', N'Станція за другим корпусом, їдьте за зеленими стрілками.'),
  ('uzhhorod', N'Виноградна', N'Vineyard',
   N'Район Боздош, вул. Виноградних Схилів, 14', N'Bozdosh area, 14 Vynohradnykh Skhyliv St', 48.63000, 22.27800,
   N'[{"number":1,"type":"Type 2","powerKw":22},{"number":2,"type":"Type 2","powerKw":22}]',
   13.00, '08:00', '20:00', 1, 0, 0, 'instant', N'', N''),
  ('odesa', N'Морський бриз', N'Sea Breeze',
   N'Приморський район, вул. Солоних Хвиль, 9', N'Prymorskyi District, 9 Solonykh Khvyl St', 46.47900, 30.73300,
   N'[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180},{"number":3,"type":"CHAdeMO","powerKw":50},{"number":4,"type":"GB/T","powerKw":60}]',
   19.00, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('odesa', N'Акація', N'Acacia',
   N'Приморський район, вул. Білих Акацій, 26', N'Prymorskyi District, 26 Bilykh Akatsii St', 46.45600, 30.74100,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   17.00, '07:00', '00:00', 0, 0, 0, 'instant', N'', N''),
  ('odesa', N'Маяк', N'Lighthouse',
   N'Київський район, вул. Маякове Світло, 70', N'Kyivskyi District, 70 Maiakove Svitlo St', 46.40100, 30.72300,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   16.50, '00:00', '00:00', 1, 1, 0, 'instant', N'', N''),
  ('odesa', N'Степовий вітер', N'Steppe Wind',
   N'Хаджибейський район, вул. Степового Вітру, 15', N'Khadzhybeiskyi District, 15 Stepovoho Vitru St', 46.47000, 30.69500,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   15.50, '08:00', '22:00', 1, 0, 0, 'instant', N'', N''),
  ('odesa', N'Північний лиман', N'North Estuary',
   N'Пересипський район, вул. Срібних Рибок, 38', N'Peresypskyi District, 38 Sribnykh Rybok St', 46.57600, 30.79500,
   N'[{"number":1,"type":"CCS2","powerKw":75},{"number":2,"type":"Type 1","powerKw":7}]',
   15.00, '07:00', '23:00', 1, 0, 0, 'instant', N'', N''),
  ('kharkiv', N'Слобожанський струм', N'Sloboda Current',
   N'Центр, вул. Скляних Веж, 4', N'City centre, 4 Sklianykh Vezh St', 49.99600, 36.23300,
   N'[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180},{"number":3,"type":"CHAdeMO","powerKw":50},{"number":4,"type":"GB/T","powerKw":60}]',
   17.50, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('kharkiv', N'Студентська', N'Student Stop',
   N'Шевченківський район, вул. Нічних Конспектів, 17', N'Shevchenkivskyi District, 17 Nichnykh Konspektiv St', 50.02800, 36.22500,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   14.50, '06:00', '00:00', 1, 0, 0, 'instant', N'', N''),
  ('kharkiv', N'Салтівський вольт', N'Saltivka Volt',
   N'Салтівський район, вул. Високих Поверхів, 82', N'Saltivskyi District, 82 Vysokykh Poverkhiv St', 50.01800, 36.33000,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   15.50, '00:00', '00:00', 1, 1, 0, 'instant', N'', N''),
  ('kharkiv', N'Тракторна', N'Tractor Yard',
   N'Індустріальний район, вул. Сталевих Коліс, 30', N'Industrialnyi District, 30 Stalevykh Kolis St', 49.95500, 36.35000,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   14.00, '07:00', '22:00', 1, 0, 0, 'instant', N'', N''),
  ('kharkiv', N'Тиха левада', N'Quiet Meadow',
   N'Основ’янський район, вул. Тихої Левади, 11', N'Osnovianskyi District, 11 Tykhoi Levady St', 49.97000, 36.22500,
   N'[{"number":1,"type":"Type 2","powerKw":22},{"number":2,"type":"Type 2","powerKw":22}]',
   13.50, '08:00', '21:00', 0, 0, 0, 'instant', N'', N''),
  ('dnipro', N'Набережна', N'Embankment',
   N'Центральний район, вул. Довгої Набережної, 6', N'Tsentralnyi District, 6 Dovhoi Naberezhnoi St', 48.46400, 35.04000,
   N'[{"number":1,"type":"CCS2","powerKw":180},{"number":2,"type":"CCS2","powerKw":180},{"number":3,"type":"CHAdeMO","powerKw":50},{"number":4,"type":"GB/T","powerKw":60}]',
   18.00, '00:00', '00:00', 1, 0, 1, 'instant', N'', N''),
  ('dnipro', N'Три пагорби', N'Three Hills',
   N'Соборний район, вул. Трьох Пагорбів, 29', N'Sobornyi District, 29 Trokh Pahorbiv St', 48.44200, 35.04800,
   N'[{"number":1,"type":"CCS2","powerKw":60},{"number":2,"type":"Type 2","powerKw":22}]',
   16.00, '07:00', '23:00', 1, 0, 0, 'instant', N'', N''),
  ('dnipro', N'Космічна', N'Space Port',
   N'Чечелівський район, вул. Перших Ракет, 101', N'Chechelivskyi District, 101 Pershykh Raket St', 48.44000, 35.00500,
   N'[{"number":1,"type":"CCS2","powerKw":150},{"number":2,"type":"CCS2","powerKw":150},{"number":3,"type":"Type 2","powerKw":22}]',
   16.50, '00:00', '00:00', 1, 1, 1, 'instant', N'', N''),
  ('dnipro', N'Лівобережна', N'Left Shore',
   N'Самарський район, вул. Піщаних Дюн, 23', N'Samarskyi District, 23 Pishchanykh Diun St', 48.51500, 35.06500,
   N'[{"number":1,"type":"CCS2","powerKw":90},{"number":2,"type":"CHAdeMO","powerKw":50},{"number":3,"type":"Type 2","powerKw":22}]',
   15.00, '08:00', '22:00', 1, 0, 0, 'instant', N'', N'');

-- Станції по черзі дістаються двом тестовим власникам
DECLARE @owner1 INT = (SELECT id FROM dbo.users WHERE email = N'owner@evshare.test');
DECLARE @owner2 INT = (SELECT id FROM dbo.users WHERE email = N'owner2@evshare.test');
IF @owner1 IS NULL OR @owner2 IS NULL
  THROW 50002, N'Спершу запустіть seed.sql: у базі немає тестових власників.', 1;

BEGIN TRANSACTION;

DECLARE @added TABLE (id INT, city VARCHAR(20), name_uk NVARCHAR(60));
INSERT INTO dbo.charging_stations
  (owner_id, city, name_uk, name_en, address_uk, address_en, latitude, longitude, connectors,
   has_parking, is_gated, is_guarded, booking_mode, gate_code, access_instructions)
OUTPUT inserted.id, inserted.city, inserted.name_uk INTO @added
SELECT IIF(n.number % 2 = 1, @owner1, @owner2), n.city, n.name_uk, n.name_en, n.address_uk, n.address_en,
       n.latitude, n.longitude, n.connectors,
       n.has_parking, n.is_gated, n.is_guarded, n.booking_mode, n.gate_code, n.instructions
FROM @new AS n
WHERE NOT EXISTS (SELECT 1 FROM dbo.charging_stations AS s WHERE s.city = n.city AND s.name_uk = n.name_uk)
ORDER BY n.number;

-- Графік: щодня ті самі години. Закриття о 00:00 означає північ
INSERT INTO dbo.station_schedules_tariffs (station_id, weekday, open_time, close_time, price_per_kwh)
SELECT a.id, d.weekday, n.open_time, n.close_time, n.price
FROM @added AS a
JOIN @new AS n ON n.city = a.city AND n.name_uk = a.name_uk
CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS d (weekday);

-- Одна активна аварія, щоб на мапі було видно й несправний конектор
INSERT INTO dbo.event_logs (event_type, code, station_id, connector_number, created_at)
SELECT 'incident', 'cable', id, 2, DATEADD(HOUR, -20, SYSUTCDATETIME())
FROM @added WHERE name_uk = N'Подільський вольт';

COMMIT;

DECLARE @count INT = (SELECT COUNT(*) FROM @added);
PRINT CONCAT(N'Готово: додано станцій: ', @count, N'.');
GO
