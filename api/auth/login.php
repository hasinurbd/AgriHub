<?php
/* POST /auth/login.php {email, password}: starts a session. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$input = getJsonInput();
$email = filter_var(strtolower(textField($input, 'email')), FILTER_VALIDATE_EMAIL);
$password = $input['password'] ?? '';
if (!$email || !is_string($password) || $password === '' || strlen($password) > 200) {
    sendJsonResponse(false, null, 'Enter your email address and password.', 422);
}

limitRate('login-ip', clientIp(), 40, 900);
limitRate('login', clientIp() . '|' . $email, 6, 900);

$pdo = Database::getConnection();
$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ?');
$stmt->execute([$email]);
$user = $stmt->fetch();

// An unknown address takes as long to refuse as a wrong password.
$hash = $user['password_hash'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
if (!password_verify($password, $hash) || !$user) {
    sendJsonResponse(false, null, 'The email address or password is not right.', 401);
}

if (password_needs_rehash($hash, PASSWORD_BCRYPT, ['cost' => 10])) {
    $user['password_hash'] = password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]);
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$user['password_hash'], $user['id']]);
}

clearRate('login', clientIp() . '|' . $email);
beginSession($user);
recordAuditLog($pdo, (int)$user['id'], 'USER_LOGIN', ['role' => $user['role']]);
sendJsonResponse(true, publicMember($user), 'Signed in.');
