Add `markUncollectible(id)`: writes off an invoice. Status becomes `uncollectible` and `markedUncollectibleAt` is recorded. Returns the invoice.
Only an open invoice that is already past its due date may be written off; anything else fails with `INVALID_STATE`.
