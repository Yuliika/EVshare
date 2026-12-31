-- Тестові дані: об'єкти в восьми містах, паркомісця з портами, історія зарядок і простоїв.
-- Запускайте після schema.sql (нова база) або після upgrade_stage6.sql (наявна база).
-- У наявній базі нічого не зникає: старі тестові станції переїжджають у нові об'єкти разом з історією.
-- Запускати можна повторно: якщо ці дані вже є, скрипт нічого не робить.
--
-- Пароль усіх тестових користувачів: demo1234 (у базі лежить лише його хеш bcrypt).
-- Назви й адреси вигадані, райони справжні. Дати рахуються від сьогодні, тому історія завжди свіжа.
-- Літера N перед лапками означає «текст Юнікод»: без неї українські літери можуть зіпсуватися.

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE evshare_db;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON; -- якщо станеться помилка, скасується все, а не половина

IF EXISTS (SELECT 1 FROM dbo.properties WHERE name_uk = N'ЖК «Левова брама»')
BEGIN
  PRINT N'Тестові дані вже є, нічого не змінюємо.';
  RETURN;
END;
IF EXISTS (SELECT 1 FROM dbo.users) AND 2 > (
  SELECT COUNT(*) FROM dbo.users WHERE email IN (N'owner@evshare.test', N'owner2@evshare.test') AND role = 'owner')
BEGIN
  PRINT N'У базі є власні дані без тестових користувачів, тому тестових об''єктів не додаємо.';
  RETURN;
END;

BEGIN TRANSACTION;

DECLARE @password VARCHAR(100) = '$2b$12$zXyj0csW9TjJ8E02PdTXgu63CzOy4S0up.CFV80e5OoOPMya1OTqO';
DECLARE @today DATETIME2(3) = CAST(SYSUTCDATETIME() AS DATE); -- північ за UTC
-- Нова база отримає ще й історію звичайних зарядок. У наявній вона вже є
DECLARE @fresh BIT = IIF(EXISTS (SELECT 1 FROM dbo.charging_sessions), 0, 1);

-- ---------- Користувачі ----------

INSERT INTO dbo.users (name, email, password_hash, role, battery_kwh)
SELECT u.name, u.email, @password, u.role, u.battery
FROM (VALUES
  (1, N'Олена Водій',    N'driver@evshare.test',  'driver', 60),
  (2, N'Андрій Власник', N'owner@evshare.test',   'owner',  60),
  (3, N'Ірина Адмін',    N'admin@evshare.test',   'admin',  60),
  (4, N'Марко Власник',  N'owner2@evshare.test',  'owner',  60),
  (5, N'Тарас Водій',    N'driver2@evshare.test', 'driver', 50),
  (6, N'Наталя Водій',   N'driver3@evshare.test', 'driver', 58),
  (7, N'Юрій Водій',     N'driver4@evshare.test', 'driver', 77),
  (8, N'Софія Водій',    N'driver5@evshare.test', 'driver', 45)
) AS u (number, name, email, role, battery)
WHERE NOT EXISTS (SELECT 1 FROM dbo.users AS old WHERE old.email = u.email)
ORDER BY u.number;

DECLARE @drivers TABLE (number INT, id INT); -- 1 - Олена, 2 - Тарас, 3 - Наталя, 4 - Юрій, 5 - Софія
INSERT INTO @drivers
SELECT d.number, u.id
FROM (VALUES (1, N'driver@evshare.test'), (2, N'driver2@evshare.test'), (3, N'driver3@evshare.test'),
             (4, N'driver4@evshare.test'), (5, N'driver5@evshare.test')) AS d (number, email)
JOIN dbo.users AS u ON u.email = d.email;
DECLARE @olena INT = (SELECT id FROM @drivers WHERE number = 1);

-- Авто, баланс і несправжні картки водіїв
IF @fresh = 1
  UPDATE dbo.users SET phone = N'+380 67 000 00 01', phone_verified = 1, balance = 500,
    car_brand = N'Renault', car_model = N'Megane E-Tech', connector_type = 'CCS2', max_power_kw = 130,
    payment = N'{"autoPay":true,"source":"balance","cards":[{"id":1,"brand":"Visa","last4":"4242"}]}'
  WHERE id = @olena;
UPDATE u SET car_brand = c.brand, car_model = c.model, connector_type = 'CCS2', max_power_kw = c.power
FROM dbo.users AS u
JOIN (VALUES
  (N'driver2@evshare.test', N'Peugeot',    N'e-208',  100),
  (N'driver3@evshare.test', N'Volkswagen', N'ID.3',   120),
  (N'driver4@evshare.test', N'Škoda',      N'Enyaq',  135),
  (N'driver5@evshare.test', N'Hyundai',    N'Kona',   75)
) AS c (email, brand, model, power) ON c.email = u.email
WHERE u.car_brand = N'';

-- ---------- Об'єкти ----------

