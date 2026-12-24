curl -X POST 'https://acme.messora.tech/api/v1/conversations/01a20000-0000-7000-8000-000000000001/route' \
  -H 'Authorization: Bearer msk_live_…' \
  -H 'Content-Type: application/json' \
  --data-binary '{"department":"returns","assignee":"ayse@example.com","note":"Order 10482 was returned"}'
