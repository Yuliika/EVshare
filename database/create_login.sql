-- Логін evshare, під яким сервер Node.js заходить у базу.
-- Права мінімальні: читати, додавати, змінювати й видаляти рядки.
-- Створювати чи видаляти таблиці та бачити інші бази він не може.
--
-- Скрипт запускає команда npm run db:setup, а пароль вона бере з backend/.env
-- (DB_PASSWORD) і передає сюди як змінну EVSHARE_PASSWORD. Запускати можна повторно.

USE master;
GO
IF SUSER_ID(N'evshare') IS NULL
  CREATE LOGIN evshare WITH PASSWORD = N'$(EVSHARE_PASSWORD)';
ELSE
  ALTER LOGIN evshare WITH PASSWORD = N'$(EVSHARE_PASSWORD)';
GO

USE evshare_db;
GO
IF USER_ID(N'evshare') IS NULL
  CREATE USER evshare FOR LOGIN evshare;
GO
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO evshare;
GO
