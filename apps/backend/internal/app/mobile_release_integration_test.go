//go:build integration

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"
)

// Mobile release 1.0.1 (docs/MOBILE-101.md): the version rules, the app's
// own error reports with source maps, and the widgets' summary.

// sourceMapDoc is a source map whose line 1 column 0 maps to
// src/features/chat/send.tsx line 10 (function onPress).
const sourceMapDoc = `{"version":3,"sources":["/Users/expo/workingdir/build/apps/mobile/src/features/chat/send.tsx"],` +
	`"names":["onPress"],"mappings":"AASIA"}`

func errorReport(version, build, install, message string) map[string]any {
	return map[string]any{"platform": "ios", "app_version": version, "build_number": build, "kind": "js_error",
		"name": "TypeError", "message": message,
		"stack":       "TypeError: " + message + "\n    at onPress (address at main.jsbundle:1:5)\n    at native",
		"screen":      "/conversations/0192f1a2-7b3c-7d4e-8f50-123456789abc",
		"breadcrumbs": []string{"/inbox", "/conversations/0192f1a2-7b3c-7d4e-8f50-123456789abc"},
		"occurred_at": time.Now().UTC().Format(time.RFC3339), "install_id": install, "os_version": "26.1",
		"device_model": "iPhone16,2", "locale": "tr-TR"}
}

