package campaigns

import (
	"math"
	"slices"
)

// Whether a difference between compared rates can be chance
// (docs/CAMPAIGN_ANALYTICS.md "Real or chance").
//
// With one campaign on each side it is Pearson's chi-square test of the
// k × 2 table. When a side has several campaigns, campaigns of the same side
// also differ from each other (day, text, audience); that spread is measured
// and the test becomes the F test of a quasi-binomial model, so a difference
// has to stand out from what the campaigns do among themselves, not only
// from the luck of single people. The metrics tested together are corrected
// with Holm's method, and so is the search for the side that stands out.
// A test needs enough people: at least chanceMinPeople on each side and
// chanceMinExpected expected yes and no answers in each.
const (
	chanceMinPeople   = 100
	chanceMinExpected = 10.0
	chanceLikely      = 0.01
	chanceMaybe       = 0.05
	// chanceFewCampaigns is up to how many degrees of freedom the spread
	// between campaigns is hardly known.
	chanceFewCampaigns = 3
)

// Verdicts of Chance.
const (
	VerdictTooFew = "too_few" // not enough people: nothing is said
	VerdictShared = "shared"  // a campaign is on both sides: not testable
	VerdictChance = "chance"  // may well be chance
	// VerdictFewCampaigns: more than the luck of single people, but too few
	// campaigns to tell it from what campaigns do among themselves.
	VerdictFewCampaigns = "few_campaigns"
	VerdictMaybe        = "maybe"  // hints at a real difference
	VerdictLikely       = "likely" // hardly chance
)

// Chance is what can be said about one rate across the columns.
type Chance struct {
	Metric  string `json:"metric"`
	Verdict string `json:"verdict"`
	// P is the corrected p value; nil when nothing was tested.
	P *float64 `json:"p,omitempty"`
	// Leader is the column whose rate is above every other one's beyond
	// chance (nil: no single one).
	Leader *string `json:"leader,omitempty"`
	// Several says that campaigns of one side were weighed against each other.
	Several bool `json:"several"`
	// people is the p value that knows only the luck of single people, for
	// a test with few campaigns.
	people *float64
}

// trial is one campaign's yes answers out of n people.
type trial struct{ yes, n int64 }

func sum(ts []trial) (t trial) {
	for _, x := range ts {
		t.yes += x.yes
		t.n += x.n
	}
	return t
}

// enough reports whether the columns have the people a test needs.
func enough(cols [][]trial) bool {
	var all trial
	for _, c := range cols {
		s := sum(c)
		all.yes, all.n = all.yes+s.yes, all.n+s.n
	}
	if len(cols) < 2 || all.n == 0 {
		return false
	}
	p := float64(all.yes) / float64(all.n)
	for _, c := range cols {
		n := float64(sum(c).n)
		if n < chanceMinPeople || n*p < chanceMinExpected || n*(1-p) < chanceMinExpected {
			return false
		}
	}
	return true
}

// spread is how much the campaigns of one column differ beyond the luck of
// single people (1: not at all), and the degrees of freedom it rests on.
func spread(cols [][]trial) (phi float64, df int) {
	x2 := 0.0
	for _, c := range cols {
		s := sum(c)
		if s.n == 0 {
			continue
		}
		p := float64(s.yes) / float64(s.n)
		used := 0
		for _, t := range c {
			if t.n == 0 {
				continue
			}
			used++
			if p > 0 && p < 1 {
				d := float64(t.yes) - float64(t.n)*p
				x2 += d * d / (float64(t.n) * p * (1 - p))
			}
		}
		df += max(0, used-1)
	}
	if df == 0 {
		return 1, 0
	}
	return math.Max(1, x2/float64(df)), df
}

// between is the p value of "all columns have the same rate".
func between(cols [][]trial, phi float64, df int) float64 {
	var all trial
	for _, c := range cols {
		s := sum(c)
		all.yes, all.n = all.yes+s.yes, all.n+s.n
	}
	p := float64(all.yes) / float64(all.n)
	if p <= 0 || p >= 1 {
		return 1
	}
	x2 := 0.0
	for _, c := range cols {
		s := sum(c)
		d := float64(s.yes) - float64(s.n)*p
		x2 += d * d / (float64(s.n) * p * (1 - p))
	}
	k := float64(len(cols) - 1)
	if df == 0 {
		return chiSquareTail(x2, k)
	}
	return fTail(x2/k/phi, k, float64(df))
}

// chanceOf tests one metric; the p value is not corrected yet.
func chanceOf(metric string, ids []string, cols [][]trial) (Chance, bool) {
	out := Chance{Metric: metric, Verdict: VerdictTooFew}
	if !enough(cols) {
		return out, false
	}
	phi, df := spread(cols)
	p := between(cols, phi, df)
	out.P, out.Several = &p, df > 0
	if df > 0 && df <= chanceFewCampaigns {
		luck := between(cols, 1, 0)
		out.people = &luck
	}
	rate := func(c []trial) float64 { s := sum(c); return float64(s.yes) / float64(s.n) }
	top := 0
	for i := range cols {
		if rate(cols[i]) > rate(cols[top]) {
			top = i
		}
	}
	ps := make([]float64, 0, len(cols)-1)
	for i := range cols {
		if i != top {
			ps = append(ps, between([][]trial{cols[top], cols[i]}, phi, df))
		}
	}
	if slices.Max(holm(ps)) < chanceMaybe {
		out.Leader = &ids[top]
	}
	return out, true
}

