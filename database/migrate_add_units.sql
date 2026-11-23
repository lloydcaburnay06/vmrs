-- Create units table if not exists
CREATE TABLE IF NOT EXISTS units (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial units / offices
INSERT INTO units (name) VALUES
('NSO'),
('OMCC'),
('CMPS'),
('Pharmacy'),
('HFMS'),
('OFMO'),
('OCAO'),
('Procurement'),
('PET'),
('MSW'),
('HDU'),
('ICU'),
('OR'),
('ER'),
('DR'),
('Blood Bank'),
('Laboratory'),
('OPD'),
('HRMO'),
('QIIPCPS'),
('PHU'),
('Legal Office'),
('AHYS'),
('HIMS'),
('IMISS'),
('FINANCE'),
('BILLING AND CLAIMS'),
('BUDGET'),
('CASH OPERATIONS'),
('TB DOTS'),
('Security Department'),
('NDS'),
('HESU'),
('HEDMU'),
('STATIONS'),
('NICU'),
('RTU'),
('RADIOLOGY'),
('HACTU'),
('PT REHAB'),
('DENTAL'),
('Accounting'),
('MMO'),
('Family Planning'),
('CSR'),
('ISOL'),
('TCIM'),
('PACD'),
('Geriatric'),
('BUCAS')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Add unit_id column to users if not present
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'users'
      AND column_name = 'unit_id'
);

SET @sql = IF(@col_exists = 0,
    'ALTER TABLE users ADD COLUMN unit_id BIGINT UNSIGNED NULL AFTER phone, ADD CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON UPDATE CASCADE ON DELETE SET NULL',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
