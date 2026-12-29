// Package centrifugo wraps the Centrifugo HTTP API client.
package centrifugo

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/centrifugal/gocent/v4"

	"github.com/furkanmeclis/messora-app-go/internal/config"
)

// Client is the server-side Centrifugo API client.
type Client struct {
	api *gocent.Client
}

// New builds a client for the configured HTTP API.
func New(c config.CentrifugoConfig) (*Client, error) {
	if c.APIURL == "" || !c.APIKey.IsSet() {
		return nil, errors.New("centrifugo: CENTRIFUGO_API_URL and CENTRIFUGO_API_KEY are required")
	}
	api, err := gocent.New(gocent.Config{
		APIEndpoint: c.APIURL,
		APIKey:      c.APIKey.Reveal(),
		HTTPClient:  &http.Client{Timeout: 5 * time.Second},
	})
	if err != nil {
		return nil, err
	}
	return &Client{api: api}, nil
}

// NodeInfo summarizes one Centrifugo node.
type NodeInfo struct {
	Name       string `json:"name"`
	Version    string `json:"version"`
	NumClients uint32 `json:"num_clients"`
}

// Info returns cluster node information; it doubles as a connectivity and
// API-key check.
func (c *Client) Info(ctx context.Context) ([]NodeInfo, error) {
	res, err := c.api.Info(ctx, gocent.InfoRequest{})
	if err != nil {
		return nil, err
	}
	out := make([]NodeInfo, 0, len(res.Nodes))
	for _, n := range res.Nodes {
		out = append(out, NodeInfo{Name: n.Name, Version: n.Version, NumClients: n.NumClients})
	}
	return out, nil
}

// Publish sends data (a JSON document) to channel. A non-empty
// idempotencyKey makes Centrifugo drop a repeated publication with the same
// key, so an at-least-once caller does not deliver duplicates.
func (c *Client) Publish(ctx context.Context, channel string, data []byte, idempotencyKey string) error {
	if channel == "" {
		return errors.New("centrifugo: empty channel")
	}
	_, err := c.api.Publish(ctx, gocent.PublishRequest{Channel: channel, Data: data, IdempotencyKey: idempotencyKey})
	return err
}

// Publication is one message to a channel (see Publish).
type Publication struct {
	Channel        string
	Data           []byte
	IdempotencyKey string
}

// ErrRefused means a batch was not carried out because of something in it:
// sent one by one, the other publications go through.
var ErrRefused = errors.New("centrifugo: batch refused")

// PublishBatch sends ps in one request; Centrifugo publishes them one after
// the other, in order. It returns each one's error, or one error when the
// batch failed as a whole.
func (c *Client) PublishBatch(ctx context.Context, ps []Publication) ([]error, error) {
	b := c.api.NewBatch(gocent.BatchOptions{})
	for _, p := range ps {
		b.Publish(gocent.PublishRequest{Channel: p.Channel, Data: p.Data, IdempotencyKey: p.IdempotencyKey})
	}
	res, err := b.Send(ctx)
	if !res.Replied {
		var status *gocent.HTTPError
		if errors.Is(err, gocent.ErrInvalidRequest) ||
			errors.As(err, &status) && slices.Contains([]int{http.StatusBadRequest, http.StatusRequestEntityTooLarge, http.StatusUnprocessableEntity}, status.StatusCode) {
			err = fmt.Errorf("%w: %w", ErrRefused, err)
		}
		return nil, err
	}
	errs := make([]error, len(ps))
	for _, f := range res.Failed() {
		errs[f.Index] = f.Err
	}
	return errs, nil
}