DECLARE @objects TABLE (
  number INT IDENTITY(1,1), city VARCHAR(20), type VARCHAR(12), name_uk NVARCHAR(60), name_en NVARCHAR(60),
  address_uk NVARCHAR(120), address_en NVARCHAR(120), latitude DECIMAL(8,5), longitude DECIMAL(8,5),
  description_uk NVARCHAR(500), description_en NVARCHAR(500),
  access_mode VARCHAR(10), gate_code NVARCHAR(20), instructions NVARCHAR(500),
  owner_email NVARCHAR(255), spots INT, price DECIMAL(6,2), idle_fee DECIMAL(6,2), grace INT,
  booking_mode VARCHAR(10), is_guarded BIT, property_id INT NULL
);
INSERT INTO @objects (city, type, name_uk, name_en, address_uk, address_en, latitude, longitude,
  description_uk, description_en, access_mode, gate_code, instructions,
  owner_email, spots, price, idle_fee, grace, booking_mode, is_guarded) VALUES
  -- Львів: чотири житлові комплекси й три бізнес-центри
  ('lviv', 'residential', N'ЖК «Левова брама»', N'Lion Gate Residence',
   N'Галицький район, вул. Ліхтарників, 7', N'Halytskyi District, 7 Likhtarnykiv St', 49.84150, 24.03100,
   N'Клубний будинок у центрі з підземним паркінгом на два рівні. Порти стоять на рівні −1.',
   N'A small residential building in the centre with a two-level underground car park. Ports are on level −1.',
   'members', N'1356#', N'В’їзд з двору, шлагбаум відчиняє код. Зарядні місця на рівні −1, праворуч.',
   N'owner@evshare.test', 8, 16.00, 2.00, 10, 'instant', 1),
  ('lviv', 'residential', N'ЖК «Соснові тераси»', N'Pine Terraces',
   N'Сихівський район, вул. Соснової Шишки, 15', N'Sykhivskyi District, 15 Sosnovoi Shyshky St', 49.79500, 24.05600,
   N'Шість будинків навколо парку. Зарядні місця на відкритому паркінгу біля третього під’їзду.',
   N'Six buildings around a park. Charging spots are in the open car park by the third entrance.',
   'public', N'', N'Заїзд вільний, тримайтеся зелених стрілок на асфальті.',
   N'owner@evshare.test', 6, 14.00, 1.50, 15, 'instant', 0),
  ('lviv', 'residential', N'ЖК «Північний двір»', N'North Yard',
   N'Шевченківський район, вул. Вітряних Млинів, 48', N'Shevchenkivskyi District, 48 Vitrianykh Mlyniv St', 49.86500, 24.02000,
   N'Закритий двір із власним паркінгом. Бронювання підтверджує адміністрація.',
   N'A gated yard with its own car park. Bookings are confirmed by the management.',
   'public', N'4711', N'Шлагбаум праворуч від головного входу. Після заїзду тримайтеся лівого ряду.',
   N'owner@evshare.test', 6, 15.50, 2.00, 10, 'manual', 1),
  ('lviv', 'residential', N'ЖК «Кам’яний сад»', N'Stone Garden',
   N'Личаківський район, вул. Кам’яного Саду, 31', N'Lychakivskyi District, 31 Kamianoho Sadu St', 49.83800, 24.06800,
   N'Тихий комплекс біля парку. Паркінг лише для мешканців.',
   N'A quiet complex next to a park. The car park is for residents only.',
   'members', N'1905', N'Хвіртка відчинена, код потрібен лише для воріт.',
   N'owner2@evshare.test', 5, 17.00, 2.00, 10, 'instant', 0),
  ('lviv', 'business', N'БЦ «Кавова фабрика»', N'Coffee Factory Business Centre',
   N'Франківський район, вул. Кавових Зерен, 24', N'Frankivskyi District, 24 Kavovykh Zeren St', 49.82300, 24.00000,
   N'Офіси в колишній фабриці. Портів лише чотири, тож увечері тут часто збирається черга.',
   N'Offices in a former factory. There are only four ports, so a queue often forms in the evening.',
   'public', N'2580#', N'Заїзд з двору. Наберіть код на панелі ліворуч від воріт.',
   N'owner2@evshare.test', 4, 18.50, 3.00, 10, 'instant', 1),
  ('lviv', 'business', N'БЦ «Перон»', N'Platform Business Centre',
   N'Залізничний район, вул. Семафорна Петля, 3', N'Zaliznychnyi District, 3 Semaforna Petlia St', 49.83700, 23.97500,
   N'Бізнес-центр біля вокзалу. Паркінг для працівників компаній-орендарів.',
   N'A business centre near the railway station. The car park is for employees of tenant companies.',
   'members', N'0808', N'Паркінг у глибині двору, під навісом.',
   N'owner2@evshare.test', 7, 15.00, 2.50, 10, 'instant', 1),
  ('lviv', 'business', N'БЦ «Сонячний пагорб»', N'Sunny Hill Business Centre',
   N'Личаківський район, вул. Яблуневих Садів, 18', N'Lychakivskyi District, 18 Yablunevykh Sadiv St', 49.82200, 24.09000,
   N'Найбільший зарядний паркінг мережі: десять місць, серед них швидкі порти.',
   N'The largest charging car park in the network: ten spots, including fast ports.',
   'public', N'', N'Зарядні місця одразу за в’їздом, ліворуч.',
   N'owner@evshare.test', 10, 19.00, 3.00, 5, 'instant', 1),
  -- Інші міста
  ('kyiv', 'residential', N'ЖК «Каштановий квартал»', N'Chestnut Quarter',
   N'Шевченківський район, вул. Каштанових Свічок, 12', N'Shevchenkivskyi District, 12 Kashtanovykh Svichok St', 50.44780, 30.51200,
   N'Квартал без авто на поверхні: увесь паркінг під землею.', N'A car-free quarter: all parking is underground.',
   'public', N'6512', N'Код наберіть на стовпчику праворуч від в’їзду.',
   N'owner@evshare.test', 9, 18.50, 3.00, 10, 'instant', 1),
  ('kyiv', 'business', N'БЦ «Подільська мануфактура»', N'Podil Manufactory',
   N'Подільський район, вул. Старих Трамваїв, 5', N'Podilskyi District, 5 Starykh Tramvaiv St', 50.46800, 30.50800,
   N'Офіси й майстерні в старому цеху.', N'Offices and workshops in an old factory hall.',
   'public', N'', N'', N'owner2@evshare.test', 8, 18.00, 2.50, 10, 'instant', 0),
  ('ivanoFrankivsk', 'business', N'БЦ «Карпатський»', N'Carpathian Business Centre',
   N'Центр, вул. Гірського Повітря, 3', N'City centre, 3 Hirskoho Povitria St', 48.92400, 24.70800,
   N'Бізнес-центр за п’ять хвилин від ратуші.', N'A business centre five minutes from the town hall.',
   'public', N'', N'', N'owner@evshare.test', 6, 16.00, 2.00, 10, 'instant', 1),
  ('ivanoFrankivsk', 'residential', N'ЖК «Смерековий двір»', N'Spruce Yard',
   N'Район Пасічна, вул. Зелених Смерек, 19', N'Pasichna area, 19 Zelenykh Smerek St', 48.93500, 24.72500,
   N'Комплекс на краю міста з видом на гори.', N'A complex on the edge of town with a mountain view.',
   'public', N'', N'', N'owner2@evshare.test', 4, 14.50, 1.50, 15, 'instant', 0),
  ('ternopil', 'residential', N'ЖК «Файне місто»', N'Fine Town',
   N'Центр, вул. Файних Людей, 10', N'City centre, 10 Fainykh Liudei St', 49.55200, 25.60100,
   N'Новий комплекс біля ставу.', N'A new complex by the lake.',
   'public', N'', N'', N'owner@evshare.test', 5, 15.50, 1.50, 10, 'instant', 1),
  ('ternopil', 'business', N'БЦ «Сонячна затока»', N'Sunny Bay Business Centre',
   N'Район Сонячний, вул. Ранкового Туману, 33', N'Soniachnyi area, 33 Rankovoho Tumanu St', 49.56800, 25.60800,
   N'Невеликий бізнес-центр із відкритим паркінгом.', N'A small business centre with an open car park.',
   'public', N'', N'', N'owner2@evshare.test', 4, 14.00, 1.50, 10, 'instant', 0),
  ('uzhhorod', 'residential', N'ЖК «Сакура»', N'Sakura Residence',
   N'Центр, вул. Рожевих Пелюсток, 7', N'City centre, 7 Rozhevykh Peliustok St', 48.62400, 22.29900,
   N'Двір із сакурами й паркінгом на рівні землі.', N'A yard with cherry trees and ground-level parking.',
   'public', N'', N'', N'owner2@evshare.test', 5, 16.00, 2.00, 10, 'instant', 0),
  ('uzhhorod', 'business', N'БЦ «Західна брама»', N'Western Gate Business Centre',
   N'Район Новий, вул. Далекої Дороги, 58', N'Novyi area, 58 Dalekoi Dorohy St', 48.61100, 22.28700,
   N'Бізнес-центр на виїзді до кордону.', N'A business centre on the road to the border.',
   'public', N'2290', N'Паркінг за другим корпусом, їдьте за зеленими стрілками.',
   N'owner@evshare.test', 4, 17.00, 2.50, 10, 'instant', 1),
  ('odesa', 'residential', N'ЖК «Морський бриз»', N'Sea Breeze Residence',
   N'Приморський район, вул. Солоних Хвиль, 9', N'Prymorskyi District, 9 Solonykh Khvyl St', 46.47900, 30.73300,
   N'Три вежі за квартал від моря.', N'Three towers one block from the sea.',
   'public', N'', N'', N'owner@evshare.test', 9, 18.00, 2.50, 10, 'instant', 1),
  ('odesa', 'business', N'БЦ «Акація»', N'Acacia Business Centre',
   N'Приморський район, вул. Білих Акацій, 26', N'Prymorskyi District, 26 Bilykh Akatsii St', 46.45600, 30.74100,
   N'Бізнес-центр у зеленому районі.', N'A business centre in a green area.',
   'public', N'', N'', N'owner2@evshare.test', 5, 17.00, 2.00, 10, 'instant', 0),
  ('kharkiv', 'residential', N'ЖК «Слобожанський»', N'Sloboda Residence',
   N'Центр, вул. Скляних Веж, 4', N'City centre, 4 Sklianykh Vezh St', 49.99600, 36.23300,
   N'Комплекс із підземним паркінгом і цілодобовою охороною.', N'A complex with underground parking and round-the-clock security.',
   'public', N'', N'', N'owner2@evshare.test', 9, 17.00, 2.00, 10, 'instant', 1),
  ('kharkiv', 'business', N'БЦ «Тракторна»', N'Tractor Yard Business Centre',
   N'Індустріальний район, вул. Сталевих Коліс, 30', N'Industrialnyi District, 30 Stalevykh Kolis St', 49.95500, 36.35000,
   N'Офісний парк на місці заводських складів.', N'An office park on the site of factory warehouses.',
   'public', N'', N'', N'owner@evshare.test', 5, 14.50, 1.50, 10, 'instant', 0),
  ('dnipro', 'business', N'БЦ «Набережний»', N'Embankment Business Centre',
   N'Центральний район, вул. Довгої Набережної, 6', N'Tsentralnyi District, 6 Dovhoi Naberezhnoi St', 48.46400, 35.04000,
   N'Скляна вежа над Дніпром.', N'A glass tower above the Dnipro.',
   'public', N'', N'', N'owner@evshare.test', 7, 18.00, 2.50, 10, 'instant', 1),
  ('dnipro', 'residential', N'ЖК «Три пагорби»', N'Three Hills Residence',
   N'Соборний район, вул. Трьох Пагорбів, 29', N'Sobornyi District, 29 Trokh Pahorbiv St', 48.44200, 35.04800,
   N'Комплекс на схилі з терасним паркінгом.', N'A hillside complex with a terraced car park.',
   'public', N'', N'', N'owner2@evshare.test', 5, 16.00, 2.00, 10, 'instant', 0);

