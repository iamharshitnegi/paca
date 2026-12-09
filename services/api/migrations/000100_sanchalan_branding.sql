-- Rename the built-in actor while preserving its account and permissions.
UPDATE accounts
SET name = 'Sanchalan Agent Bot'
WHERE id = '00000000-0000-0000-0000-000000000002'
  AND name = 'Paca Agent Bot';
