<?php
declare(strict_types=1);

// MAMP 本機專題設定；不同電腦可透過環境變數覆寫。
function database(): PDO
{
    static $connection = null;
    if ($connection instanceof PDO) {
        return $connection;
    }

    $host = getenv('TIDE_DB_HOST') ?: '127.0.0.1';
    $port = getenv('TIDE_DB_PORT') ?: '8891';
    $name = getenv('TIDE_DB_NAME') ?: 'tide_and_table';
    $user = getenv('TIDE_DB_USER') ?: 'root';
    $password = getenv('TIDE_DB_PASSWORD');
    $password = $password === false ? 'root' : $password;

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
