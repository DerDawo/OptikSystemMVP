import { useCallback, useEffect, useState } from "react";
import { Title, useNotify } from "react-admin";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  List,
  ListItemButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import ReplyIcon from "@mui/icons-material/Reply";
import PersonIcon from "@mui/icons-material/Person";
import PhoneIcon from "@mui/icons-material/Phone";
import { supabase } from "./utils";
import {
  absenderAnzeige,
  groesseText,
  istWichtig,
  kategorieFarbe,
  MAIL_BUCKET,
  MAILS_GEAENDERT,
  WICHTIGE_KATEGORIEN,
  sicheresMailHtml,
  vorschau,
  type MailAnhang,
  type MailEingang,
} from "./mailEingang";

/*
 * Menü "Posteingang": Mails an service@ und info@augenoptik-ulm.de und die
 * Formulare der Website, die Keymachine über Postmark an die Edge Function
 * mail-eingang weiterleitet. Zuerst nur die wichtigen (Terminanfragen,
 * Kontaktanfragen, Anamnesebögen, persönliche Mails), Newsletter und
 * automatische Mails unter "Alle". Links die Liste, rechts die geöffnete Mail.
 * Öffnen markiert als gelesen; "Erledigt" blendet die Mail aus. Antworten
 * öffnet das Mailprogramm des Rechners (UNICORN verschickt selbst nichts).
 */

const SPALTEN =
  'id, "Empfangen", "Von", "Von_Name", "An", "Cc", "Antwort_An", "Betreff", "Text", "Html", "Anhaenge", "Kategorie", "Quelle", "Telefon", "Gelesen", "Erledigt", kunde_id';
const SEITE = 100;
const LINK_GUELTIG_SEKUNDEN = 120;

type Ansicht = "wichtig" | "alle" | "erledigt" | "spam";

const datumZeit = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "short",
    timeStyle: "short",
  });

/** Anzahl ungelesener wichtiger Mails für das Menü. */
export const useUngeleseneMails = () => {
  const [anzahl, setAnzahl] = useState(0);
  useEffect(() => {
    const laden = () =>
      supabase
        .from("mail_eingang")
        .select("id", { count: "exact", head: true })
        .eq("Gelesen", false)
        .in("Kategorie", WICHTIGE_KATEGORIEN)
        .then(({ count }) => setAnzahl(count ?? 0));
    laden();
    const timer = window.setInterval(laden, 120_000);
    window.addEventListener(MAILS_GEAENDERT, laden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(MAILS_GEAENDERT, laden);
    };
  }, []);
  return anzahl;
};

