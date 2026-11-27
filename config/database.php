<?php
declare(strict_types=1);

// Configure database access through environment variables.
function database(): PDO
{
    static $connection = null;
    if ($connection instanceof PDO) {
        return $connection;
    }

    $host = getenv('TIDE_DB_HOST') ?: '127.0.0.1';
    $port = getenv('TIDE_DB_PORT') ?: '3306';
    $name = getenv('TIDE_DB_NAME') ?: 'tide_and_table';
    $user = getenv('TIDE_DB_USER') ?: 'tide_app';
    $password = getenv('TIDE_DB_PASSWORD');
    if ($password === false || $password === '') {
        throw new RuntimeException('TIDE_DB_PASSWORD must be set.');
    }

    $connection = new PDO(
        "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",
        $user,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
    return $connection;
}
