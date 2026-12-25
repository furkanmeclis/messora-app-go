package storetest

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

func TestShop(t *testing.T) {
	Run(t, func(*testing.T) Kit {
		s := &Shop{}
		return Kit{Adapter: s, Conn: &sdk.Conn{ExternalURL: "https://shop.example"},
			AddProduct: func(name string, variants int) string {
				return s.AddItem(name, 1999, 3, []string{"S", "M", "L"}[:variants]...)
			},
			AddOrder: func(phone string, placed time.Time) string {
				id, _ := s.Buy(phone, "Mug", 1999, placed)
				return id
			},
			TouchOrder: func(id string) { s.Send(id, "K1") }, Remove: s.Remove, Limit: s.Limit}
	})
}