const MailAnsicht = ({
  mail,
  aendern,
}: {
  mail: MailEingang;
  aendern: (felder: Partial<MailEingang>) => Promise<void>;
}) => {
  const notify = useNotify();
  const navigate = useNavigate();
  const [formatiert, setFormatiert] = useState(!mail.Text?.trim());

  useEffect(() => setFormatiert(!mail.Text?.trim()), [mail.id, mail.Text]);

  const anhangOeffnen = async (a: MailAnhang) => {
    const fenster = window.open("about:blank", "_blank");
    const { data, error } = await supabase.storage
      .from(MAIL_BUCKET)
      .createSignedUrl(a.pfad, LINK_GUELTIG_SEKUNDEN);
    if (error || !data?.signedUrl) {
      fenster?.close();
      notify("Anhang konnte nicht geöffnet werden.", { type: "error" });
      return;
    }
    if (fenster) fenster.location.href = data.signedUrl;
  };

  const antwortAdresse = mail.Antwort_An || mail.Von;
  const antworten = `mailto:${encodeURIComponent(antwortAdresse)}?subject=${encodeURIComponent(
    mail.Betreff?.toLowerCase().startsWith("re:")
      ? mail.Betreff
      : `Re: ${mail.Betreff ?? ""}`,
  )}`;

  return (
    <Stack spacing={1.5} sx={{ p: 2, minWidth: 0 }}>
      <Stack
        direction="row"
        sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}
      >
        <Chip
          size="small"
          color={kategorieFarbe(mail.Kategorie)}
          label={
            mail.Quelle === "Website"
              ? `${mail.Kategorie} (Website)`
              : mail.Kategorie
          }
        />
        <Typography variant="h6" sx={{ wordBreak: "break-word" }}>
          {mail.Betreff || "(kein Betreff)"}
        </Typography>
      </Stack>
      <Box sx={{ color: "text.secondary", fontSize: 14 }}>
        <div>
          <b>Von:</b> {absenderAnzeige(mail)}
        </div>
        {mail.An && (
          <div>
            <b>An:</b> {mail.An}
          </div>
        )}
        {mail.Cc && (
          <div>
            <b>Cc:</b> {mail.Cc}
          </div>
        )}
        {mail.Telefon && (
          <div>
            <b>Telefon:</b>{" "}
            <a href={`tel:${mail.Telefon.replace(/[^\d+]/g, "")}`}>
              {mail.Telefon}
            </a>
          </div>
        )}
        <div>
          <b>Empfangen:</b> {datumZeit(mail.Empfangen)}
        </div>
      </Box>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button
          size="small"
          variant="contained"
          startIcon={<ReplyIcon />}
          href={antworten}
        >
          Antworten
        </Button>
        <Button
          size="small"
          variant="outlined"
          onClick={() => aendern({ Erledigt: !mail.Erledigt })}
        >
          {mail.Erledigt ? "Wieder offen" : "Erledigt"}
        </Button>
        {mail.Telefon && (
          <Button
            size="small"
            startIcon={<PhoneIcon />}
            href={`tel:${mail.Telefon.replace(/[^\d+]/g, "")}`}
          >
            Anrufen
          </Button>
        )}
        {mail.Kategorie !== "Spam" && (
          <Button
            size="small"
            onClick={() =>
              aendern({
                Kategorie: istWichtig(mail.Kategorie) ? "Sonstiges" : "Anfrage",
              })
            }
          >
            {istWichtig(mail.Kategorie) ? "Nicht wichtig" : "Wichtig"}
          </Button>
        )}
        {/* Spam von Hand einordnen oder zurückholen */}
        <Button
          size="small"
          color={mail.Kategorie === "Spam" ? "primary" : "warning"}
          onClick={() =>
            aendern({
              Kategorie: mail.Kategorie === "Spam" ? "Anfrage" : "Spam",
            })
          }
        >
          {mail.Kategorie === "Spam" ? "Kein Spam" : "Spam"}
        </Button>
        {mail.Gelesen && (
          <Button size="small" onClick={() => aendern({ Gelesen: false })}>
            Als ungelesen markieren
          </Button>
        )}
        {mail.kunde_id && (
          <Button
            size="small"
            startIcon={<PersonIcon />}
            onClick={() => navigate(`/kunde/${mail.kunde_id}/show`)}
          >
            Zum Kunden
          </Button>
        )}
      </Stack>
      {(mail.Anhaenge ?? []).length > 0 && (
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
          {(mail.Anhaenge ?? []).map((a) => (
            <Chip
              key={a.pfad}
              icon={<AttachFileIcon />}
              label={`${a.name} (${groesseText(a.groesse)})`}
              onClick={() => anhangOeffnen(a)}
              variant="outlined"
            />
          ))}
        </Stack>
      )}
      <Divider />
      {mail.Html && mail.Text?.trim() && (
        <ToggleButtonGroup
          size="small"
          exclusive
          value={formatiert ? "html" : "text"}
          onChange={(_, w) => w && setFormatiert(w === "html")}
        >
          <ToggleButton value="text">Text</ToggleButton>
          <ToggleButton value="html">Formatiert</ToggleButton>
        </ToggleButtonGroup>
      )}
      {formatiert && mail.Html ? (
        <Box
          component="iframe"
          title="Mail"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={sicheresMailHtml(mail.Html)}
          sx={{
            width: "100%",
            minHeight: 480,
            border: 0,
            borderRadius: 1,
            bgcolor: "#fff",
          }}
        />
      ) : (
        <Typography
          component="pre"
          sx={{
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontFamily: "inherit",
            fontSize: 14,
            m: 0,
          }}
        >
          {mail.Text || "(kein Text)"}
        </Typography>
      )}
    </Stack>
  );
};

