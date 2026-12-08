# WooCommerce

## 1.0.0

- First version: connect one or more WooCommerce stores (WooCommerce's own approval or REST API keys), order created, order status changed, payment pending and customer created events for automations, and the "add order note" and "update order status" automation steps. Health checks every five minutes; uninstalling removes Messora's webhooks from the stores and deletes the stored keys.
- Ready-made messages: order confirmation, shipped, delivered and payment reminder template drafts (never submitted to Meta by Messora) and four disabled automations that send them; the Market shows them before installing.
