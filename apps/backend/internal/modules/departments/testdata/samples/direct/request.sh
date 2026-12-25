SECRET='mcls_…'
BODY='{"messages":[{"id":"01a20000-0000-7000-8000-000000000002","text":"I want to return order 10482","type":"text","media_type":null}],"conversation":{"id":"01a20000-0000-7000-8000-000000000001","receiving_number":"+90 850 000 00 00","reopened":false,"last_closed_at":null},"contact":{"id":"01a20000-0000-7000-8000-000000000003","name":"Ayşe Örnek","phone":"+905550000000","tags":["vip"],"custom_fields":{"branch":"C-1042","customer_no":"C-1042"},"language":"tr"},"previous_departments":[{"department":{"id":"01a20000-0000-7000-8000-000000000101","code":"support","name":"Support"},"from":"2026-11-02T10:00:00Z","to":"2026-11-03T08:00:00Z"}],"departments":[{"id":"01a20000-0000-7000-8000-000000000101","code":"support","name":"Support"},{"id":"01a20000-0000-7000-8000-000000000102","code":"returns","name":"Returns & '\''exchanges'\''"}]}'
T=$(date +%s)
SIGNATURE=$(printf '%s.%s' "$T" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')
curl 'https://erp.example.com/messora/route' \
  -H 'Content-Type: application/json' \
  -H "Messora-Signature: t=$T,v1=$SIGNATURE" \
  --data-binary "$BODY"
