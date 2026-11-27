<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_post();
verify_csrf();
$_SESSION = [];
$cookie = session_get_cookie_params();
setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $cookie['path'], 'secure' => $cookie['secure'], 'httponly' => true, 'samesite' => 'Strict']);
session_destroy();
redirect('login.php');
