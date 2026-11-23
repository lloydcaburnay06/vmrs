<?php

declare(strict_types=1);

$host = getenv('VMRS_DB_HOST');
$port = getenv('VMRS_DB_PORT');
$database = getenv('VMRS_DB_NAME');
$username = getenv('VMRS_DB_USER');
$password = getenv('VMRS_DB_PASSWORD');
$charset = getenv('VMRS_DB_CHARSET');

if ($database === false || $database === '' || $username === false || $username === '' || $password === false) {
    throw new RuntimeException('Database credentials must be supplied via VMRS_DB_* environment variables.');
}

return [
    'driver' => 'mysql',
    'host' => $host !== false && $host !== '' ? $host : '127.0.0.1',
    'port' => $port !== false && $port !== '' ? (int) $port : 3306,
    'database' => $database,
    'username' => $username,
    'password' => $password,
    'charset' => $charset !== false && $charset !== '' ? $charset : 'utf8mb4',
];
