<?php

declare(strict_types=1);

if ($argc < 2) {
    fwrite(STDERR, "Usage: php database/run_sql.php <sql-file>\n");
    exit(1);
}

$sqlFile = $argv[1];
if (!file_exists($sqlFile)) {
    fwrite(STDERR, "SQL file not found: {$sqlFile}\n");
    exit(1);
}

$envFile = __DIR__ . '/../.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#') || !str_contains($trimmed, '=')) {
            continue;
        }
        [$k, $v] = explode('=', $trimmed, 2);
        $k = trim($k);
        $v = trim($v);
        if ((str_starts_with($v, '"') && str_ends_with($v, '"')) || (str_starts_with($v, "'") && str_ends_with($v, "'"))) {
            $v = substr($v, 1, -1);
        }
        if (getenv($k) === false) {
            putenv("{$k}={$v}");
            $_ENV[$k] = $v;
        }
    }
}

$dbConfig = require __DIR__ . '/../config/database.php';

$mysqli = new mysqli(
    $dbConfig['host'],
    $dbConfig['username'],
    $dbConfig['password'],
    $dbConfig['database'],
    (int) $dbConfig['port']
);

if ($mysqli->connect_errno) {
    fwrite(STDERR, 'Connection failed: ' . $mysqli->connect_error . PHP_EOL);
    exit(1);
}

$sql = file_get_contents($sqlFile);
if ($sql === false) {
    fwrite(STDERR, "Unable to read SQL file: {$sqlFile}\n");
    exit(1);
}

if (!$mysqli->multi_query($sql)) {
    fwrite(STDERR, 'Import failed: ' . $mysqli->error . PHP_EOL);
    exit(1);
}

do {
    if ($result = $mysqli->store_result()) {
        $result->free();
    }
} while ($mysqli->more_results() && $mysqli->next_result());

if ($mysqli->errno) {
    fwrite(STDERR, 'Import iteration failed: ' . $mysqli->error . PHP_EOL);
    exit(1);
}

echo "SQL import successful: {$sqlFile}\n";
