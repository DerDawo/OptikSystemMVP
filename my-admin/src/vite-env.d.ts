/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true": Nachrichten über die Edge Functions im Hintergrund senden. */
  readonly VITE_DIRECT_MESSAGING?: string;
  /** "true": WhatsApp über die Geschäftsnummer (Business API) ist eingerichtet. */
  readonly VITE_WHATSAPP_BUSINESS?: string;
  readonly VITE_WHATSAPP_CLOUD_API?: string;
}
