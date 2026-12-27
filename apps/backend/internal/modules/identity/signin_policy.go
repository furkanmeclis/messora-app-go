package identity

import (
	"context"
	"encoding/json"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// SettingSignIn is the platform_settings key of the sign-in switches.
const SettingSignIn = "sign_in"

// signInPolicy are the platform admin's sign-in switches (docs/SIGN_IN.md).
type signInPolicy struct {
	// EmailCode asks for a code by e-mail on a new device.
	EmailCode bool `json:"email_code"`
	// OlderApps lets app versions without that step sign in as before
	// (nil: yes).
	OlderApps *bool `json:"email_code_older_apps,omitempty"`
	// AppPasskeys offers passkeys in the mobile app.
	AppPasskeys bool `json:"app_passkeys"`
}

func (p signInPolicy) olderApps() bool { return p.OlderApps == nil || *p.OlderApps }

// SetOlderAppsOpen installs the version rule of the change-over: whether an
// app version without the e-mail code step is still allowed on platform (its
// minimum version is below EmailCodeAppVersion).
func (s *Service) SetOlderAppsOpen(fn func(ctx context.Context, platform string) (bool, error)) {
	s.olderAppsOpen = fn
}

func readSignInPolicy(ctx context.Context, q *db.Queries) (signInPolicy, error) {
	raw, err := q.GetPlatformSetting(ctx, SettingSignIn)
	if isNoRows(err) {
		return signInPolicy{}, nil
	}
	var p signInPolicy
	if err == nil {
		err = json.Unmarshal(raw, &p)
	}
	return p, err
}

// signInPolicy reads the switches (every call: a change counts at once).
func (s *Service) signInPolicy(ctx context.Context) (signInPolicy, error) {
	return readSignInPolicy(tenant.System(ctx), s.q)
}

// olderAppAllowed reports whether an app version that does not know the code
// step may sign in as before on platform.
func (s *Service) olderAppAllowed(ctx context.Context, p signInPolicy, platform string) (bool, error) {
	if !p.olderApps() {
		return false, nil
	}
	if s.olderAppsOpen == nil {
		return true, nil
	}
	return s.olderAppsOpen(ctx, platform)
}

// policyView adds the switches to the admin panel's settings.
func (s *Service) policyView(ctx context.Context, p signInPolicy, out *api.PlatformSignInSettings) error {
	out.EmailCode.Enabled = p.EmailCode
	out.EmailCode.AllowOlderApps = p.olderApps()
	out.EmailCode.AppVersion = EmailCodeAppVersion
	out.EmailCode.MailReady = s.mail.Enabled(tenant.System(ctx))
	out.EmailCode.OlderAppsOpen = []api.MobilePlatform{}
	for _, platform := range []string{"ios", "android"} {
		open, err := s.olderAppAllowed(ctx, p, platform)
		if err != nil {
			return err
		}
		if open {
			out.EmailCode.OlderAppsOpen = append(out.EmailCode.OlderAppsOpen, api.MobilePlatform(platform))
		}
	}
	out.AppPasskeys.Enabled = p.AppPasskeys
	out.AppPasskeys.IosConfigured = len(s.o.App.AppleIDs) > 0
	out.AppPasskeys.AndroidConfigured = len(s.o.App.AndroidCerts) > 0
	return nil
}

// checkPolicyPatch refuses to turn on what could not work.
func (s *Service) checkPolicyPatch(ctx context.Context, req api.UpdatePlatformSignInSettingsRequest) error {
	if req.EmailCode != nil && *req.EmailCode && !s.mail.Enabled(tenant.System(ctx)) {
		return apperr.Validation("email_code", "Set up the platform's e-mail sender first: without it nobody receives a code.")
	}
	if req.AppPasskeys != nil && *req.AppPasskeys {
		return s.checkAppAssociation(ctx)
	}
	return nil
}

// patchPolicy stores the changed switches and names them.
func patchPolicy(ctx context.Context, q *db.Queries, req api.UpdatePlatformSignInSettingsRequest) (signInPolicy, []string, error) {
	p, err := readSignInPolicy(ctx, q)
	if err != nil {
		return p, nil, err
	}
	var changed []string
	if req.EmailCode != nil {
		p.EmailCode = *req.EmailCode
		changed = append(changed, "email_code")
	}
	if req.EmailCodeOlderApps != nil {
		p.OlderApps = req.EmailCodeOlderApps
		changed = append(changed, "email_code_older_apps")
	}
	if req.AppPasskeys != nil {
		p.AppPasskeys = *req.AppPasskeys
		changed = append(changed, "app_passkeys")
	}
	if len(changed) == 0 {
		return p, nil, nil
	}
	raw, err := json.Marshal(p)
	if err != nil {
		return p, nil, err
	}
	return p, changed, q.UpsertPlatformSetting(ctx, db.UpsertPlatformSettingParams{Key: SettingSignIn, Value: raw})
}