// chances tests the metrics and corrects them together.
func chances(in []Chance, tested []bool) []Chance {
	ps, at := []float64{}, []int{}
	for i, ok := range tested {
		if ok {
			ps, at = append(ps, *in[i].P), append(at, i)
		}
	}
	for j, p := range holm(ps) {
		c := &in[at[j]]
		rounded := math.Round(p*10000) / 10000
		c.P = &rounded
		switch {
		case p < chanceLikely:
			c.Verdict = VerdictLikely
		case p < chanceMaybe:
			c.Verdict = VerdictMaybe
		case c.people != nil && *c.people*float64(len(ps)) < chanceMaybe:
			c.Verdict, c.Leader = VerdictFewCampaigns, nil
		default:
			c.Verdict, c.Leader = VerdictChance, nil
		}
	}
	return in
}

// holm corrects p values for being looked at together (Holm–Bonferroni).
func holm(ps []float64) []float64 {
	order := make([]int, len(ps))
	for i := range order {
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int {
		switch {
		case ps[a] < ps[b]:
			return -1
		case ps[a] > ps[b]:
			return 1
		}
		return 0
	})
	out, worst := make([]float64, len(ps)), 0.0
	for i, at := range order {
		worst = math.Max(worst, math.Min(1, ps[at]*float64(len(ps)-i)))
		out[at] = worst
	}
	return out
}

// chiSquareTail is P(X ≥ x) of the chi-square distribution.
func chiSquareTail(x, df float64) float64 {
	if x <= 0 {
		return 1
	}
	return gammaTail(df/2, x/2)
}

// gammaTail is the regularised upper incomplete gamma function Q(a, x)
// (series below a+1, Lentz's continued fraction above).
func gammaTail(a, x float64) float64 {
	lg, _ := math.Lgamma(a)
	front := math.Exp(-x + a*math.Log(x) - lg)
	if x < a+1 {
		term := 1 / a
		total := term
		for n := 1; n < 1000; n++ {
			term *= x / (a + float64(n))
			total += term
			if term < total*1e-15 {
				break
			}
		}
		return math.Max(0, 1-total*front)
	}
	const tiny = 1e-300
	b := x + 1 - a
	c, d := 1/tiny, 1/b
	h := d
	for i := 1; i < 1000; i++ {
		an := -float64(i) * (float64(i) - a)
		b += 2
		if d = an*d + b; math.Abs(d) < tiny {
			d = tiny
		}
		if c = b + an/c; math.Abs(c) < tiny {
			c = tiny
		}
		d = 1 / d
		h *= d * c
		if math.Abs(d*c-1) < 1e-15 {
			break
		}
	}
	return front * h
}

// fTail is P(X ≥ f) of the F distribution with d1 and d2 degrees of freedom.
func fTail(f, d1, d2 float64) float64 {
	if f <= 0 {
		return 1
	}
	return betaPart(d2/2, d1/2, d2/(d2+d1*f))
}

// betaPart is the regularised incomplete beta function I_x(a, b).
func betaPart(a, b, x float64) float64 {
	if x <= 0 {
		return 0
	}
	if x >= 1 {
		return 1
	}
	la, _ := math.Lgamma(a)
	lb, _ := math.Lgamma(b)
	lab, _ := math.Lgamma(a + b)
	front := math.Exp(lab - la - lb + a*math.Log(x) + b*math.Log1p(-x))
	if x < (a+1)/(a+b+2) {
		return front * betaFraction(a, b, x) / a
	}
	return 1 - front*betaFraction(b, a, 1-x)/b
}

func betaFraction(a, b, x float64) float64 {
	const tiny = 1e-300
	c, d := 1.0, 1-(a+b)*x/(a+1)
	if math.Abs(d) < tiny {
		d = tiny
	}
	d = 1 / d
	h := d
	step := func(num float64) float64 {
		if d = 1 + num*d; math.Abs(d) < tiny {
			d = tiny
		}
		if c = 1 + num/c; math.Abs(c) < tiny {
			c = tiny
		}
		d = 1 / d
		h *= d * c
		return d * c
	}
	for i := 1; i < 1000; i++ {
		m := float64(i)
		step(m * (b - m) * x / ((a + 2*m - 1) * (a + 2*m)))
		if last := step(-(a + m) * (a + b + m) * x / ((a + 2*m) * (a + 2*m + 1))); math.Abs(last-1) < 1e-15 {
			break
		}
	}
	return h
}
