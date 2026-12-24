<?php
// route.php (PHP 8 or newer, no packages)
const API = 'https://acme.messora.tech/api/v1';
$secret = getenv('MESSORA_SECRET');
$webhookSecret = getenv('MESSORA_WEBHOOK_SECRET');
$apiKey = getenv('MESSORA_API_KEY');
if (!$secret || !$webhookSecret || !$apiKey) {
    http_response_code(500);
    exit('Set MESSORA_SECRET, MESSORA_WEBHOOK_SECRET and MESSORA_API_KEY');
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

// Sends the answer. 409 means it came too late or was answered already.
function answer(array $request, string $apiKey): void
{
    $url = API . '/conversations/' . $request['conversation']['id'] . '/route';
    $sent = @file_get_contents($url, false, stream_context_create(['http' => [
        'method' => 'POST',
        'header' => ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'],
        'content' => json_encode(['department' => choose_department($request)]),
        'timeout' => 5,
    ]]));
    if ($sent === false) error_log('Messora answered: ' . error_get_last()['message']);
}

$body = file_get_contents('php://input'); // verify the raw bytes, then parse them
$signature = $_SERVER['HTTP_MESSORA_SIGNATURE'] ?? '';
if (verify($webhookSecret, $signature, $body)) {
    // A real event: accept it, and answer through the API.
    http_response_code(204);
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    $event = json_decode($body, true);
    if ($event['type'] === 'conversation.routing_requested') answer($event['data'], $apiKey);
} elseif (verify($secret, $signature, $body)) {
    // The panel's test: the bare request, answered in the response.
    header('Content-Type: application/json');
    echo json_encode(['department' => choose_department(json_decode($body, true))]);
} else {
    http_response_code(401);
}