INSERT INTO dbo.properties (owner_id, name_uk, name_en, type, city, address_uk, address_en, latitude, longitude,
  description_uk, description_en, access_mode, access_instructions, gate_code)
SELECT u.id, o.name_uk, o.name_en, o.type, o.city, o.address_uk, o.address_en, o.latitude, o.longitude,
  o.description_uk, o.description_en, o.access_mode, o.instructions, o.gate_code
FROM @objects AS o JOIN dbo.users AS u ON u.email = o.owner_email
ORDER BY o.number;

UPDATE o SET property_id = p.id
FROM @objects AS o JOIN dbo.properties AS p ON p.name_uk = o.name_uk AND p.city = o.city;

-- Мешканці та працівники закритих об'єктів. Олена живе в «Левовій брамі», а до «Кам'яного саду» доступу не має
INSERT INTO dbo.property_members (property_id, user_id)
SELECT o.property_id, d.id
FROM (VALUES
  (N'ЖК «Левова брама»', 1), (N'ЖК «Левова брама»', 2), (N'ЖК «Левова брама»', 3),
  (N'ЖК «Кам’яний сад»', 2), (N'ЖК «Кам’яний сад»', 4),
  (N'БЦ «Перон»', 3), (N'БЦ «Перон»', 5)
) AS m (name_uk, driver)
JOIN @objects AS o ON o.name_uk = m.name_uk
JOIN @drivers AS d ON d.number = m.driver;

