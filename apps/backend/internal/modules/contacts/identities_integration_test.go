//go:build integration

package contacts_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
	"github.com/furkanmeclis/messora-app-go/migrations"
)

func TestMain(m *testing.M) { testutil.Main(m) }

func sp(s string) *string { return &s }

func checkViolation(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23514"
}

func uniqueViolation(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505"
}

// 00112 on a database with contacts: every contact gets its phone as an
// identity, in its own company; going down gives NOT NULL phones back.
func TestIdentitiesBackfillPhones(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 111); err != nil {
		t.Fatal(err)
	}
	var other uuid.UUID
	if err := owner.QueryRow(ctx, `INSERT INTO tenants (slug, name) VALUES ('second', 'Second') RETURNING id`).Scan(&other); err != nil {
		t.Fatal(err)
	}
	if _, err := owner.Exec(ctx, `INSERT INTO contacts (tenant_id, phone_e164) VALUES ($1, '+905550000001'), ($1, '+905550000002'), ($2, '+905550000001')`,
		tenant.DefaultID, other); err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 112); err != nil {
		t.Fatal(err)
	}
	var missing, total int
	if err := owner.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM contacts c WHERE NOT EXISTS (SELECT 1 FROM contact_identities i
			WHERE i.contact_id = c.id AND i.tenant_id = c.tenant_id AND i.kind = 'phone' AND i.value = c.phone_e164 AND i.business_portfolio_id IS NULL)),
		(SELECT count(*) FROM contact_identities)`).Scan(&missing, &total); err != nil {
		t.Fatal(err)
	}
	if missing != 0 || total != 3 {
		t.Fatalf("backfill: %d contacts without a phone identity, %d identities (want 0, 3)", missing, total)
	}

	// A phone-less contact: the down migration must remove it to restore
	// NOT NULL.
	tx, err := owner.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `SELECT set_config('app.tenant_id', $1, true)`, other.String()); err != nil {
		t.Fatal(err)
	}
	if _, err := db.New(tx).CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: "TR.DOWN1", BusinessPortfolioID: sp("1001")}); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	var phoneless int
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM contacts WHERE phone_e164 IS NULL`).Scan(&phoneless); err != nil || phoneless != 1 {
		t.Fatalf("phone-less contacts before down: %d, %v", phoneless, err)
	}

	if _, err := p.DownTo(ctx, 111); err != nil {
		t.Fatal(err)
	}
	var left int
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM contacts`).Scan(&left); err != nil || left != 3 {
		t.Fatalf("contacts after down: %d, %v (want the 3 with phones)", left, err)
	}
	var nullable string
	if err := owner.QueryRow(ctx, `SELECT is_nullable FROM information_schema.columns WHERE table_name = 'contacts' AND column_name = 'phone_e164'`).Scan(&nullable); err != nil {
		t.Fatal(err)
	}
	if nullable != "NO" {
		t.Fatalf("down: phone_e164 nullable = %s", nullable)
	}
	if _, err := p.UpTo(ctx, 112); err != nil {
		t.Fatalf("up again: %v", err)
	}
}

func TestContactIdentities(t *testing.T) {
	tdb := testutil.TenantDB(t)
	ctx := tenant.WithID(context.Background(), tenant.DefaultID)
	q := db.New(tdb.App)

	find := func(kind, value string, portfolio *string) (uuid.UUID, error) {
		t.Helper()
		return q.FindContactByIdentity(ctx, db.FindContactByIdentityParams{Kind: kind, Value: value, BusinessPortfolioID: portfolio})
	}

	t.Run("new contacts record their phone", func(t *testing.T) {
		c, err := q.UpsertInboundContact(ctx, db.UpsertInboundContactParams{PhoneE164: "+905551110001", ProfileName: "Ayşe"})
		if err != nil {
			t.Fatal(err)
		}
		// The second inbound message takes the ON CONFLICT path.
		again, err := q.UpsertInboundContact(ctx, db.UpsertInboundContactParams{PhoneE164: "+905551110001", ProfileName: "Ayşe Y."})
		if err != nil || again.ID != c.ID {
			t.Fatalf("upsert again: %v, %s vs %s", err, again.ID, c.ID)
		}
		if got, err := find("phone", "+905551110001", nil); err != nil || got != c.ID {
			t.Fatalf("find inbound phone: %s, %v", got, err)
		}
		ins, err := q.InsertContact(ctx, db.InsertContactParams{PhoneE164: "+905551110002", Attributes: []byte(`{}`), Source: "manual"})
		if err != nil {
			t.Fatal(err)
		}
		if got, err := find("phone", "+905551110002", nil); err != nil || got != ins.ID {
			t.Fatalf("find inserted phone: %s, %v", got, err)
		}
		up, err := q.UpsertContactByPhone(ctx, db.UpsertContactByPhoneParams{PhoneE164: "+905551110003"})
		if err != nil {
			t.Fatal(err)
		}
		if got, err := find("phone", "+905551110003", nil); err != nil || got != up.ID {
			t.Fatalf("find upserted phone: %s, %v", got, err)
		}
		if _, err := tdb.App.Exec(ctx, `UPDATE contacts SET phone_e164 = '+905551110009' WHERE id = $1`, ins.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := find("phone", "+905551110002", nil); !errors.Is(err, pgx.ErrNoRows) {
			t.Fatalf("old phone after an edit: %v", err)
		}
		if got, err := find("phone", "+905551110009", nil); err != nil || got != ins.ID {
			t.Fatalf("edited phone: %s, %v", got, err)
		}
	})

	t.Run("a contact with only a BSUID", func(t *testing.T) {
		id, err := q.CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: "TR.1A2B3C", BusinessPortfolioID: sp("1001")})
		if err != nil {
			t.Fatal(err)
		}
		c, err := q.GetContact(ctx, id)
		if err != nil {
			t.Fatal(err)
		}
		if c.PhoneE164 != nil || c.Phone() != "" {
			t.Fatalf("phone of a BSUID-only contact: %v", c.PhoneE164)
		}
		if got, err := find("bsuid", "TR.1A2B3C", sp("1001")); err != nil || got != id {
			t.Fatalf("find bsuid: %s, %v", got, err)
		}
		// Phone-less contacts do not collide on the phone index.
		if _, err := q.CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "username", Value: "ayse.y"}); err != nil {
			t.Fatalf("second phone-less contact: %v", err)
		}
		ids, err := q.ListContactIdentities(ctx, id)
		if err != nil || len(ids) != 1 || ids[0].Kind != "bsuid" {
			t.Fatalf("identities: %+v, %v", ids, err)
		}
	})

	t.Run("a BSUID belongs to one contact per portfolio", func(t *testing.T) {
		first, err := q.CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: "TR.DUP1", BusinessPortfolioID: sp("1001")})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := q.CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: "TR.DUP1", BusinessPortfolioID: sp("1001")}); !uniqueViolation(err) {
			t.Fatalf("duplicate BSUID in the same portfolio: %v", err)
		}
		// Adding it to another contact reports the owner instead.
		other, err := q.InsertContact(ctx, db.InsertContactParams{PhoneE164: "+905551110004", Attributes: []byte(`{}`), Source: "manual"})
		if err != nil {
			t.Fatal(err)
		}
		owner, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: other.ID, Kind: "bsuid", Value: "TR.DUP1", BusinessPortfolioID: sp("1001")})
		if err != nil || owner != first {
			t.Fatalf("add duplicate: owner %s, %v (want %s)", owner, err, first)
		}

		// The same value in another portfolio is another person.
		second, err := q.CreateContactWithIdentity(ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: "TR.DUP1", BusinessPortfolioID: sp("2002")})
		if err != nil {
			t.Fatalf("same BSUID in another portfolio: %v", err)
		}
		if got, err := find("bsuid", "TR.DUP1", sp("2002")); err != nil || got != second {
			t.Fatalf("find in second portfolio: %s, %v", got, err)
		}
		if got, err := find("bsuid", "TR.DUP1", sp("1001")); err != nil || got != first {
			t.Fatalf("find in first portfolio: %s, %v", got, err)
		}
		if got, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: other.ID, Kind: "parent_bsuid", Value: "TR.ENT.P1", BusinessPortfolioID: sp("1001")}); err != nil || got != other.ID {
			t.Fatalf("add parent BSUID: %s, %v", got, err)
		}
		// A BSUID needs its portfolio and Meta's format.
		if _, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: other.ID, Kind: "bsuid", Value: "TR.NOPORT1"}); !checkViolation(err) {
			t.Fatal("BSUID without a portfolio accepted")
		}
		for _, bad := range []string{"tr.abc", "TR-ABC", "TR.", "TR.ENT.", "TUR.ABC", "TR.AB_C", "TR.ENT.X.Y"} {
			if _, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: other.ID, Kind: "bsuid", Value: bad, BusinessPortfolioID: sp("1001")}); !checkViolation(err) {
				t.Fatalf("malformed BSUID %q: %v", bad, err)
			}
		}
		if _, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: other.ID, Kind: "parent_bsuid", Value: "bad", BusinessPortfolioID: sp("1001")}); !checkViolation(err) {
			t.Fatal("malformed parent BSUID accepted")
		}
		// Phones and usernames carry no portfolio.
		if _, err := tdb.App.Exec(ctx, `INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id) VALUES ($1, 'username', 'x', '1001')`, other.ID); err == nil {
			t.Fatal("username with a portfolio accepted")
		}
	})

	t.Run("identities stay in their company", func(t *testing.T) {
		var otherTenant uuid.UUID
		if err := tdb.Owner.QueryRow(context.Background(), `INSERT INTO tenants (slug, name) VALUES ('ident-other', 'Other') RETURNING id`).Scan(&otherTenant); err != nil {
			t.Fatal(err)
		}
		octx := tenant.WithID(context.Background(), otherTenant)
		if _, err := q.FindContactByIdentity(octx, db.FindContactByIdentityParams{Kind: "bsuid", Value: "TR.1A2B3C", BusinessPortfolioID: sp("1001")}); !errors.Is(err, pgx.ErrNoRows) {
			t.Fatalf("other company sees the identity: %v", err)
		}
		// The same phone in another company is its own contact.
		c, err := q.UpsertInboundContact(octx, db.UpsertInboundContactParams{PhoneE164: "+905551110001"})
		if err != nil {
			t.Fatal(err)
		}
		if got, err := q.FindContactByIdentity(octx, db.FindContactByIdentityParams{Kind: "phone", Value: "+905551110001"}); err != nil || got != c.ID {
			t.Fatalf("other company's phone: %s, %v", got, err)
		}
	})
}