export const MailEingangSeite = () => {
  const notify = useNotify();
  const [ansicht, setAnsicht] = useState<Ansicht>("wichtig");
  const [mails, setMails] = useState<MailEingang[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [offenId, setOffenId] = useState<number | null>(null);

  const laden = useCallback(async () => {
    let abfrage = supabase
      .from("mail_eingang")
      .select(SPALTEN)
      .order("Empfangen", { ascending: false })
      .limit(SEITE);
    if (ansicht === "wichtig")
      abfrage = abfrage
        .eq("Erledigt", false)
        .in("Kategorie", WICHTIGE_KATEGORIEN);
    // Spam nur in der eigenen Ansicht
    if (ansicht === "alle")
      abfrage = abfrage.eq("Erledigt", false).neq("Kategorie", "Spam");
    if (ansicht === "erledigt")
      abfrage = abfrage.eq("Erledigt", true).neq("Kategorie", "Spam");
    if (ansicht === "spam") abfrage = abfrage.eq("Kategorie", "Spam");
    const { data, error } = await abfrage;
    if (error) {
      setFehler(error.message);
      return;
    }
    setFehler(null);
    setMails((data ?? []) as MailEingang[]);
  }, [ansicht]);

  useEffect(() => {
    laden();
    const timer = window.setInterval(laden, 60_000);
    return () => window.clearInterval(timer);
  }, [laden]);

  const aendern = async (id: number, felder: Partial<MailEingang>) => {
    const { error } = await supabase
      .from("mail_eingang")
      .update(felder)
      .eq("id", id);
    if (error) {
      notify("Änderung nicht gespeichert (fehlt die Berechtigung?).", {
        type: "error",
      });
      return;
    }
    setMails((alt) =>
      (alt ?? []).map((m) => (m.id === id ? { ...m, ...felder } : m)),
    );
    window.dispatchEvent(new Event(MAILS_GEAENDERT));
    if ("Kategorie" in felder || "Erledigt" in felder) void laden();
  };

  const oeffnen = (m: MailEingang) => {
    setOffenId(m.id);
    if (!m.Gelesen) void aendern(m.id, { Gelesen: true });
  };

  // Von der Startseite: /posteingang?mail=<id> öffnet diese Mail direkt
  const [suchParameter, setSuchParameter] = useSearchParams();
  const mailAusLink = Number(suchParameter.get("mail")) || null;
  useEffect(() => {
    if (!mailAusLink || !mails) return;
    const m = mails.find((x) => x.id === mailAusLink);
    if (m) oeffnen(m);
    setSuchParameter({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mailAusLink, mails]);

  const offen = mails?.find((m) => m.id === offenId) ?? null;

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      <Title title="Posteingang" />
      <Stack
        direction="row"
        sx={{ mb: 2, alignItems: "center", flexWrap: "wrap", gap: 1 }}
      >
        <Typography variant="h5" sx={{ flex: 1 }}>
          Posteingang service@ und info@augenoptik-ulm.de
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={ansicht}
          onChange={(_, w) => w && setAnsicht(w)}
        >
          <ToggleButton value="wichtig">Wichtig</ToggleButton>
          <ToggleButton value="alle">Alle offenen</ToggleButton>
          <ToggleButton value="erledigt">Erledigt</ToggleButton>
          <ToggleButton value="spam">Spam</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {fehler && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Posteingang konnte nicht geladen werden: {fehler}
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "minmax(280px, 380px) 1fr" },
          gap: 2,
          alignItems: "start",
        }}
      >
        <Card sx={{ maxHeight: { md: "75vh" }, overflow: "auto" }}>
          {mails === null ? (
            <Typography sx={{ p: 2 }}>Lade …</Typography>
          ) : mails.length === 0 ? (
            <Typography sx={{ p: 2 }} color="text.secondary">
              {ansicht === "wichtig"
                ? "Keine offenen Anfragen."
                : ansicht === "spam"
                  ? "Kein Spam erkannt."
                  : "Keine Mails gefunden."}
            </Typography>
          ) : (
            <List disablePadding>
              {mails.map((m) => (
                <ListItemButton
                  key={m.id}
                  selected={m.id === offenId}
                  onClick={() => oeffnen(m)}
                  divider
                  sx={{ display: "block", py: 1 }}
                >
                  <Stack
                    direction="row"
                    sx={{ gap: 1, alignItems: "baseline" }}
                  >
                    <Typography
                      noWrap
                      sx={{ flex: 1, fontWeight: m.Gelesen ? 400 : 700 }}
                    >
                      {m.Von_Name || m.Von}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {datumZeit(m.Empfangen)}
                    </Typography>
                  </Stack>
                  <Typography
                    noWrap
                    component="div"
                    variant="body2"
                    sx={{ fontWeight: m.Gelesen ? 400 : 600 }}
                  >
                    {m.Kategorie !== "Anfrage" && (
                      <Chip
                        size="small"
                        color={kategorieFarbe(m.Kategorie)}
                        label={m.Kategorie}
                        sx={{ height: 18, fontSize: 11, mr: 0.75 }}
                      />
                    )}
                    {(m.Anhaenge ?? []).length > 0 && (
                      <AttachFileIcon
                        sx={{ fontSize: 14, verticalAlign: "middle", mr: 0.5 }}
                      />
                    )}
                    {m.Betreff || "(kein Betreff)"}
                  </Typography>
                  <Typography noWrap variant="caption" color="text.secondary">
                    {vorschau(m)}
                  </Typography>
                </ListItemButton>
              ))}
            </List>
          )}
        </Card>
        <Card sx={{ minHeight: 200 }}>
          {offen ? (
            <MailAnsicht
              mail={offen}
              aendern={(felder) => aendern(offen.id, felder)}
            />
          ) : (
            <Typography sx={{ p: 2 }} color="text.secondary">
              Links eine Mail auswählen.
            </Typography>
          )}
        </Card>
      </Box>
    </Box>
  );
};