-- ---------- Старі тестові станції переїжджають у нові об'єкти ----------
-- У новій базі таких станцій немає, тож цей крок просто нічого не знайде

DECLARE @moves TABLE (city VARCHAR(20), old_name NVARCHAR(60), new_name NVARCHAR(60));
INSERT INTO @moves VALUES
  ('lviv', N'Левова брама', N'ЖК «Левова брама»'), ('lviv', N'Зелений вольт', N'ЖК «Соснові тераси»'),
  ('lviv', N'Північний заряд', N'ЖК «Північний двір»'), ('lviv', N'Старий ліхтар', N'ЖК «Кам’яний сад»'),
  ('lviv', N'Тиха іскра', N'БЦ «Кавова фабрика»'), ('lviv', N'Перон', N'БЦ «Перон»'),
  ('lviv', N'Дощовий двір', N'БЦ «Перон»'), ('lviv', N'Сонячний пагорб', N'БЦ «Сонячний пагорб»'),
  ('lviv', N'Трамвайне коло', N'БЦ «Сонячний пагорб»'),
  ('kyiv', N'Каштановий струм', N'ЖК «Каштановий квартал»'), ('kyiv', N'Лівий берег', N'ЖК «Каштановий квартал»'),
  ('kyiv', N'Оболонський причал', N'ЖК «Каштановий квартал»'), ('kyiv', N'Подільський вольт', N'БЦ «Подільська мануфактура»'),
  ('kyiv', N'Голосіївський ліс', N'БЦ «Подільська мануфактура»'), ('kyiv', N'Озерний кіловат', N'БЦ «Подільська мануфактура»'),
  ('ivanoFrankivsk', N'Карпатський заряд', N'БЦ «Карпатський»'), ('ivanoFrankivsk', N'Бистриця', N'БЦ «Карпатський»'),
  ('ivanoFrankivsk', N'Смерека', N'ЖК «Смерековий двір»'), ('ivanoFrankivsk', N'Тепла бруківка', N'ЖК «Смерековий двір»'),
  ('ternopil', N'Файний заряд', N'ЖК «Файне місто»'), ('ternopil', N'Дружба+', N'ЖК «Файне місто»'),
  ('ternopil', N'Сонячна затока', N'БЦ «Сонячна затока»'),
  ('uzhhorod', N'Сакура', N'ЖК «Сакура»'), ('uzhhorod', N'Виноградна', N'ЖК «Сакура»'),
  ('uzhhorod', N'Західна брама', N'БЦ «Західна брама»'),
  ('odesa', N'Морський бриз', N'ЖК «Морський бриз»'), ('odesa', N'Маяк', N'ЖК «Морський бриз»'),
  ('odesa', N'Північний лиман', N'ЖК «Морський бриз»'), ('odesa', N'Акація', N'БЦ «Акація»'),
  ('odesa', N'Степовий вітер', N'БЦ «Акація»'),
  ('kharkiv', N'Слобожанський струм', N'ЖК «Слобожанський»'), ('kharkiv', N'Салтівський вольт', N'ЖК «Слобожанський»'),
  ('kharkiv', N'Тиха левада', N'ЖК «Слобожанський»'), ('kharkiv', N'Студентська', N'БЦ «Тракторна»'),
  ('kharkiv', N'Тракторна', N'БЦ «Тракторна»'),
  ('dnipro', N'Набережна', N'БЦ «Набережний»'), ('dnipro', N'Космічна', N'БЦ «Набережний»'),
  ('dnipro', N'Три пагорби', N'ЖК «Три пагорби»'), ('dnipro', N'Лівобережна', N'ЖК «Три пагорби»');

