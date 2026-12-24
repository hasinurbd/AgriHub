<?php
/* POST /auth/profile.php {full_name, phone, business_name, address, tax_or_nid_no, email, current_password}
   A member edits their own details. A field that is not sent keeps its value. A new email or a new
   trade licence or NID number needs the password, because both are used to get back into an account. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$member = requireRole();
$input = getJsonInput();
$pdo = Database::getConnection();

$fullName = textField($input, 'full_name', $member['full_name']);
$email = array_key_exists('email', $input)
    ? filter_var(strtolower(textField($input, 'email')), FILTER_VALIDATE_EMAIL)
    : $member['email'];
$errors = [];
if (mb_strlen($fullName) < 2 || mb_strlen($fullName) > 120) {
    $errors[] = 'Enter your full name.';
}
if (!$email || strlen($email) > 150) {
    $errors[] = 'Enter a valid email address.';
}
$row = ['full_name' => $fullName, 'email' => $email];
$tooLong = false;
foreach (['phone' => 25, 'business_name' => 150, 'tax_or_nid_no' => 80, 'address' => 500] as $field => $max) {
    $value = array_key_exists($field, $input) ? textField($input, $field) : (string)$member[$field];
    $tooLong = $tooLong || mb_strlen($value) > $max;
    $row[$field] = $value !== '' ? $value : null;
}
if ($tooLong) {
    $errors[] = 'One of the fields is too long.';
}
if ($errors) {
    failValidation($errors);
}

$changed = array_keys(array_filter($row, fn($value, $field) => (string)$value !== (string)$member[$field], ARRAY_FILTER_USE_BOTH));
if (array_intersect(['email', 'tax_or_nid_no'], $changed)) {
    limitRate('password-change', (string)$member['id'], 8, 900);
    $password = $input['current_password'] ?? '';
    if (!is_string($password) || !password_verify($password, $member['password_hash'])) {
        sendJsonResponse(false, null, 'Enter your current password to change the email address or the trade licence or NID number.', 403);
    }
    clearRate('password-change', (string)$member['id']);
}
if (in_array('tax_or_nid_no', $changed, true) && in_array($member['role'], ['farmer', 'supplier'], true)) {
    // An admin checked the old number, not this one.
    $row['is_verified'] = 0;
}

try {
    $pdo->prepare('UPDATE users SET ' . implode(', ', array_map(fn($c) => "{$c} = ?", array_keys($row))) . ' WHERE id = ?')
        ->execute([...array_values($row), $member['id']]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        sendJsonResponse(false, null, 'An account with this email address already exists.', 409);
    }
    throw $e;
}

if ($changed) {
    recordAuditLog($pdo, $member['id'], 'PROFILE_UPDATED', ['fields' => $changed]);
}
sendJsonResponse(true, publicMember(array_merge($member, $row)), 'Details saved.');
