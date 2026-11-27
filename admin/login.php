<?php
require_once __DIR__ . '/bootstrap.php';
if (!empty($_SESSION['admin_id'])) {
    require_admin();
    redirect('index.php');
}
$error = '';
$username = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $username = field('username');
    $password = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';
    $error = 'Unable to log in. Check your credentials or try again later.';
    try {
        $query = database()->prepare('SELECT *, (locked_until > NOW()) AS locked FROM admins WHERE username = ?');
        $query->execute([mb_substr($username, 0, 80)]);
        $admin = $query->fetch();
        $valid = strlen($password) <= 1024 && password_verify($password, $admin['password_hash'] ?? '$2y$10$Nfj2Uur2tB70AX52nd9xiuU4kiemSVMMOaqNy1SSYLxA.6v.apE/y');
        $sessionLocked = ($_SESSION['login_wait_until'] ?? 0) > time();
        if ($valid && $admin && !$admin['locked'] && !$sessionLocked && mb_strlen($username) <= 80) {
            $hash = password_needs_rehash($admin['password_hash'], PASSWORD_DEFAULT) ? password_hash($password, PASSWORD_DEFAULT) : $admin['password_hash'];
            database()->prepare('UPDATE admins SET failed_attempts = 0, locked_until = NULL, password_hash = ? WHERE id = ?')->execute([$hash, $admin['id']]);
            session_regenerate_id(true);
            $_SESSION = ['admin_id' => (int) $admin['id'], 'admin_name' => $admin['username'], 'signed_in' => time(), 'last_active' => time()];
            csrf_token();
            redirect('index.php');
        }
        if ($admin && !$admin['locked'] && !$sessionLocked) {
            database()->prepare('UPDATE admins SET locked_until = CASE WHEN failed_attempts >= 4 THEN DATE_ADD(NOW(), INTERVAL 1 MINUTE) ELSE NULL END, failed_attempts = LEAST(failed_attempts + 1, 5) WHERE id = ?')->execute([$admin['id']]);
        }
        $_SESSION['login_failures'] = ($_SESSION['login_failures'] ?? 0) + 1;
        if ($_SESSION['login_failures'] >= 5) {
            $_SESSION['login_wait_until'] = time() + 60;
            $_SESSION['login_failures'] = 0;
        }
        http_response_code(401);
    } catch (Throwable $exception) {
        error_log('Tide admin login: ' . $exception->getMessage());
        $error = 'Login is temporarily unavailable. Please try again later.';
        http_response_code(503);
    }
} elseif ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET, POST');
    abort_page(405, 'Please use the login form.');
}
page_header('Admin login');
?>
<section class="panel login-panel"><span class="eyebrow">WELCOME BACK, CAPTAIN</span><h1>Admin login</h1><p class="muted">Keep good food on the horizon.</p>
<?php if ($error): ?><p class="notice error" role="alert"><?= e($error) ?></p><?php endif; ?>
<form method="post" action="login.php"><?php csrf_input(); ?>
<label for="username">Username<input id="username" name="username" autocomplete="username" maxlength="80" value="<?= e($username) ?>" required></label>
<label for="password">Password<input id="password" name="password" type="password" autocomplete="current-password" maxlength="1024" required></label>
<button class="button primary" type="submit">Log in ↗</button></form><a class="back-link" href="../index.html">← Back to Tide &amp; Table</a></section>
<?php page_footer(); ?>