-- Беремо лише станції тестових власників: станція з такою самою назвою, але чужа, лишиться на місці
DECLARE @old TABLE (station_id INT, old_property INT, new_property INT, spot INT);
INSERT INTO @old
SELECT s.id, s.property_id, o.property_id, ROW_NUMBER() OVER (PARTITION BY o.property_id ORDER BY s.id)
FROM dbo.charging_stations AS s
JOIN @moves AS m ON m.city = s.city AND m.old_name = s.name_uk
JOIN @objects AS o ON o.name_uk = m.new_name
JOIN dbo.properties AS p ON p.id = o.property_id AND p.owner_id = s.owner_id
WHERE s.property_id <> o.property_id;

UPDATE s SET property_id = m.new_property, spot_number = CAST(m.spot AS NVARCHAR(10)),
  address_uk = p.address_uk, address_en = p.address_en, latitude = p.latitude, longitude = p.longitude
FROM dbo.charging_stations AS s
JOIN @old AS m ON m.station_id = s.id
JOIN dbo.properties AS p ON p.id = m.new_property;

DELETE FROM dbo.properties
WHERE id IN (SELECT old_property FROM @old)
  AND NOT EXISTS (SELECT 1 FROM dbo.charging_stations AS s WHERE s.property_id = dbo.properties.id);

-- Ціни й години старих станцій лишаються, додається плата за простій
UPDATE t SET idle_fee = IIF(t.idle_fee = 0, o.idle_fee, t.idle_fee), grace_minutes = o.grace
FROM dbo.station_schedules_tariffs AS t
JOIN @old AS m ON m.station_id = t.station_id
JOIN @objects AS o ON o.property_id = m.new_property;

-- ---------- Нові паркомісця: доповнюємо кожен об'єкт до потрібної кількості ----------

