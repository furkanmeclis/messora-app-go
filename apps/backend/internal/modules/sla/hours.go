// Package sla is the departments-sla extension (departments spec D14):
// response and resolution clocks counted in a department's business
// hours, warnings, breaches and the 24-hour window countdown.
package sla

import "github.com/furkanmeclis/messora-app-go/internal/shared/businesshours"

// Hours are a department's business hours (departments.business_hours).
type Hours = businesshours.Hours

// ParseHours reads business hours; empty input (or JSON null) is nil
// Hours, around the clock.
func ParseHours(raw []byte) (*Hours, error) { return businesshours.ParseHours(raw) }
