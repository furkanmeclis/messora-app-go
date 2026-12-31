package credits

import "context"

// spareShare is the part of the credits (one in spareShare) that work nobody
// waits for leaves alone: it is for the AI profiles that answer customers.
const spareShare = 10

// Spare reports whether the context tenant has credits for Ora's own work
// (docs/ASSISTANT.md "Ora's own work"): it stops first when they run low.
func (s *Service) Spare(ctx context.Context) (bool, error) {
	b, err := s.Balance(ctx)
	return err == nil && b.Spare(), err
}

// Spare reports whether more than the reserve is left.
func (b Balance) Spare() bool { return b.Unlimited || b.Remaining > b.Granted/spareShare }