-- Порти повторюються по колу. Удома авто стоїть довго, тож там більше повільних портів
DECLARE @ports TABLE (type VARCHAR(12), step INT, port NVARCHAR(200));
INSERT INTO @ports VALUES
  ('residential', 1, N'[{"number":1,"type":"CCS2","powerKw":60}]'),
  ('residential', 2, N'[{"number":1,"type":"Type 2","powerKw":22}]'),
  ('residential', 3, N'[{"number":1,"type":"Type 2","powerKw":11}]'),
  ('residential', 4, N'[{"number":1,"type":"CCS2","powerKw":50}]'),
  ('residential', 0, N'[{"number":1,"type":"Type 2","powerKw":22}]'),
  ('business',    1, N'[{"number":1,"type":"CCS2","powerKw":120}]'),
  ('business',    2, N'[{"number":1,"type":"CCS2","powerKw":60}]'),
  ('business',    3, N'[{"number":1,"type":"Type 2","powerKw":22}]'),
  ('business',    4, N'[{"number":1,"type":"CHAdeMO","powerKw":50}]'),
  ('business',    0, N'[{"number":1,"type":"CCS2","powerKw":90}]');

DECLARE @new TABLE (station_id INT, property_id INT);
INSERT INTO dbo.charging_stations
  (owner_id, property_id, spot_number, charging_only, name_uk, name_en, address_uk, address_en,
   latitude, longitude, city, connectors, has_parking, is_gated, is_guarded, booking_mode)
OUTPUT inserted.id, inserted.property_id INTO @new
SELECT p.owner_id, p.id, CAST(n.number AS NVARCHAR(10)), IIF(n.number % 5 = 0, 0, 1),
       p.name_uk, p.name_en, p.address_uk, p.address_en, p.latitude, p.longitude, p.city,
       c.port, 1, IIF(p.gate_code = N'', 0, 1), o.is_guarded, o.booking_mode
FROM @objects AS o
JOIN dbo.properties AS p ON p.id = o.property_id
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9), (10)) AS n (number)
JOIN @ports AS c ON c.type = o.type AND c.step = n.number % 5
WHERE n.number > (SELECT COUNT(*) FROM @old AS m WHERE m.new_property = o.property_id) AND n.number <= o.spots
ORDER BY o.number, n.number;

-- Нові місця працюють цілодобово. 00:00 у полі close_time означає північ
INSERT INTO dbo.station_schedules_tariffs
  (station_id, weekday, open_time, close_time, price_per_kwh, idle_fee, grace_minutes)
SELECT n.station_id, d.weekday, '00:00:00', '00:00:00', o.price, o.idle_fee, o.grace
FROM @new AS n
JOIN @objects AS o ON o.property_id = n.property_id
CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS d (weekday);

-- Усі місця тестових об'єктів по порядку: далі звертаємося до них як «об'єкт, місце за рахунком»
DECLARE @spots TABLE (station_id INT, property_id INT, object_number INT, name_uk NVARCHAR(60), spot INT, spot_count INT,
  connector_number INT, power DECIMAL(6,1), price DECIMAL(6,2), idle_fee DECIMAL(6,2), grace INT);
INSERT INTO @spots
SELECT s.id, s.property_id, o.number, o.name_uk,
       ROW_NUMBER() OVER (PARTITION BY s.property_id ORDER BY s.id), COUNT(*) OVER (PARTITION BY s.property_id),
       c.number, c.power, t.price_per_kwh, t.idle_fee, t.grace_minutes
FROM dbo.charging_stations AS s
JOIN @objects AS o ON o.property_id = s.property_id
CROSS APPLY (SELECT TOP 1 * FROM OPENJSON(s.connectors)
  WITH (number INT '$.number', power DECIMAL(6,1) '$.powerKw')) AS c
CROSS APPLY (SELECT TOP 1 * FROM dbo.station_schedules_tariffs AS t WHERE t.station_id = s.id ORDER BY t.weekday) AS t;

-- ---------- Історія зарядок ----------

-- Що було: водій, місце, коли, скільки енергії та скільки хвилин авто простояло після зарядки
DECLARE @visits TABLE (number INT IDENTITY(1,1), driver INT, station_id INT, start_time DATETIME2(3),
  energy DECIMAL(8,2), idle INT, booking_id INT NULL);

-- Звичайні зарядки за 14 днів: у Львові двічі на день на кожному об'єкті, в інших містах раз
IF @fresh = 1
  INSERT INTO @visits (driver, station_id, start_time, energy, idle)
  SELECT 2 + (d.n + v.n + s.object_number) % 4, s.station_id, DATEADD(HOUR, -24 * d.n + 7 + v.n * 5, @today),
         10 + (d.n * 37 + v.n * 91 + s.object_number * 53) % 250 / 10.0, 0
  FROM (VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11), (12), (13), (14)) AS d (n)
  CROSS JOIN (VALUES (0), (1)) AS v (n)
  JOIN @spots AS s ON s.spot = 1 + (d.n + v.n * 2) % s.spot_count
  WHERE v.n = 0 OR s.object_number <= 7
  ORDER BY d.n DESC, v.n, s.object_number;