func TestMobileRelease101(t *testing.T) {
	h := newHarness(t)
	h.svc.mobile.Synchronous()
	owner, _ := h.setupOwner()
	h.invite(owner, "ali@example.com", "agent")

	t.Run("app config is public and cacheable", func(t *testing.T) {
		r := h.mobile(call{method: "GET", path: "/api/v1/mobile/app-config"})
		h.expect(r, 200, "")
		ios := r.data()["ios"].(map[string]any)
		if ios["store_url"] != "https://apps.apple.com/app/id6842808570" || ios["minimum_version"] != "" ||
			!strings.Contains(r.header.Get("Cache-Control"), "public") {
			t.Fatalf("config %s %v", r.raw, r.header)
		}
	})

	t.Run("versions are edited and audited", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PUT", path: "/mobile-app/versions", body: map[string]any{
			"ios": map[string]any{"latest_version": "1.0.1", "minimum_version": "one"}, "android": map[string]any{"latest_version": "", "minimum_version": ""}}}),
			422, "VALIDATION_ERROR")
		r := h.adminDo(call{method: "PUT", path: "/mobile-app/versions", body: map[string]any{
			"ios":     map[string]any{"latest_version": "1.0.2", "minimum_version": "1.0.1", "message_tr": "Lütfen güncelleyin"},
			"android": map[string]any{"latest_version": "1.0.1", "minimum_version": "1.0.1"}}})
		h.expect(r, 200, "")
		if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.mobile_versions_update'
			AND changes ? 'ios.minimum_version'`); n != 1 {
			t.Fatalf("audit entries %d", n)
		}
		c := h.mobile(call{method: "GET", path: "/api/v1/mobile/app-config"})
		ios := c.data()["ios"].(map[string]any)
		if ios["minimum_version"] != "1.0.1" || ios["latest_version"] != "1.0.2" || ios["message_tr"] != "Lütfen güncelleyin" {
			t.Fatalf("config after the change %s", c.raw)
		}
	})

	t.Run("the impact counts active devices below a minimum", func(t *testing.T) {
		sess := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-101-aaaaaaaaaa", nil)
		access := str(sess, "access_token")
		r := h.adminDo(call{method: "GET", path: "/mobile-app/versions/impact?platform=android&minimum_version=1.0.1"})
		h.expect(r, 200, "")
		if d := r.data(); d["below"] != float64(1) || d["total"] != float64(1) {
			t.Fatalf("impact %s", r.raw)
		}
		// The app's version header updates the device (at the next touch of
		// the session).
		if _, err := h.owner.Exec(context.Background(), `UPDATE user_sessions SET last_seen_at = now() - interval '5 minutes'
			WHERE device_id IS NOT NULL`); err != nil {
			t.Fatal(err)
		}
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: access, headers: map[string]string{"X-App-Version": "1.0.3"}}), 200, "")
		r = h.adminDo(call{method: "GET", path: "/mobile-app/versions/impact?platform=android&minimum_version=1.0.1"})
		if d := r.data(); d["below"] != float64(0) || d["versions"].([]any)[0].(map[string]any)["version"] != "1.0.3" {
			t.Fatalf("impact after the update %s", r.raw)
		}
	})

	var issueID string
	t.Run("reports are scrubbed and grouped into an issue", func(t *testing.T) {
		r := h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{
			errorReport("1.0.1", "45", "install-aaaaaaaaaaaa-1", "cannot send to ayse@example.com"),
			errorReport("1.0.1", "45", "install-aaaaaaaaaaaa-1", "cannot send to +90 532 123 45 67"),
			errorReport("1.0.1", "45", "install-bbbbbbbbbbbb-2", "other value"),
			map[string]any{"platform": "ios", "app_version": "1.0.1", "kind": "js_error", "name": "x",
				"occurred_at": time.Now().UTC().Format(time.RFC3339), "install_id": "too-short"},
		}}})
		h.expect(r, 202, "")
		if r.data()["accepted"] != float64(3) {
			t.Fatalf("receipt %s", r.raw)
		}
		l := h.adminDo(call{method: "GET", path: "/mobile-app/errors?platform=ios&version=1.0.1"})
		h.expect(l, 200, "")
		if len(l.list()) != 1 {
			t.Fatalf("issues %s", l.raw)
		}
		is := l.list()[0].(map[string]any)
		if is["count"] != float64(3) || is["installs"] != float64(2) || is["kind"] != "js_error" {
			t.Fatalf("issue %s", l.raw)
		}
		issueID = is["id"].(string)
		d := h.adminDo(call{method: "GET", path: "/mobile-app/errors/" + issueID})
		h.expect(d, 200, "")
		raw := string(d.raw)
		if strings.Contains(raw, "ayse@") || strings.Contains(raw, "532 123") || strings.Contains(raw, "0192f1a2") ||
			strings.Contains(raw, "install-aaaa") {
			t.Fatalf("personal data or identifiers stored: %s", raw)
		}
		ev := d.data()["events"].([]any)[0].(map[string]any)
		if len(d.data()["events"].([]any)) != 3 || ev["screen"] != "/conversations/:id" || ev["symbolicated"] != false {
			t.Fatalf("events %s", raw)
		}
		if n := h.platformCount(`SELECT count(*) FROM alert_events WHERE kind = 'error_new'`); n < 1 {
			t.Fatalf("no alert for the new issue")
		}
	})

	t.Run("a resolved issue reopens only in a newer version", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/mobile-app/errors/" + issueID, body: map[string]any{"status": "resolved"}}), 200, "")
		send := func(version string) {
			h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{
				errorReport(version, "1", "install-cccccccccccc-3", "again")}}}), 202, "")
		}
		status := func() map[string]any {
			return h.adminDo(call{method: "GET", path: "/mobile-app/errors/" + issueID}).data()
		}
		send("1.0.1")
		if d := status(); d["status"] != "resolved" || d["resolved_in_version"] != "1.0.1" {
			t.Fatalf("the same version reopened it: %v", d)
		}
		send("1.0.2")
		if d := status(); d["status"] != "open" || d["last_version"] != "1.0.2" {
			t.Fatalf("a newer version did not reopen it: %v", d)
		}
	})

	t.Run("source maps symbolicate reports", func(t *testing.T) {
		put := func(token, query string) resp {
			var doc map[string]any
			_ = json.Unmarshal([]byte(sourceMapDoc), &doc)
			return h.mobile(call{method: "PUT", path: "/api/v1/mobile/source-maps?" + query, token: token, body: doc})
		}
		h.expect(put("msm_wrong", "platform=ios&app_version=1.0.4&build_number=50"), 401, "UNAUTHORIZED")
		tok := h.adminDo(call{method: "POST", path: "/mobile-app/source-map-token"})
		h.expect(tok, 200, "")
		token := str(tok.data(), "token")
		h.expect(put(token, "platform=ios&app_version=nope!&build_number=50"), 422, "VALIDATION_ERROR")
		h.expect(put(token, "platform=ios&app_version=1.0.4&build_number=50"), 201, "")
		list := h.adminDo(call{method: "GET", path: "/mobile-app/source-maps"})
		h.expect(list, 200, "")
		if maps := list.data()["maps"].([]any); len(maps) != 1 || list.data()["token"].(map[string]any)["set"] != true {
			t.Fatalf("source maps %s", list.raw)
		}
		h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{
			errorReport("1.0.4", "50", "install-dddddddddddd-4", "mapped")}}}), 202, "")
		l := h.adminDo(call{method: "GET", path: "/mobile-app/errors?version=1.0.4"})
		if len(l.list()) != 1 {
			t.Fatalf("issues %s", l.raw)
		}
		is := l.list()[0].(map[string]any)
		if is["culprit"] != "src/features/chat/send.tsx in onPress" {
			t.Fatalf("culprit %s", l.raw)
		}
		d := h.adminDo(call{method: "GET", path: "/mobile-app/errors/" + is["id"].(string)})
		ev := d.data()["events"].([]any)[0].(map[string]any)
		if ev["symbolicated"] != true || !strings.Contains(ev["stack"].(string), "src/features/chat/send.tsx:10:4") ||
			!strings.Contains(ev["raw_stack"].(string), "main.jsbundle") {
			t.Fatalf("event %s", d.raw)
		}
	})

	t.Run("the widget summary follows permissions", func(t *testing.T) {
		sess := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-101-bbbbbbbbbb", nil)
		r := h.mobile(call{method: "GET", path: "/api/v1/mobile/widget-summary", token: str(sess, "access_token")})
		h.expect(r, 200, "")
		in, _ := r.data()["inbox"].(map[string]any)
		if in == nil || in["unread"] != float64(0) || len(in["conversations"].([]any)) != 0 || r.data()["campaign"] != nil {
			t.Fatalf("summary %s", r.raw)
		}
	})

	t.Run("widget refresh pushes are silent and throttled per device", func(t *testing.T) {
		expo := newFakeExpo(t)
		h.svc.notify.SetExpo(expo.srv.URL, expo.srv.Client())
		h.expect(h.adminDo(call{method: "PUT", path: "/mobile-push", body: map[string]any{"enabled": true,
			"access_token": "expo-access-token-0123456789abcdef"}}), 200, "")
		const withWidgets, without = "ExponentPushToken[widget-widget-widget-01]", "ExponentPushToken[nowidget-nowidget-02]"
		a := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-101-widget-aaaa", nil)
		r := h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: str(a, "access_token"),
			body: map[string]any{"push_token": withWidgets, "widgets_enabled": true}})
		h.expect(r, 200, "")
		if r.data()["widgets_enabled"] != true {
			t.Fatalf("device %s", r.raw)
		}
		b := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-101-widget-bbbb", nil)
		h.expect(h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: str(b, "access_token"),
			body: map[string]any{"push_token": without}}), 200, "")

		n, err := h.svc.notify.HandleWidgetRefresh(h.ctx())
		if err != nil || n != 1 {
			t.Fatalf("first refresh sent %d, %v", n, err)
		}
		msgs := expo.messages()
		if len(msgs) != 1 || msgs[0]["to"] != withWidgets || msgs[0]["_contentAvailable"] != true || msgs[0]["title"] != nil ||
			msgs[0]["data"].(map[string]any)["type"] != "widget_refresh" {
			t.Fatalf("sent %v", msgs)
		}
		// Within five minutes the device gets no second one.
		if n, err := h.svc.notify.HandleWidgetRefresh(h.ctx()); err != nil || n != 0 || len(expo.messages()) != 1 {
			t.Fatalf("throttle: sent %d, %v", n, err)
		}
		// After the interval it does again.
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_devices SET widget_push_at = now() - interval '6 minutes'
			WHERE push_token = $1`, withWidgets); err != nil {
			t.Fatal(err)
		}
		if n, err := h.svc.notify.HandleWidgetRefresh(h.ctx()); err != nil || n != 1 || len(expo.messages()) != 2 {
			t.Fatalf("after the interval: sent %d, %v", n, err)
		}
	})

	t.Run("iOS crashes are read, grouped and named", func(t *testing.T) {
		const id = "11111111-2222-3333-4444-555555555555"
		waiting := `{"threadAttributed":false,"callStackRootFrames":[{"binaryUUID":"` + id +
			`","offsetIntoBinaryTextSegment":3284,"sampleCount":1,"binaryName":"libsystem_kernel.dylib","address":6442450944}]}`
		tree := func(crashed string) string {
			return `{"callStacks":[` + waiting + `,{"threadAttributed":true,"callStackRootFrames":[` + crashed + `]}],"callStackPerThread":true}`
		}
		at := func(offset int) string {
			return fmt.Sprintf(`{"binaryUUID":"%s","offsetIntoBinaryTextSegment":%d,"sampleCount":1,"binaryName":"Messora","address":4378204212}`, id, offset)
		}
		watchdog := func(pid int) string {
			return fmt.Sprintf("domain:10 code:0x8BADF00D explanation:[application<com.example.app>:%d] Failed to terminate gracefully after 5.0s\n"+
				"WatchdogEvent: process-exit\nWatchdogVisibility: Background", pid)
		}
		send := func(name, message, stack string) {
			t.Helper()
			r := errorReport("1.0.5", "2", "install-gggggggggggg-6", message)
			r["kind"], r["name"], r["stack"] = "native_crash", name, stack
			h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{r}}}), 202, "")
		}
		send("EXC 1 (signal 11)", "", tree(at(1234)))
		send("EXC 1 (signal 11)", "", tree(at(1234)))
		send("EXC 1 (signal 11)", "", tree(at(5678)))
		send("EXC 10 (signal 9)", watchdog(412), tree(""))
		send("EXC 10 (signal 9)", watchdog(977), tree(""))
		issues := map[string]map[string]any{}
		for _, x := range h.adminDo(call{method: "GET", path: "/mobile-app/errors?version=1.0.5"}).list() {
			is := x.(map[string]any)
			issues[is["culprit"].(string)] = is
		}
		a, b, w := issues["Messora + 1234"], issues["Messora + 5678"], issues["0x8BADF00D process-exit"]
		if len(issues) != 3 || a["count"] != float64(2) || b["count"] != float64(1) || w["count"] != float64(2) ||
			w["reason"] != "background_exit" || a["reason"] != nil {
			t.Fatalf("issues %v", issues)
		}
		event := func(is map[string]any) map[string]any {
			return h.adminDo(call{method: "GET", path: "/mobile-app/errors/" + is["id"].(string)}).data()["events"].([]any)[0].(map[string]any)
		}
		if e := event(a); !strings.HasPrefix(e["stack"].(string), "Crashed thread:\n  0  Messora + 1234\n") || e["crashed_thread"] != "frames" ||
			!json.Valid([]byte(e["raw_stack"].(string))) || !strings.Contains(e["raw_stack"].(string), id) {
			t.Fatalf("event %v", e)
		}
		// A report stored before trees were read.
		old := strings.NewReplacer(id, "<id>", "6442450944", "<number>").Replace(tree(""))
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_error_events SET stack = $2, raw_stack = '' WHERE issue_id = $1`, w["id"], old); err != nil {
			t.Fatal(err)
		}
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_error_issues SET culprit = '{' WHERE id = $1`, w["id"]); err != nil {
			t.Fatal(err)
		}
		if e := event(w); e["crashed_thread"] != "empty" || !strings.Contains(e["stack"].(string), "libsystem_kernel.dylib + 3284") {
			t.Fatalf("old event %v", e)
		}
		if d := h.adminDo(call{method: "GET", path: "/mobile-app/errors/" + w["id"].(string)}).data(); d["culprit"] != "0x8BADF00D process-exit" {
			t.Fatalf("old issue %v", d)
		}
	})

	t.Run("batches are bounded and addresses limited", func(t *testing.T) {
		many := make([]any, 21)
		for i := range many {
			many[i] = errorReport("1.0.1", "45", "install-eeeeeeeeeeee-5", "x")
		}
		h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": many}}), 422, "")
		big := errorReport("1.0.1", "45", "install-eeeeeeeeeeee-5", strings.Repeat("x", 300<<10))
		h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{big}}}), 413, "")
		limited := false
		for i := range 40 {
			r := h.mobile(call{method: "POST", path: "/api/v1/mobile/error-reports", body: map[string]any{"reports": []any{
				errorReport("1.0.1", "45", fmt.Sprintf("install-ffffffffffff-%02d", i), "x")}}})
			if r.status == 429 {
				limited = true
				break
			}
		}
		if !limited {
			t.Fatal("no per-address limit")
		}
	})
}
