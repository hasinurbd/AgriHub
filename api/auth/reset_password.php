<?php
/*
 * POST /auth/reset_password.php
 * Signed in:  {current_password, new_password}
 * Signed out: {email, verification_ref, new_password}, where verification_ref is the trade licence or
 * NID number given at registration. A phone number is not enough, because phone numbers are widely known.
 * Admin passwords are only reset from the command line (scripts/reset_admin_password.php).
 */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$input = getJsonInput();
$newPassword = $input['new_password'] ?? '';
if (!is_string($newPassword) || strlen($newPassword) < 8 || strlen($newPassword) > 72) {
    sendJsonResponse(false, null, 'The new password must be 8 to 72 characters.', 422);
}

$pdo = Database::getConnection();
$save = function (array $user) use ($pdo, $newPassword): array {
    $user['password_hash'] = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 10]);
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$user['password_hash'], $user['id']]);
    return $user;
};

$member = pageIsAnotherMembers() ? requireAuth() : currentMember();
if ($member) {
    limitRate('password-change', (string)$member['id'], 8, 900);
    $current = $input['current_password'] ?? '';
    if (!is_string($current) || !password_verify($current, $member['password_hash'])) {
        sendJsonResponse(false, null, 'The current password is not right.', 403);
    }
    beginSession($save($member));
    recordAuditLog($pdo, $member['id'], 'PASSWORD_CHANGED');
    sendJsonResponse(true, null, 'Password changed. Other devices have been signed out.');
}

$email = filter_var(strtolower(textField($input, 'email')), FILTER_VALIDATE_EMAIL);
$reference = preg_replace('/[^a-z0-9]/', '', strtolower(textField($input, 'verification_ref')));
if (!$email || strlen($reference) < 6) {
    sendJsonResponse(false, null, 'Enter your email address and the trade licence or NID number on your account.', 422);
}

limitRate('reset-ip', clientIp(), 10, 3600);
limitRate('reset', $email, 5, 3600);

$stmt = $pdo->prepare("SELECT * FROM users WHERE email = ? AND role <> 'admin'");
$stmt->execute([$email]);
$user = $stmt->fetch();
$stored = preg_replace('/[^a-z0-9]/', '', strtolower((string)($user['tax_or_nid_no'] ?? '')));
if (!$user || $stored === '' || !hash_equals($stored, $reference)) {
    sendJsonResponse(false, null, 'Those details do not match an account. Contact us if you need help getting back in.', 403);
}

$save($user);
recordAuditLog($pdo, (int)$user['id'], 'PASSWORD_RESET');
sendJsonResponse(true, null, 'Password changed. You can sign in with it now.');
