<?php
/*
 * Sets an admin's password, or creates the first admin. Command line only.
 *   php scripts/reset_admin_password.php --email=you@example.com
 *   php scripts/reset_admin_password.php --create --email=you@example.com --name="Your Name"
 * The password is asked for, so it does not end up in the shell history.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../config/database.php';

function fail(string $message): void {
    fwrite(STDERR, $message . PHP_EOL);
    exit(1);
}

$options = getopt('', ['email:', 'name:', 'create']);
$create = isset($options['create']);
$email = filter_var(strtolower(trim((string)($options['email'] ?? ''))), FILTER_VALIDATE_EMAIL);
if (!$email) {
    fail('Usage: php scripts/reset_admin_password.php --email=you@example.com [--create --name="Your Name"]');
}

try {
    $pdo = Database::getConnection();
    $stmt = $pdo->prepare('SELECT id, role FROM users WHERE email = ?');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if ($create && $user) {
        fail("{$email} already has an account.");
    }
    if (!$create && (!$user || $user['role'] !== 'admin')) {
        fail("{$email} is not an admin account. Add --create to make a new one.");
    }

    fwrite(STDOUT, "New password for {$email} (8 to 72 characters): ");
    $hidden = function_exists('shell_exec') && stream_isatty(STDIN) && PHP_OS_FAMILY !== 'Windows';
    if ($hidden) {
        shell_exec('stty -echo');
    }
    $password = rtrim((string)fgets(STDIN), "\r\n");
    if ($hidden) {
        shell_exec('stty echo');
    }
    fwrite(STDOUT, PHP_EOL);
    if (strlen($password) < 8 || strlen($password) > 72) {
        fail('The password must be 8 to 72 characters.');
    }
    $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]);

    if ($create) {
        $pdo->prepare("INSERT INTO users (role, full_name, email, password_hash, is_verified) VALUES ('admin', ?, ?, ?, 1)")
            ->execute([trim((string)($options['name'] ?? '')) ?: 'Administrator', $email, $hash]);
        $id = (int)$pdo->lastInsertId();
    } else {
        $id = (int)$user['id'];
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$hash, $id]);
    }
    $pdo->prepare("INSERT INTO audit_logs (user_id, action, ip_address, user_agent, details) VALUES (?, ?, '127.0.0.1', 'Command line', '{}')")
        ->execute([$id, $create ? 'ADMIN_CREATED_CLI' : 'ADMIN_PASSWORD_RESET_CLI']);
    echo $create ? "Admin {$email} created.\n" : "Password changed. Any open sessions for {$email} have ended.\n";
} catch (PDOException | DatabaseUnavailable $e) {
    fail('Database error: ' . $e->getMessage());
}
