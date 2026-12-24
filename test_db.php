<?php
/* Checks the database connection and that every table exists. Run: php test_db.php */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/config/config.php';
require_once __DIR__ . '/config/database.php';

$tables = [
    'users', 'categories', 'products', 'orders', 'order_items', 'logistics_shipments', 'shipment_checkpoints',
    'warehouses', 'inquiries', 'audit_logs', 'rate_limits', 'idempotency_keys'
];

try {
    $pdo = Database::getConnection();
} catch (DatabaseUnavailable $e) {
    fwrite(STDERR, "Could not connect: {$e->getMessage()}\nCheck the DB_ settings in .env.\n");
    exit(1);
}

echo 'Connected to ', $pdo->getAttribute(PDO::ATTR_SERVER_VERSION), PHP_EOL;
$existing = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
$missing = array_diff($tables, $existing);
foreach ($tables as $table) {
    echo str_pad("  {$table}", 26), in_array($table, $missing, true)
        ? 'missing'
        : $pdo->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn() . ' rows', PHP_EOL;
}
if ($missing) {
    fwrite(STDERR, "Load database/schema.sql to create the missing tables.\n");
    exit(1);
}
$admins = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
echo $admins ? "Everything is in place.\n" : "Tables are ready. Create an admin with: php scripts/reset_admin_password.php --create --email=you@example.com\n";
