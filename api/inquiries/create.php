<?php
/* POST /inquiries/create.php: the contact form (submitInquiry in src/lib/inquiries.ts). Public. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$input = getJsonInput();
$row = [
    'id'           => strtolower(textField($input, 'id')),
    'reference'    => textField($input, 'reference'),
    'name'         => textField($input, 'name'),
    'organization' => textField($input, 'organization'),
    'email'        => strtolower(textField($input, 'email')),
    'phone'        => textField($input, 'phone'),
    'role'         => textField($input, 'role', 'other'),
    'message'      => textField($input, 'message')
];

$errors = [];
if (mb_strlen($row['name']) < 2 || mb_strlen($row['name']) > 120) {
    $errors[] = 'Enter your name.';
}
if ($row['email'] !== '' && (!filter_var($row['email'], FILTER_VALIDATE_EMAIL) || strlen($row['email']) > 150)) {
    $errors[] = 'Enter a valid email address.';
}
if ($row['email'] === '' && $row['phone'] === '') {
    $errors[] = 'Leave an email address or a phone number.';
}
if (mb_strlen($row['message']) < 5 || mb_strlen($row['message']) > 4000) {
    $errors[] = 'Write a message of up to 4,000 characters.';
}
if (mb_strlen($row['organization']) > 150 || strlen($row['phone']) > 25) {
    $errors[] = 'One of the fields is too long.';
}
if ($errors) {
    failValidation($errors);
}
if (!in_array($row['role'], ['farmer', 'buyer', 'supplier', 'other'], true)) {
    $row['role'] = 'other';
}

limitRate('inquiry', clientIp(), 8, 3600);

// The browser picks the id and reference so it can show them offline; only well-formed ones are kept.
if (!preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/', $row['id'])) {
    $hex = bin2hex(random_bytes(16));
    $row['id'] = implode('-', [substr($hex, 0, 8), substr($hex, 8, 4), substr($hex, 12, 4), substr($hex, 16, 4), substr($hex, 20)]);
}
if (!preg_match('/^INQ-\d{4}-\d{4,10}$/', $row['reference'])) {
    $row['reference'] = 'INQ-' . date('Y') . '-' . random_int(10000000, 99999999);
}

$pdo = Database::getConnection();
$find = $pdo->prepare('SELECT reference FROM inquiries WHERE id = ?');
$find->execute([$row['id']]);
$sent = $find->fetchColumn();
if ($sent !== false) {
    sendJsonResponse(true, ['id' => $row['id'], 'reference' => $sent, 'status' => 'new'], 'Message already received.');
}

$insert = $pdo->prepare('INSERT INTO inquiries (id, reference, name, organization, email, phone, role, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
try {
    $insert->execute(array_values($row));
} catch (PDOException $e) {
    if ($e->getCode() !== '23000') {
        throw $e;
    }
    // Two people got the same short reference in the same second.
    $row['reference'] = 'INQ-' . date('Y') . '-' . random_int(10000000, 99999999);
    $insert->execute(array_values($row));
}
sendJsonResponse(true, ['id' => $row['id'], 'reference' => $row['reference'], 'status' => 'new'], 'Message received.', 201);
