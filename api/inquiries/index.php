<?php
/* GET /inquiries/index.php?status=: admin only, newest first, in the shape of Inquiry in src/lib/inquiries.ts. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');
requireRole('admin');

$status = textField($_GET, 'status');
$filter = in_array($status, ['new', 'in_progress', 'closed'], true);
$stmt = Database::getConnection()->prepare('SELECT * FROM inquiries' . ($filter ? ' WHERE status = ?' : '') . ' ORDER BY created_at DESC, reference DESC LIMIT 500');
$stmt->execute($filter ? [$status] : []);

sendJsonResponse(true, array_map(fn($i) => [
    'id'           => $i['id'],
    'reference'    => $i['reference'],
    'name'         => $i['name'],
    'organization' => $i['organization'],
    'email'        => $i['email'],
    'phone'        => $i['phone'],
    'role'         => $i['role'],
    'message'      => $i['message'],
    'status'       => $i['status'],
    'delivered'    => true,
    'createdAt'    => date('c', strtotime($i['created_at']))
], $stmt->fetchAll()), 'Messages.');
