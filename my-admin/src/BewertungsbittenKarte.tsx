import { useCallback, useEffect, useState } from "react";
import { useDataProvider, useGetOne, useNotify } from "react-admin";
import { useNavigate } from "react-router-dom";
import {
  Box,
  ButtonBase,
  Card,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import SmsOutlinedIcon from "@mui/icons-material/SmsOutlined";
import EmailIcon from "@mui/icons-material/EmailOutlined";
import CloseIcon from "@mui/icons-material/Close";
import dayjs from "dayjs";
import { tokensFor } from "./designTokens";
import { isMobilePhoneNumber, whatsappBusinessAktiv } from "./messaging";
import { SMS_HINWEIS, sendeNachricht } from "./nachrichtSenden";
import { RECHNUNG_ABSENDER } from "./rechnungTemplate";
import {
  BEWERTUNG_BETREFF,
  BewertungAbholung,
  BewertungKunde,
  Bewertungsbitte,
  abholZeitraum,
  bewertungsText,
  bewertungsbitten,
} from "./bewertungsbitten";

/*
 * Karte "Bewertungsbitten" in "Heute zu tun": Kunden, die vor 3 bis 30
 * Tagen eine Brille abgeholt haben und eine Werbeeinwilligung haben.
 * WhatsApp oder E-Mail öffnet die Nachricht mit dem Google-Link; danach
 * (oder mit "Nicht fragen") verschwindet der Kunde für 12 Monate.
 */

const kundeName = (kunde: BewertungKunde) =>
  [kunde.Nachname, kunde.Vorname].filter(Boolean).join(", ") ||
  `Kunde ${kunde.id}`;

export const BewertungsbittenKarte = ({ stand }: { stand?: Date | null }) => {
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const navigate = useNavigate();
  const { data: betrieb } = useGetOne("betrieb", { id: 1 });
  const [liste, setListe] = useState<Bewertungsbitte[] | null>(null);
  const [fehler, setFehler] = useState(false);

  const link = String(betrieb?.GoogleBewertungsLink ?? "").trim();
  const optiker = String(
    betrieb?.Marke || betrieb?.Firmenname || RECHNUNG_ABSENDER.firma,
  );

  const laden = useCallback(async () => {
    const { von, bis } = abholZeitraum();
    const { data } = await dataProvider.getList("brille", {
      pagination: { page: 1, perPage: 500 },
      sort: { field: "Abholung", order: "DESC" },
      filter: { "Abholung@gte": von, "Abholung@lte": bis },
    });
    const abholungen = data as BewertungAbholung[];
    const ids = [
      ...new Set(abholungen.map((a) => a.kunde_id).filter((id) => id != null)),
    ] as (number | string)[];
    const kunden =
      ids.length > 0
        ? ((await dataProvider.getMany("kunde", { ids }))
            .data as BewertungKunde[])
        : [];
    setListe(bewertungsbitten(abholungen, kunden));
    setFehler(false);
  }, [dataProvider]);

  useEffect(() => {
    laden().catch((err) => {
      console.error("Bewertungsbitten konnten nicht geladen werden", err);
      setFehler(true);
    });
  }, [laden, stand]);

  const abhaken = async (kunde: BewertungKunde, meldung: string) => {
    setListe((alt) => alt?.filter((b) => b.kunde.id !== kunde.id) ?? null);
    try {
      await dataProvider.update("kunde", {
        id: kunde.id,
        data: { BewertungAngefragt: dayjs().format("YYYY-MM-DD") },
        previousData: kunde,
      });
      notify(meldung, { type: "success", undoable: false });
    } catch (err) {
      console.error(err);
      notify("Kunde konnte nicht abgehakt werden.", { type: "error" });
      await laden().catch(() => setFehler(true));
    }
  };

  // Handy: WhatsApp nur über die Geschäftsnummer, sonst SMS
  const handyKanal = whatsappBusinessAktiv() ? "whatsapp" : "sms";
  const senden = async (
    kunde: BewertungKunde,
    kanal: "whatsapp" | "sms" | "email",
  ) => {
    const to = kanal === "email" ? (kunde.Email ?? "") : (kunde.Handy ?? "");
    const ergebnis = await sendeNachricht({
      kanal,
      an: to,
      betreff: BEWERTUNG_BETREFF,
      text: bewertungsText(kunde, link, optiker),
      kundeId: kunde.id,
      anlass: "Bewertungsbitte",
    });
    if (!ergebnis.ok) {
      notify(ergebnis.fehler ?? "Nachricht nicht gesendet.", { type: "error" });
      return;
    }
    void abhaken(
      kunde,
      kanal === "whatsapp"
        ? "WhatsApp über die Geschäftsnummer gesendet."
        : kanal === "sms"
          ? "SMS-App geöffnet (über das verbundene iPhone)."
          : "E-Mail geöffnet.",
    );
  };

  return (
    <Card
      component="section"
      sx={{
        p: "16px 18px",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        gap: 0.75,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
        <Typography
          component="h2"
          sx={{ fontSize: 15, fontWeight: 700, flex: 1 }}
        >
          Bewertungsbitten
        </Typography>
        <Typography
          sx={(theme) => ({
            fontSize: 13,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            color: tokensFor(theme).text3,
          })}
        >
          {liste?.length ?? 0}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontSize: 12,
          color: (theme) => tokensFor(theme).text3,
          mt: -0.5,
        }}
      >
        Abholung vor 3–30 Tagen, mit Werbeeinwilligung. Alle fragen, keine
        Gegenleistung.
      </Typography>

      {!link ? (
        <Typography variant="body2" sx={{ px: 1.5, py: 1 }}>
          Bitte zuerst den Google-Bewertungslink in den{" "}
          <ButtonBase
            onClick={() => navigate("/betrieb/1")}
            sx={{
              color: "primary.main",
              textDecoration: "underline",
              verticalAlign: "baseline",
            }}
          >
            Betriebsdaten
          </ButtonBase>{" "}
          eintragen.
        </Typography>
      ) : fehler ? (
        <Typography variant="body2" color="error" sx={{ px: 1.5, py: 1 }}>
          Bewertungsbitten konnten nicht geladen werden.
        </Typography>
      ) : !liste ? null : liste.length === 0 ? (
        <Typography
          sx={{ fontSize: 13.5, color: "text.secondary", px: 1.5, py: 1 }}
        >
          Gerade niemand zu fragen.
        </Typography>
      ) : (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            maxHeight: 10 * 52,
            overflowY: "auto",
            overscrollBehavior: "contain",
          }}
        >
          {liste.map(({ kunde, abholung }) => (
            <Box
              key={kunde.id}
              sx={{ display: "flex", alignItems: "center", gap: 0.25 }}
            >
              <ButtonBase
                onClick={() => navigate(`/kunde/${kunde.id}/show`)}
                sx={(theme) => ({
                  flex: 1,
                  minWidth: 0,
                  display: "block",
                  textAlign: "left",
                  px: 1,
                  py: 0.75,
                  borderRadius: "10px",
                  "&:hover": { backgroundColor: tokensFor(theme).hover },
                })}
              >
                <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>
                  {kundeName(kunde)}
                </Typography>
                <Typography
                  noWrap
                  sx={{
                    fontSize: 12.5,
                    color: (theme) => tokensFor(theme).text3,
                  }}
                >
                  abgeholt am {dayjs(abholung).format("DD.MM.YYYY")}
                </Typography>
              </ButtonBase>
              {kunde.Handy && isMobilePhoneNumber(kunde.Handy) && (
                <Tooltip
                  title={
                    handyKanal === "whatsapp"
                      ? "Per WhatsApp fragen (Geschäftsnummer)"
                      : `Per SMS fragen – ${SMS_HINWEIS}`
                  }
                >
                  <IconButton
                    aria-label={`${kundeName(kunde)} per ${handyKanal === "whatsapp" ? "WhatsApp" : "SMS"} fragen`}
                    onClick={() => void senden(kunde, handyKanal)}
                    color={handyKanal === "whatsapp" ? "success" : "primary"}
                  >
                    {handyKanal === "whatsapp" ? (
                      <WhatsAppIcon fontSize="small" />
                    ) : (
                      <SmsOutlinedIcon fontSize="small" />
                    )}
                  </IconButton>
                </Tooltip>
              )}
              {kunde.Email?.trim() && (
                <Tooltip title="Per E-Mail fragen">
                  <IconButton
                    aria-label={`${kundeName(kunde)} per E-Mail fragen`}
                    onClick={() => void senden(kunde, "email")}
                    color="primary"
                  >
                    <EmailIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title="Nicht fragen (12 Monate ausblenden)">
                <IconButton
                  aria-label={`${kundeName(kunde)} nicht fragen`}
                  onClick={() =>
                    void abhaken(kunde, `${kundeName(kunde)} ausgeblendet.`)
                  }
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
        </Box>
      )}
    </Card>
  );
};
