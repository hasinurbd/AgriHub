<?php
/* POST /inquiries/update.php {id, status}: admin only. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST', 'PATCH');

$admin = requireRole('admin');
$input = getJsonInput();
$id = strtolower(textField($input, 'id'));
$status = textField($input, 'status');
if ($id === '' || !in_array($status, ['new', 'in_progress', 'closed'], true)) {
    sendJsonResponse(false, null, 'A message and one of these states are needed: new, in_progress, closed.', 422);
}

$pdo = Database::getConnection();
$find = $pdo->prepare('SELECT reference FROM inquiries WHERE id = ?');
$find->execute([$id]);
$reference = $find->fetchColumn();
if ($reference === false) {
    sendJsonResponse(false, null, 'Message not found.', 404);
}
$pdo->prepare('UPDATE inquiries SET status = ? WHERE id = ?')->execute([$status, $id]);
recordAuditLog($pdo, $admin['id'], 'INQUIRY_UPDATED', ['reference' => $reference, 'status' => $status]);
sendJsonResponse(true, ['id' => $id, 'status' => $status], 'Message updated.');
