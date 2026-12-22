package templates

import "time"

// Sample returns realistic, deterministic data for kind in locale. It feeds
// the preview gallery (cmd/mailpreview) and the golden tests.
func Sample(kind Kind, locale string) Data {
	tr := Locale(locale) == "tr"
	pick := func(t, e string) string {
		if tr {
			return t
		}
		return e
	}
	ist := time.FixedZone("", 3*60*60)
	at := time.Date(2026, 11, 27, 14, 5, 0, 0, ist)
	app := "https://acme.messora.tech"
	tenant := Common{Name: "Ayşe", TenantName: "Acme Gıda"}
	bank := &BankTransfer{
		BankName:      "Örnek Bankası",
		AccountHolder: "Messora Yazılım A.Ş.",
		IBAN:          "TR330006100519786457841326",
		Reference:     "MSR-2026-0142",
	}
	amount := Money{Minor: 6900, Currency: "USD"}
	switch kind {
	case VerifyEmail:
		return VerifyEmailData{Common: Common{Name: "Ayşe"}, Code: "482913",
			VerifyURL: "https://app.messora.tech/verify?token=7f3c9a1e", ExpiresIn: 30 * time.Minute}
	case PasswordReset:
		return PasswordResetData{Common: Common{Name: "Ayşe"},
			ResetURL: app + "/reset-password?token=b81d0c55", ExpiresIn: time.Hour, IP: "88.230.14.7"}
	case PasswordChanged:
		return PasswordChangedData{Common: Common{Name: "Ayşe"}, ChangedAt: at, IP: "88.230.14.7",
			Device: "Safari, macOS", SecureURL: app + "/forgot-password"}
	case Invitation:
		return InvitationData{Common: tenant, InviterName: "Mehmet Demir", WorkspaceName: "Acme Gıda",
			Role: pick("Yönetici", "Admin"), AcceptURL: app + "/invite/accept?token=c4e2a9", ExpiresIn: 7 * 24 * time.Hour}
	case Welcome:
		return WelcomeData{Common: Common{Name: "Ayşe"}, DashboardURL: app + "/",
			ConnectWhatsAppURL: app + "/settings/whatsapp", ImportContactsURL: app + "/contacts/import",
			NewCampaignURL: app + "/campaigns/new"}
	case LoginAlert:
		return LoginAlertData{Common: Common{Name: "Ayşe"}, At: at, IP: "88.230.14.7",
			Location: pick("İstanbul, Türkiye", "Istanbul, Türkiye"), Device: "Chrome, Windows",
			SecureURL: app + "/forgot-password"}
	case TwoFactorCode:
		return TwoFactorCodeData{Common: Common{Name: "Ayşe"}, Code: "730154", ExpiresIn: 10 * time.Minute}
	case EmailChangeConfirm:
		return EmailChangeConfirmData{Common: Common{Name: "Ayşe"}, NewEmail: "ayse.yilmaz@acmegida.com.tr",
			ConfirmURL: app + "/account/email/confirm?token=5d1f0e", ExpiresIn: 24 * time.Hour}
	case InvoiceIssued:
		return InvoiceIssuedData{Common: tenant, InvoiceNo: "MSR-2026-0142", PeriodStart: time.Date(2026, 12, 1, 0, 0, 0, 0, ist), PeriodEnd: time.Date(2026, 12, 31, 0, 0, 0, 0, ist),
			Amount: amount, DueDate: at.AddDate(0, 0, 10), Bank: bank, InvoiceURL: app + "/billing/invoices/MSR-2026-0142"}
	case PaymentReminder:
		return PaymentReminderData{Common: tenant, InvoiceNo: "MSR-2026-0142", Amount: amount,
			DueDate: at.AddDate(0, 0, -3), Overdue: true, GraceEndsAt: at.AddDate(0, 0, 4), Bank: bank,
			PayURL: app + "/billing/invoices/MSR-2026-0142"}
	case PaymentReceived:
		return PaymentReceivedData{Common: tenant, InvoiceNo: "MSR-2026-0142", Amount: amount, PaidAt: at,
			Method: MethodBankTransfer, InvoiceURL: app + "/billing/invoices/MSR-2026-0142"}
	case CardPaymentFailed:
		return CardPaymentFailedData{Common: tenant, InvoiceNo: "MSR-2026-0142", Amount: amount, Card: "Visa •••• 4358",
			Reason: pick("Yetersiz bakiye", "Insufficient funds"), DueDate: at.AddDate(0, 0, 3), NextAttempt: at.AddDate(0, 0, 1), Bank: bank,
			PayURL: app + "/settings/billing"}
	case SubscriptionSuspended:
		return SubscriptionSuspendedData{Common: tenant, SuspendedAt: at, InvoiceNo: "MSR-2026-0142",
			Amount: amount, BillingURL: app + "/billing"}
	case PlanChangeRequest:
		return PlanChangeRequestData{Common: Common{Name: "Deniz"}, Workspace: "Acme Gıda", WorkspaceURL: app,
			CurrentPlan: pick("Başlangıç", "Starter"), RequestedPlan: pick("Büyüme", "Growth"), BillingCycle: "yearly",
			RequestedBy: "Ayşe Yılmaz <ayse@acmegida.com.tr>",
			Message:     pick("Ekibimiz büyüyor; iki kullanıcı daha ve API erişimi istiyoruz.", "Our team is growing; we need two more users and API access."),
			RequestedAt: at, InboxURL: "https://admin.messora.tech/plan-requests"}
	case WebhookDisabled:
		return WebhookDisabledData{Common: tenant, EndpointURL: "https://crm.acmegida.com.tr/hooks/messora",
			Description: pick("CRM senkronizasyonu", "CRM sync"), Failures: 20, FailingSince: at.Add(-26 * time.Hour),
			DisabledAt: at, LastError: "HTTP 503", ManageURL: app + "/settings/webhooks"}
	case ChannelAttention:
		return ChannelAttentionData{Common: tenant, AccountName: pick("Acme Destek", "Acme Support"), WabaID: "104857600123456",
			Reason:    pick("Erişim anahtarının süresi doldu (Meta hata 190).", "The access token has expired (Meta error 190)."),
			ManageURL: app + "/settings/meta"}
	case SMTPTest:
		return SMTPTestData{Common: tenant, Server: "smtp.acmegida.com.tr:465", SentAt: at, SettingsURL: app + "/settings/email"}
	case DataRequestUpdate:
		return DataRequestUpdateData{Common: tenant, Stage: DataRequestCoolingOff, Kind: DataDelete, RequestedAt: at.AddDate(0, 0, -2),
			RunAfter: at.AddDate(0, 0, 30), PanelURL: app + "/settings/privacy"}
	case AccountDeletionUpdate:
		return AccountDeletionUpdateData{Common: Common{Name: "Ayşe"}, Stage: AccountDeletionScheduled, RequestedAt: at,
			ScheduledFor: at.AddDate(0, 0, 30), DeletedWorkspaces: "Acme Gıda", SignInURL: app + "/login"}
	case ReferralUpdate:
		return ReferralUpdateData{Common: tenant, Stage: ReferralRewarded, Referrals: 10, RewardKind: RewardPeriodExtension, Months: 1,
			Until: at.AddDate(0, 2, 0), PanelURL: app + "/settings/referrals"}
	case ExtensionPauseNotice:
		return ExtensionPauseNoticeData{Common: tenant, Extensions: []string{"Public API", "Webhooks"}, PauseAt: at.AddDate(0, 0, 10),
			Plan: "Starter", ExtensionsURL: app + "/extensions"}
	case PartnerApplicationUpdate:
		return PartnerApplicationUpdateData{Common: Common{Name: "Ayşe"}, Stage: PartnerApplicationApproved, Reference: "PA-7K2M9QXD",
			Company: "EasyTrade Yazılım A.Ş.", Invited: true, DocsURL: "https://docs.messora.tech"}
	case DataRequestReview:
		return DataRequestReviewData{Common: Common{Name: "Deniz"}, Workspace: "Acme Gıda", Kind: DataExport,
			RequestedBy: "Ayşe Yılmaz <ayse@acmegida.com.tr>", RequestedAt: at, DueAt: at.AddDate(0, 0, 30),
			Note:      pick("Muhasebe arşivimiz için tüm verilerin bir kopyası.", "A copy of all data for our accounting archive."),
			ReviewURL: "https://admin.messora.tech/data-requests"}
	case SupportTicketReceived:
		return SupportTicketReceivedData{Common: tenant, TicketNumber: "MSR-T-000123",
			Subject:  pick("Kampanya raporu açılmıyor", "The campaign report does not open"),
			Category: pick("Hata", "Bug"), Priority: PriorityHigh, ResponseHours: 4,
			TicketURL: app + "/support/0193a1b2-0000-7000-8000-000000000123"}
	case SupportReply:
		return SupportReplyData{Common: tenant, TicketNumber: "MSR-T-000123",
			Subject: pick("Kampanya raporu açılmıyor", "The campaign report does not open"), Agent: "Deniz",
			Excerpt: pick("Merhaba Ayşe, sorunu bulduk: rapor filtresi yeni sürümde sıfırlanmıyordu. Düzeltme yayında, sayfayı yenileyip tekrar dener misiniz?",
				"Hi Ayşe, we found the problem: the report filter was not reset in the new version. The fix is live; could you reload the page and try again?"),
			Status: SupportPending, TicketURL: app + "/support/0193a1b2-0000-7000-8000-000000000123",
			Signature: sampleSignature(tr)}
	case SupportEmailReply:
		return SupportEmailReplyData{Common: Common{Name: "Ayşe"}, TicketNumber: "MSR-T-000124",
			Subject: pick("Kişisel verilerim hakkında bilgi talebi", "A request about my personal data"), Agent: "Deniz",
			Body: pick("Başvurunuz için teşekkür ederiz. KVKK m. 11 kapsamındaki talebiniz için:\n\n- Hesabınıza bağlı **kişisel verilerin dökümü** ektedir.\n- Pazarlama izninizi kaldırdık.\n\nAyrıntı için [aydınlatma metnimize](https://messora.tech/legal/privacy-policy) bakabilirsiniz.",
				"Thank you for your request. About your request under KVKK art. 11:\n\n- The **export of your personal data** is attached.\n- We removed your marketing consent.\n\nSee our [privacy notice](https://messora.tech/legal/privacy-policy) for details."),
			Signature: sampleSignature(tr), Address: "kvkk@messora.tech", Attachments: []string{"kisisel-veriler.pdf"}}
	case SupportEmailReceived:
		return SupportEmailReceivedData{Common: Common{Name: "Ayşe"}, TicketNumber: "MSR-T-000124",
			Subject:  pick("Kişisel verilerim hakkında bilgi talebi", "A request about my personal data"),
			Category: pick("KVKK başvurusu", "KVKK request"), ResponseHours: 72, ResolutionDays: 30, Address: "kvkk@messora.tech"}
	case SupportNewTicket:
		return SupportNewTicketData{Common: Common{Name: "Deniz"}, Workspace: "Acme Gıda", TicketNumber: "MSR-T-000123",
			Subject:  pick("Kampanya raporu açılmıyor", "The campaign report does not open"),
			Category: pick("Hata", "Bug"), Priority: PriorityHigh, RequestedBy: "Ayşe Yılmaz <ayse@acmegida.com.tr>",
			Excerpt:   pick("Kasım kampanyasının raporunu açınca sayfa boş kalıyor.", "The page stays empty when I open the November campaign's report."),
			CreatedAt: at, TicketURL: "https://admin.messora.tech/tickets/0193a1b2-0000-7000-8000-000000000123"}
	case OpsAlert:
		return OpsAlertData{Title: pick("Redis yanıt vermiyor", "Redis is not responding"), Severity: SeverityCritical,
			Event: pick("Bileşen çalışmıyor", "Component down"),
			Fields: []Field{{K: pick("Kontrol", "Check"), V: "redis", Mono: true},
				{K: pick("Ayrıntı", "Detail"), V: "dial tcp 10.0.3.7:6379: connect: connection refused", Mono: true},
				{K: pick("Etkilenen", "Affected"), V: pick("Panel, API, Webhook'lar (Meta)", "Panel, API, Webhooks (Meta)")}},
			OccurredAt: at, PanelURL: "https://admin.messora.tech/system"}
	case OpsRecovered:
		return OpsRecoveredData{Title: pick("Redis yeniden çalışıyor", "Redis is working again"), Since: at.Add(-17 * time.Minute),
			RecoveredAt: at, Fields: []Field{{K: pick("Kontrol", "Check"), V: "redis", Mono: true}},
			PanelURL: "https://admin.messora.tech/system"}
	case CreditLow:
		c := tenant
		c.UnsubscribeURL = app + "/settings/notifications/unsubscribe?k=credit_low&t=9a7e"
		return CreditLowData{Common: c, CreditType: CreditMessage, BalanceMoney: Money{Minor: 412, Currency: "USD"}, ThresholdMoney: Money{Minor: 500, Currency: "USD"},
			TopUpURL: app + "/billing/credits"}
	case Notification:
		c := tenant
		c.UnsubscribeURL = app + "/account/notifications"
		return NotificationData{Common: c, PreferencesURL: app + "/account/notifications", Item: NotificationItem{
			Title: pick("Deniz Kaya size bir konuşma atadı", "Deniz Kaya assigned you a conversation"),
			Body:  pick("Mehmet Yılmaz: Siparişim ne zaman gelir?", "Mehmet Yılmaz: When will my order arrive?"),
			Count: 1, At: at, URL: app + "/inbox?c=0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f"}}
	case NotificationDigest:
		c := tenant
		c.UnsubscribeURL = app + "/account/notifications"
		return NotificationDigestData{Common: c, Daily: true, More: 3, InboxURL: app + "/notifications",
			PreferencesURL: app + "/account/notifications", Items: []NotificationItem{
				{Title: pick("Mehmet Yılmaz'dan yeni mesajlar", "New messages from Mehmet Yılmaz"),
					Body: pick("Siparişim ne zaman gelir?", "When will my order arrive?"), Count: 4, At: at,
					URL: app + "/inbox?c=0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f"},
				{Title: pick("Kampanya tamamlandı: Kasım indirimi", "Campaign finished: November sale"),
					Body: pick("12.480 alıcıya gönderildi.", "Sent to 12,480 recipients."), Count: 1, At: at.Add(-3 * time.Hour),
					URL: app + "/campaigns/0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e90"},
			}}
	}
	return nil
}