-- Простої: авто зарядилося ввечері й стояло далі, інколи до ранку
INSERT INTO @visits (driver, station_id, start_time, energy, idle)
SELECT i.driver, s.station_id, DATEADD(HOUR, -24 * i.days_ago + 18, @today), i.energy, i.idle
FROM (VALUES
  -- водій, об'єкт, місце, днів тому, кВт·год, хвилин простою
  (1, N'ЖК «Левова брама»',       1, 6,  28.4, 47),
  (2, N'ЖК «Левова брама»',       2, 11, 31.0, 505),
  (3, N'ЖК «Левова брама»',       4, 8,  24.5, 38),
  (2, N'ЖК «Левова брама»',       5, 3,  19.8, 430),
  (4, N'ЖК «Соснові тераси»',     1, 9,  33.6, 520),
  (5, N'ЖК «Соснові тераси»',     2, 4,  22.0, 64),
  (3, N'ЖК «Північний двір»',     1, 7,  29.7, 95),
  (1, N'ЖК «Північний двір»',     2, 3,  26.1, 8),
  (4, N'ЖК «Кам’яний сад»',       1, 5,  35.2, 610),
  (2, N'БЦ «Кавова фабрика»',     1, 10, 30.3, 72),
  (3, N'БЦ «Кавова фабрика»',     3, 2,  27.9, 126),
  (5, N'БЦ «Перон»',              2, 6,  18.4, 41),
  (4, N'БЦ «Сонячний пагорб»',    1, 2,  44.0, 33),
  (5, N'БЦ «Сонячний пагорб»',    5, 12, 25.6, 210),
  (4, N'ЖК «Каштановий квартал»', 1, 7,  38.5, 340),
  (2, N'БЦ «Карпатський»',        2, 5,  21.7, 55),
  (3, N'ЖК «Файне місто»',        1, 4,  23.3, 180),
  (5, N'ЖК «Морський бриз»',      3, 3,  20.9, 415),
  (4, N'ЖК «Слобожанський»',      2, 1,  32.8, 88)
) AS i (driver, name_uk, spot, days_ago, energy, idle)
JOIN @spots AS s ON s.name_uk = i.name_uk AND s.spot = i.spot
ORDER BY i.days_ago DESC;

-- MERGE, а не INSERT: потрібно знати, яке бронювання якому візиту відповідає
DECLARE @booked TABLE (number INT, booking_id INT);
MERGE dbo.bookings AS b
USING (SELECT v.*, d.id AS user_id, s.connector_number, s.price, s.idle_fee, s.grace
       FROM @visits AS v JOIN @drivers AS d ON d.number = v.driver
       JOIN @spots AS s ON s.station_id = v.station_id) AS v ON 1 = 0
WHEN NOT MATCHED THEN INSERT
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, idle_fee, grace_minutes, created_at)
  VALUES (v.user_id, v.station_id, v.connector_number, v.start_time, DATEADD(MINUTE, 30, v.start_time),
          'completed', v.price, v.idle_fee, v.grace, DATEADD(HOUR, -1, v.start_time))
OUTPUT v.number, inserted.id INTO @booked;

-- charged_at - коли батарея повна, ended_at - коли водій забрав авто
INSERT INTO dbo.charging_sessions
  (booking_id, status, started_at, charged_at, ended_at, battery_kwh, start_percent, end_percent,
   energy_kwh, duration_minutes, price_per_kwh, idle_minutes, idle_cost, total_cost, paid, payment_method)
SELECT k.booking_id, 'completed', v.start_time, DATEADD(MINUTE, m.minutes, v.start_time),
       DATEADD(MINUTE, m.minutes + v.idle, v.start_time),
       60, 100 - v.energy / 60 * 100, 100, v.energy, m.minutes, s.price, v.idle, i.cost,
       ROUND(v.energy * s.price, 2) + i.cost, 1, 'balance'
FROM @visits AS v
JOIN @booked AS k ON k.number = v.number
JOIN @spots AS s ON s.station_id = v.station_id
CROSS APPLY (SELECT CAST(CEILING(v.energy / LEAST(s.power, 90) * 60) AS INT) AS minutes) AS m
CROSS APPLY (SELECT GREATEST(0, v.idle - s.grace) * s.idle_fee AS cost) AS i
ORDER BY v.number;

-- Показники лічильника: на початку й наприкінці кожної зарядки
INSERT INTO dbo.meter_values (session_id, recorded_at, energy_kwh, power_kw, battery_percent)
SELECT c.id, x.moment, x.energy, 0, x.battery
FROM dbo.charging_sessions AS c
JOIN @booked AS k ON k.booking_id = c.booking_id
CROSS APPLY (VALUES (c.started_at, 0, c.start_percent), (c.charged_at, c.energy_kwh, c.end_percent)) AS x (moment, energy, battery);

