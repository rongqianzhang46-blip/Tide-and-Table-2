<?php
declare(strict_types=1);

// Environment variables configure deployments; an ignored local file supports MAMP.
function database(): PDO
{
    static $connection = null;
    if ($connection instanceof PDO) {
        return $connection;
    }

    $local = [];
    $localFile = __DIR__ . '/database.local.php';
    // Never apply MAMP credentials to an explicitly configured deployment.
    if (getenv('TIDE_DB_HOST') === false && getenv('TIDE_DB_PASSWORD') === false && is_file($localFile)) {
        $local = require $localFile;
        if (!is_array($local)) throw new RuntimeException('Invalid local database configuration.');
    }
    $host = getenv('TIDE_DB_HOST') ?: ($local['host'] ?? '127.0.0.1');
    $port = getenv('TIDE_DB_PORT') ?: ($local['port'] ?? '3306');
    $name = getenv('TIDE_DB_NAME') ?: ($local['name'] ?? 'tide_and_table');
    $user = getenv('TIDE_DB_USER') ?: ($local['user'] ?? 'tide_app');
    $password = getenv('TIDE_DB_PASSWORD');
    if ($password === false) $password = $local['password'] ?? false;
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
