-- Add next_service_odometer_km to maintenance_records if not exists
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'maintenance_records'
      AND column_name = 'next_service_odometer_km'
);

SET @sql = IF(@col_exists = 0,
    'ALTER TABLE `maintenance_records` ADD COLUMN `next_service_odometer_km` DECIMAL(12,2) NULL AFTER `next_service_date`',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
