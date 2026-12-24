<?php
/* GET /logistics/carriers.php: the verified carriers a farmer or an admin can put on an order. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');

requireVerified(requireRole('farmer', 'admin'));

$rows = Database::getConnection()->query(
    "SELECT id, full_name, business_name, phone FROM users
     WHERE role = 'supplier' AND is_verified = 1 ORDER BY COALESCE(business_name, full_name), id"
)->fetchAll();

sendJsonResponse(true, array_map(fn($c) => ['id' => (int)$c['id']] + $c, $rows), 'Carriers.');
