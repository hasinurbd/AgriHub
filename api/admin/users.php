<?php
/* /admin/users.php: GET list, POST create, PUT update, PATCH verify, DELETE ?id=. Admin only. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

const USER_ROLES = ['admin', 'farmer', 'supplier', 'buyer'];

$admin = requireRole('admin');
$pdo = Database::getConnection();
$method = requestMethod();

if ($method === 'GET') {
    $where = ['1 = 1'];
    $params = [];
    $role = textField($_GET, 'role');
    if (in_array($role, USER_ROLES, true)) {
        $where[] = 'role = ?';
        $params[] = $role;
    }
    $search = textField($_GET, 'search');
    if ($search !== '') {
        $where[] = "(full_name LIKE ? OR email LIKE ? OR COALESCE(business_name, '') LIKE ?)";
        array_push($params, ...array_fill(0, 3, likePattern($search)));
    }
    $stmt = $pdo->prepare('SELECT * FROM users WHERE ' . implode(' AND ', $where) . ' ORDER BY id');
    $stmt->execute($params);
    sendJsonResponse(true, array_map(fn($u) => publicMember($u) + ['updated_at' => $u['updated_at']], $stmt->fetchAll()), 'Members.');
}

$input = getJsonInput();
$id = (int)($input['id'] ?? $input['user_id'] ?? $_GET['id'] ?? 0);
$existing = null;
if ($method !== 'POST') {
    $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $existing = $stmt->fetch();
    if (!$existing) {
        sendJsonResponse(false, null, 'Member not found.', 404);
    }
}

if ($method === 'PATCH') {
    if (!isset($input['is_verified'])) {
        failValidation(['Say whether the member is verified.']);
    }
    $verified = (bool)$input['is_verified'];
    $pdo->prepare('UPDATE users SET is_verified = ? WHERE id = ?')->execute([$verified ? 1 : 0, $id]);
    recordAuditLog($pdo, $admin['id'], 'USER_VERIFICATION_UPDATED', ['target_user_id' => $id, 'is_verified' => $verified]);
    sendJsonResponse(true, ['user_id' => $id, 'is_verified' => $verified], $verified ? 'Member verified.' : 'Verification removed.');
}

if ($method === 'DELETE') {
    if ($id === $admin['id']) {
        sendJsonResponse(false, null, 'You cannot delete the account you are signed in with.', 409);
    }
    try {
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            sendJsonResponse(false, null, 'This member has lots, orders or trips on record, so the account cannot be deleted.', 409);
        }
        throw $e;
    }
    recordAuditLog($pdo, $admin['id'], 'USER_DELETED', ['target_user_id' => $id, 'role' => $existing['role']]);
    sendJsonResponse(true, ['id' => $id], 'Member deleted.');
}

$role = textField($input, 'role', $existing['role'] ?? 'buyer');
$row = ['role' => $role, 'full_name' => textField($input, 'full_name')];
foreach (['phone' => 25, 'business_name' => 150, 'tax_or_nid_no' => 80, 'address' => 500] as $field => $max) {
    // A field the client did not send keeps its value.
    $row[$field] = array_key_exists($field, $input) ? (textField($input, $field) ?: null) : ($existing[$field] ?? null);
    $lengths[$field] = mb_strlen((string)$row[$field]) <= $max;
}
$row['is_verified'] = isset($input['is_verified']) ? ($input['is_verified'] ? 1 : 0) : (int)($existing['is_verified'] ?? 0);

$errors = [];
$password = $input['password'] ?? '';
$temporary = null;
if (mb_strlen($row['full_name']) < 2 || mb_strlen($row['full_name']) > 120) {
    $errors[] = 'Enter the member\'s full name.';
}
if (!in_array($role, USER_ROLES, true)) {
    $errors[] = 'Unknown role.';
}
if (in_array(false, $lengths, true)) {
    $errors[] = 'One of the fields is too long.';
}
if (!is_string($password) || ($password !== '' && (strlen($password) < 8 || strlen($password) > 72))) {
    $errors[] = 'The password must be 8 to 72 characters.';
}
if (!$existing) {
    $row['email'] = filter_var(strtolower(textField($input, 'email')), FILTER_VALIDATE_EMAIL);
    if (!$row['email'] || strlen($row['email']) > 150) {
        $errors[] = 'Enter a valid email address.';
    }
    if ($password === '') {
        $password = $temporary = rtrim(strtr(base64_encode(random_bytes(9)), '+/', 'xy'), '=');
    }
}
if ($errors) {
    failValidation($errors);
}
if ($existing && $id === $admin['id'] && $role !== 'admin') {
    sendJsonResponse(false, null, 'You cannot take the admin role away from yourself.', 409);
}
if ($password !== '') {
    $row['password_hash'] = password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]);
}

$columns = array_keys($row);
if ($existing) {
    $pdo->prepare('UPDATE users SET ' . implode(', ', array_map(fn($c) => "{$c} = ?", $columns)) . ' WHERE id = ?')
        ->execute([...array_values($row), $id]);
    if ($id === $admin['id'] && $password !== '') {
        $_SESSION['pw_stamp'] = passwordStamp($row['password_hash']);
    }
} else {
    try {
        $pdo->prepare('INSERT INTO users (' . implode(', ', $columns) . ') VALUES (' . implode(', ', array_fill(0, count($columns), '?')) . ')')
            ->execute(array_values($row));
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            sendJsonResponse(false, null, 'An account with this email address already exists.', 409);
        }
        throw $e;
    }
    $id = (int)$pdo->lastInsertId();
}
recordAuditLog($pdo, $admin['id'], $existing ? 'USER_UPDATED' : 'USER_CREATED', [
    'target_user_id' => $id, 'role' => $role, 'password_changed' => $existing && $password !== ''
]);

$stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
$stmt->execute([$id]);
$data = publicMember($stmt->fetch());
if ($temporary) {
    $data['temporary_password'] = $temporary;
}
sendJsonResponse(true, $data, $existing ? 'Member saved.' : 'Member added.', $existing ? 200 : 201);
