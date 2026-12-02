-- Additive migration; existing service and order rows are preserved.
-- Run once on installations not using `npm run db:migrate:catalog`.
ALTER TABLE services
  ADD COLUMN description TEXT NULL,
  ADD COLUMN image_url VARCHAR(255) NULL,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN min_quantity INT NOT NULL DEFAULT 1;
