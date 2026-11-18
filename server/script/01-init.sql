SELECT 'CREATE DATABASE enrollment_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'enrollment_db')\gexec