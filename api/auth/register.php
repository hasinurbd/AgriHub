<?php
/* POST /auth/register.php: a new farmer, buyer or carrier. Admin accounts are never made here. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$input = getJsonInput();
$fullName = textField($input, 'full_name');
$email = filter_var(strtolower(textField($input, 'email')), FILTER_VALIDATE_EMAIL);
$password = $input['password'] ?? '';
$role = textField($input, 'role', 'buyer');
$fields = [
    'phone'         => textField($input, 'phone'),
    'business_name' => textField($input, 'business_name'),
    'tax_or_nid_no' => textField($input, 'tax_or_nid_no'),
    'address'       => textField($input, 'address')
];

$errors = [];
if (mb_strlen($fullName) < 2 || mb_strlen($fullName) > 120) {
    $errors[] = 'Enter your full name.';
}
if (!$email || strlen($email) > 150) {
    $errors[] = 'Enter a valid email address.';
}
if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) {
    $errors[] = 'The password must be 8 to 72 characters.';
}
if (!in_array($role, ['farmer', 'supplier', 'buyer'], true)) {
    $errors[] = 'Choose farmer, buyer or transport.';
}
if (strlen($fields['phone']) > 25 || mb_strlen($fields['business_name']) > 150
    || mb_strlen($fields['tax_or_nid_no']) > 80 || mb_strlen($fields['address']) > 500) {
    $errors[] = 'One of the fields is too long.';
}
if ($errors) {
    failValidation($errors);
}

limitRate('register', clientIp(), 10, 3600);

$pdo = Database::getConnection();
// Growers and carriers are checked by an admin first; buyers can order at once.
$verified = $role === 'buyer' ? 1 : 0;
try {
    $pdo->prepare(
        'INSERT INTO users (role, full_name, email, password_hash, phone, business_name, tax_or_nid_no, address, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $role, $fullName, $email, password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]),
        ...array_map(fn($v) => $v !== '' ? $v : null, array_values($fields)), $verified
    ]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        sendJsonResponse(false, null, 'An account with this email address already exists.', 409);
    }
    throw $e;
}

$id = (int)$pdo->lastInsertId();
recordAuditLog($pdo, $id, 'USER_REGISTERED', ['role' => $role]);
sendJsonResponse(true, [
    'id'            => $id,
    'role'          => $role,
    'full_name'     => $fullName,
    'email'         => $email,
    'business_name' => $fields['business_name'],
    'is_verified'   => (bool)$verified
], 'Account created.', 201);