-- Гроші: оплата енергії, окремо плата за простій, комісія 10% і дохід власника
INSERT INTO dbo.financial_transactions (user_id, session_id, type, amount, created_at)
SELECT x.user_id, c.id, x.type, x.amount, c.ended_at
FROM dbo.charging_sessions AS c
JOIN @booked AS k ON k.booking_id = c.booking_id
JOIN dbo.bookings AS b ON b.id = c.booking_id
JOIN dbo.charging_stations AS s ON s.id = b.station_id
CROSS APPLY (SELECT ROUND(c.total_cost * 0.10, 2) AS fee) AS f
CROSS APPLY (VALUES
  (b.user_id,  'payment',      c.total_cost - c.idle_cost),
  (b.user_id,  'idle_fee',     c.idle_cost),
  (s.owner_id, 'service_fee',  f.fee),
  (s.owner_id, 'owner_income', c.total_cost - f.fee)
) AS x (user_id, type, amount)
WHERE x.type <> 'idle_fee' OR x.amount > 0;

-- Власники вже вивели приблизно половину доходу
IF @fresh = 1
  INSERT INTO dbo.financial_transactions (user_id, type, status, amount, created_at)
  SELECT user_id, 'payout', 'completed', ROUND(SUM(amount) * 0.5, 2), DATEADD(HOUR, -24 + 8, @today)
  FROM dbo.financial_transactions
  WHERE type = 'owner_income'
  GROUP BY user_id;

-- ---------- Майбутні бронювання й черга ----------

-- «Кавова фабрика» зайнята повністю щовечора о 18:00 за Києвом (узимку) протягом тижня: тут видно чергу
INSERT INTO dbo.bookings
  (user_id, station_id, connector_number, start_time, end_time, status, price_per_kwh, idle_fee, grace_minutes)
SELECT d.id, s.station_id, s.connector_number, x.start_time, DATEADD(MINUTE, 30, x.start_time),
       'confirmed', s.price, s.idle_fee, s.grace
FROM @spots AS s
JOIN @drivers AS d ON d.number = s.spot + 1 -- чотири місця: Тарас, Наталя, Юрій, Софія
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6), (7)) AS n (day)
CROSS APPLY (SELECT DATEADD(HOUR, 24 * n.day + 16, @today) AS start_time) AS x
WHERE s.name_uk = N'БЦ «Кавова фабрика»';

-- ---------- Аварії та сповіщення ----------

INSERT INTO dbo.event_logs (event_type, code, station_id, connector_number, created_at, resolved_at)
SELECT 'incident', i.code, s.station_id, s.connector_number, DATEADD(HOUR, -i.hours_ago, SYSUTCDATETIME()),
       DATEADD(HOUR, -i.fixed_ago, SYSUTCDATETIME())
FROM (VALUES
  (N'ЖК «Соснові тераси»', 6, 'offline', 20, NULL), (N'БЦ «Перон»', 7, 'overheat', 45, NULL),
  (N'БЦ «Подільська мануфактура»', 8, 'cable', 30, NULL),
  (N'ЖК «Левова брама»', 3, 'cable', 200, 198), (N'ЖК «Північний двір»', 3, 'offline', 260, 258)
) AS i (name_uk, spot, code, hours_ago, fixed_ago)
JOIN @spots AS s ON s.name_uk = i.name_uk AND s.spot = i.spot
WHERE @fresh = 1;

-- Для Олени: як виглядає дзвіночок після зарядки з простоєм
INSERT INTO dbo.notifications (user_id, type, text, is_read, created_at, station_id, booking_id, amount, shown_at)
SELECT @olena, n.type, CONCAT(n.text, N'. ', s.name_uk, N', місце ', s.spot, N'.'), n.is_read, n.moment,
       s.station_id, b.id, n.amount, n.moment
FROM @spots AS s
JOIN dbo.bookings AS b ON b.station_id = s.station_id AND b.user_id = @olena AND b.idle_fee > 0 AND b.status = 'completed'
JOIN dbo.charging_sessions AS c ON c.booking_id = b.id AND c.idle_minutes = 47
CROSS APPLY (VALUES
  (1, 'bookingConfirmed', N'Бронювання підтверджено',        1, b.created_at,                           NULL),
  (2, 'chargingStarted',  N'Зарядка почалася',               1, c.started_at,                           NULL),
  (3, 'charge100',        N'Зарядку завершено, батарея 100%', 1, c.charged_at,                           NULL),
  (4, 'freeSpot',         N'Звільніть місце: скоро почнеться плата за простій', 0, DATEADD(MINUTE, 5, c.charged_at), NULL),
  (5, 'idleStarted',      N'Почалася плата за простій, за хвилину', 0, DATEADD(MINUTE, s.grace, c.charged_at), s.idle_fee)
) AS n (number, type, text, is_read, moment, amount)
WHERE s.name_uk = N'ЖК «Левова брама»' AND s.spot = 1
ORDER BY n.number;

COMMIT;
PRINT N'Готово: тестові дані додано.';
GO
