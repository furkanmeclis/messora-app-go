package messaging

import (
	"time"

	"github.com/prometheus/client_golang/prometheus"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// SendMetrics measures how long messages wait in Messora before Meta is
// called.
type SendMetrics struct {
	wait *prometheus.HistogramVec
}

// NewSendMetrics registers the metrics on reg.
func NewSendMetrics(reg prometheus.Registerer) *SendMetrics {
	m := &SendMetrics{wait: prometheus.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "messora_send_wait_seconds",
		Help:    "Time from storing a message to its first request to Meta, by source (inbox, api, automation, ai, campaign …).",
		Buckets: []float64{.05, .1, .25, .5, 1, 2, 5, 10, 30, 60, 300},
	}, []string{"source"})}
	reg.MustRegister(m.wait)
	return m
}

// SetSendMetrics makes Send record m (nil: nothing).
func (s *Service) SetSendMetrics(m *SendMetrics) { s.sendMetrics = m }

// first records the wait of a message Meta is about to get for the first
// time; retries and deferrals after an answer of Meta are not a wait of ours.
func (m *SendMetrics) first(msg db.Message) {
	if m == nil || msg.Attempts != 1 {
		return
	}
	m.wait.WithLabelValues(msg.Source).Observe(max(time.Since(msg.CreatedAt), 0).Seconds())
}
