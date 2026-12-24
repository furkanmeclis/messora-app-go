<?php
// route.php (PHP 8 or newer, no packages)
$secret = getenv('MESSORA_SECRET');
if (!$secret) {
    http_response_code(500);
    exit('Set MESSORA_SECRET');
}

function choose_department(array $request): string
{
    // Example data. Look the order up in your own ERP or database instead.
    $orders = ['10482' => 'returned', '10517' => 'shipped'];
    $text = implode(' ', array_column($request['messages'], 'text'));
    $number = preg_match('/[0-9]{5,}/', $text, $match) ? $match[0] : '';
    return ($orders[$number] ?? '') === 'returned' ? 'returns' : 'support';
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
function verify(string $secret, string $header, string $body): bool
{
    $t = '';
    $signatures = [];
    foreach (explode(',', $header) as $part) {
        [$key, $value] = array_pad(explode('=', trim($part), 2), 2, '');
        if ($key === 't') $t = $value;
        if ($key === 'v1') $signatures[] = $value;
    }
    if (abs(time() - (int) $t) > 300) return false; // older than 5 minutes: a replay
    $want = hash_hmac('sha256', $t . '.' . $body, $secret);
    foreach ($signatures as $signature) {
        if (hash_equals($want, $signature)) return true;
    }
    return false;
}

$body = file_get_contents('php://input'); // verify the raw bytes, then parse them
if (!verify($secret, $_SERVER['HTTP_MESSORA_SIGNATURE'] ?? '', $body)) {
    http_response_code(401);
    exit;
}
header('Content-Type: application/json');
echo json_encode(['department' => choose_department(json_decode($body, true))]);
