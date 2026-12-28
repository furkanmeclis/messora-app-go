package templates

import (
	"slices"
	"time"
)

// Sample returns realistic, deterministic data for kind in locale. It feeds
// the preview gallery (cmd/mailpreview) and the golden tests.
func Sample(kind Kind, locale string) Data {
	locale = Locale(locale)
	// pick takes the words in the order of Locales (English when a language
	// is left out: the mail of the platform's own team).
	pick := func(words ...string) string {
		if i := slices.Index(Locales, locale); i < len(words) {
			return words[i]
		}
		return words[1]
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
			Role: pick("Yönetici", "Admin", "Admin", "Admin", "Admin", "Administrador"), RoleKey: "admin", AcceptURL: app + "/invite/accept?token=c4e2a9", ExpiresIn: 7 * 24 * time.Hour}
	case Welcome:
		return WelcomeData{Common: Common{Name: "Ayşe"}, DashboardURL: app + "/",
			ConnectWhatsAppURL: app + "/settings/whatsapp", ImportContactsURL: app + "/contacts/import",
			NewCampaignURL: app + "/campaigns/new"}
	case LoginAlert:
		return LoginAlertData{Common: Common{Name: "Ayşe"}, At: at, IP: "88.230.14.7",
			Location: pick("İstanbul, Türkiye", "Istanbul, Türkiye",
				"Istanbul, Türkei", "Istanbul, Turquie", "Istanbul, Turchia", "Estambul, Turquía"), Device: "Chrome, Windows",
			SecureURL: app + "/forgot-password"}
	case TwoFactorCode:
		return TwoFactorCodeData{Common: Common{Name: "Ayşe"}, Code: "730154", ExpiresIn: 10 * time.Minute,
			At: at, IP: "88.230.14.7", Device: "Chrome, Windows", SecureURL: app + "/forgot-password"}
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
			Reason: pick("Yetersiz bakiye", "Insufficient funds",
				"Nicht genügend Guthaben", "Provision insuffisante", "Fondi insufficienti", "Fondos insuficientes"), DueDate: at.AddDate(0, 0, 3), NextAttempt: at.AddDate(0, 0, 1), Bank: bank,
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
			Description: pick("CRM senkronizasyonu", "CRM sync",
				"CRM-Abgleich", "Synchronisation CRM", "Sincronizzazione CRM", "Sincronización con el CRM"), Failures: 20, FailingSince: at.Add(-26 * time.Hour),
			DisabledAt: at, LastError: "HTTP 503", ManageURL: app + "/settings/webhooks"}
	case ChannelAttention:
		return ChannelAttentionData{Common: tenant, AccountName: pick("Acme Destek", "Acme Support",
			"Acme Support", "Acme Support", "Acme Supporto", "Acme Soporte"), WabaID: "104857600123456",
			Reason: pick("Erişim anahtarının süresi doldu (Meta hata 190).", "The access token has expired (Meta error 190).",
				"Das Zugriffstoken ist abgelaufen (Meta-Fehler 190).", "Le jeton d’accès a expiré (erreur Meta 190).", "Il token di accesso è scaduto (errore Meta 190).", "El token de acceso ha caducado (error de Meta 190)."),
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
			Subject: pick("Kampanya raporu açılmıyor", "The campaign report does not open",
				"Der Kampagnenbericht öffnet sich nicht", "Le rapport de campagne ne s’ouvre pas", "Il report della campagna non si apre", "El informe de la campaña no se abre"),
			Category: pick("Hata", "Bug",
				"Fehler", "Bug", "Errore", "Error"), Priority: PriorityHigh, ResponseHours: 4,
			TicketURL: app + "/support/0193a1b2-0000-7000-8000-000000000123"}
	case SupportReply:
		return SupportReplyData{Common: tenant, TicketNumber: "MSR-T-000123",
			Subject: pick("Kampanya raporu açılmıyor", "The campaign report does not open",
				"Der Kampagnenbericht öffnet sich nicht", "Le rapport de campagne ne s’ouvre pas", "Il report della campagna non si apre", "El informe de la campaña no se abre"), Agent: "Deniz",
			Excerpt: pick("Merhaba Ayşe, sorunu bulduk: rapor filtresi yeni sürümde sıfırlanmıyordu. Düzeltme yayında, sayfayı yenileyip tekrar dener misiniz?",
				"Hi Ayşe, we found the problem: the report filter was not reset in the new version. The fix is live; could you reload the page and try again?",
				"Guten Tag Ayşe, wir haben das Problem gefunden: Der Berichtsfilter wurde in der neuen Version nicht zurückgesetzt. Die Korrektur ist online; laden Sie die Seite bitte neu und versuchen Sie es noch einmal.", "Bonjour Ayşe, nous avons trouvé le problème : le filtre du rapport n’était pas réinitialisé dans la nouvelle version. La correction est en ligne ; pouvez-vous recharger la page et réessayer ?", "Buongiorno Ayşe, abbiamo trovato il problema: nella nuova versione il filtro del report non veniva azzerato. La correzione è online; può ricaricare la pagina e riprovare?", "Hola, Ayşe: hemos encontrado el problema. El filtro del informe no se restablecía en la nueva versión. La corrección ya está publicada; ¿puede recargar la página e intentarlo de nuevo?"),
			Status: SupportPending, TicketURL: app + "/support/0193a1b2-0000-7000-8000-000000000123",
			Signature: sampleSignature(locale)}
	case SupportEmailReply:
		return SupportEmailReplyData{Common: Common{Name: "Ayşe"}, TicketNumber: "MSR-T-000124",
			Subject: pick("Kişisel verilerim hakkında bilgi talebi", "A request about my personal data",
				"Anfrage zu meinen personenbezogenen Daten", "Demande concernant mes données personnelles", "Richiesta sui miei dati personali", "Solicitud sobre mis datos personales"), Agent: "Deniz",
			Body: pick("Başvurunuz için teşekkür ederiz. KVKK m. 11 kapsamındaki talebiniz için:\n\n- Hesabınıza bağlı **kişisel verilerin dökümü** ektedir.\n- Pazarlama izninizi kaldırdık.\n\nAyrıntı için [aydınlatma metnimize](https://messora.tech/legal/privacy-policy) bakabilirsiniz.",
				"Thank you for your request. About your request under KVKK art. 11:\n\n- The **export of your personal data** is attached.\n- We removed your marketing consent.\n\nSee our [privacy notice](https://messora.tech/legal/privacy-policy) for details.",
				"Vielen Dank für Ihre Anfrage nach Art. 11 KVKK:\n\n- Der **Export Ihrer personenbezogenen Daten** ist angehängt.\n- Ihre Marketing-Einwilligung haben wir entfernt.\n\nEinzelheiten finden Sie in unserer [Datenschutzerklärung](https://messora.tech/de/legal/privacy-policy).", "Merci pour votre demande au titre de l’art. 11 de la KVKK :\n\n- L’**export de vos données personnelles** est en pièce jointe.\n- Nous avons retiré votre consentement marketing.\n\nPour en savoir plus, consultez notre [politique de confidentialité](https://messora.tech/fr/legal/privacy-policy).", "Grazie per la Sua richiesta ai sensi dell’art. 11 KVKK:\n\n- L’**esportazione dei Suoi dati personali** è allegata.\n- Abbiamo rimosso il Suo consenso al marketing.\n\nPer i dettagli consulti la nostra [informativa sulla privacy](https://messora.tech/it/legal/privacy-policy).", "Gracias por su solicitud según el art. 11 de la KVKK:\n\n- La **exportación de sus datos personales** está adjunta.\n- Hemos retirado su consentimiento de marketing.\n\nEncontrará los detalles en nuestra [política de privacidad](https://messora.tech/es/legal/privacy-policy)."),
			Signature: sampleSignature(locale), Address: "kvkk@messora.tech", Attachments: []string{"kisisel-veriler.pdf"}}
	case SupportEmailReceived:
		return SupportEmailReceivedData{Common: Common{Name: "Ayşe"}, TicketNumber: "MSR-T-000124",
			Subject: pick("Kişisel verilerim hakkında bilgi talebi", "A request about my personal data",
				"Anfrage zu meinen personenbezogenen Daten", "Demande concernant mes données personnelles", "Richiesta sui miei dati personali", "Solicitud sobre mis datos personales"),
			Category: pick("KVKK başvurusu", "KVKK request",
				"KVKK-Anfrage", "Demande KVKK", "Richiesta KVKK", "Solicitud KVKK"), ResponseHours: 72, ResolutionDays: 30, Address: "kvkk@messora.tech"}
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
			Title: pick("Deniz Kaya size bir konuşma atadı", "Deniz Kaya assigned you a conversation",
				"Deniz Kaya hat Ihnen eine Unterhaltung zugewiesen", "Deniz Kaya vous a attribué une conversation", "Deniz Kaya Le ha assegnato una conversazione", "Deniz Kaya le ha asignado una conversación"),
			Body: pick("Mehmet Yılmaz: Siparişim ne zaman gelir?", "Mehmet Yılmaz: When will my order arrive?",
				"Mehmet Yılmaz: Wann kommt meine Bestellung?", "Mehmet Yılmaz : Quand ma commande arrivera-t-elle ?", "Mehmet Yılmaz: Quando arriva il mio ordine?", "Mehmet Yılmaz: ¿Cuándo llega mi pedido?"),
			Count: 1, At: at, URL: app + "/inbox?c=0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f"}}
	case AccountSecurity:
		return AccountSecurityData{Common: Common{Name: "Ayşe"}, Event: SecurityRecoveryUsed, At: at, IP: "88.230.14.7",
			Device: "Safari, macOS", CodesLeft: 9, SecureURL: app + "/forgot-password"}
	case ContractAccepted:
		return ContractAcceptedData{Common: tenant, AcceptedAt: at, OrderNo: "PF-2026-000112", Order: "Messora Growth · monthly",
			Amount: Money{Minor: 358800, Currency: "TRY"}, BillingURL: "https://acme.messora.tech/settings/billing"}
	case WorkspaceDeletion:
		return WorkspaceDeletionData{Common: tenant, EndedAt: at.AddDate(0, 0, -16), DeleteAfter: at.AddDate(0, 0, 14), BillingURL: app + "/settings/billing"}
	case SubscriptionCancelled:
		return SubscriptionCancelledData{Common: tenant, Stage: SubscriptionCancelScheduled, At: at, EndsAt: at.AddDate(0, 0, 14),
			ReadOnlyAt: at.AddDate(0, 0, 21), BillingURL: app + "/settings/billing"}
	case NotificationDigest:
		c := tenant
		c.UnsubscribeURL = app + "/account/notifications"
		return NotificationDigestData{Common: c, Daily: true, More: 3, InboxURL: app + "/notifications",
			PreferencesURL: app + "/account/notifications", Items: []NotificationItem{
				{Title: pick("Mehmet Yılmaz'dan yeni mesajlar", "New messages from Mehmet Yılmaz",
					"Neue Nachrichten von Mehmet Yılmaz", "Nouveaux messages de Mehmet Yılmaz", "Nuovi messaggi da Mehmet Yılmaz", "Mensajes nuevos de Mehmet Yılmaz"),
					Body: pick("Siparişim ne zaman gelir?", "When will my order arrive?",
						"Wann kommt meine Bestellung?", "Quand ma commande arrivera-t-elle ?", "Quando arriva il mio ordine?", "¿Cuándo llega mi pedido?"), Count: 4, At: at,
					URL: app + "/inbox?c=0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f"},
				{Title: pick("Kampanya tamamlandı: Kasım indirimi", "Campaign finished: November sale",
					"Kampagne abgeschlossen: Novemberaktion", "Campagne terminée : soldes de novembre", "Campagna completata: sconti di novembre", "Campaña terminada: rebajas de noviembre"),
					Body: pick("12.480 alıcıya gönderildi.", "Sent to 12,480 recipients.",
						"An 12.480 Empfänger gesendet.", "Envoyée à 12\u00a0480 destinataires.", "Inviata a 12.480 destinatari.", "Enviada a 12.480 destinatarios."), Count: 1, At: at.Add(-3 * time.Hour),
					URL: app + "/campaigns/0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e90"},
			}}
	}
	return nil
}
