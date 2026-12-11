import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, ButtonBase, Card, Chip, Typography } from "@mui/material";
import { tokensFor } from "./designTokens";
import { supabase } from "./utils";
import {
  empfangenKurz,
  kategorieFarbe,
  MAILS_GEAENDERT,
  vorschau,
  WICHTIGE_KATEGORIEN,
  type MailEingang,
} from "./mailEingang";

/*
 * Startseite: Kachel "Posteingang" (service@ und info@) mit den offenen wichtigen Mails
 * und Website-Anfragen (wie "Wichtig" im Posteingang). Klick auf eine Zeile
 * öffnet die Mail im Posteingang.
 */

const ZEILEN = 5;
const SPALTEN =
  'id, "Empfangen", "Von", "Von_Name", "Betreff", "Text", "Html", "Kategorie", "Quelle", "Gelesen"';

type Zeile = Pick<
  MailEingang,
  | "id"
  | "Empfangen"
  | "Von"
  | "Von_Name"
  | "Betreff"
  | "Text"
  | "Html"
  | "Kategorie"
  | "Quelle"
  | "Gelesen"
>;

export const PosteingangKarte = ({ stand }: { stand: Date | null }) => {
  const navigate = useNavigate();
  const [mails, setMails] = useState<Zeile[] | null>(null);
  const [offen, setOffen] = useState(0);
  const [ungelesen, setUngelesen] = useState(0);
  const [fehler, setFehler] = useState(false);

  const laden = useCallback(async () => {
    const basis = () =>
      supabase
        .from("mail_eingang")
        .select(SPALTEN, { count: "exact" })
        .eq("Erledigt", false)
        .in("Kategorie", WICHTIGE_KATEGORIEN);
    const [liste, neu] = await Promise.all([
      basis().order("Empfangen", { ascending: false }).limit(ZEILEN),
      basis().eq("Gelesen", false).limit(1),
    ]);
    if (liste.error || neu.error) {
      setFehler(true);
      return;
    }
    setFehler(false);
    setMails((liste.data ?? []) as Zeile[]);
    setOffen(liste.count ?? 0);
    setUngelesen(neu.count ?? 0);
  }, []);

  useEffect(() => {
    void laden();
    const timer = window.setInterval(laden, 120_000);
    window.addEventListener(MAILS_GEAENDERT, laden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(MAILS_GEAENDERT, laden);
    };
  }, [laden, stand]);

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
          Posteingang service@
        </Typography>
        <Typography
          title="ungelesen"
          sx={(theme) => ({
            fontSize: 13,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            color: ungelesen > 0 ? "warning.dark" : tokensFor(theme).text3,
          })}
        >
          {ungelesen}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontSize: 12,
          color: (theme) => tokensFor(theme).text3,
          mt: -0.5,
        }}
      >
        {ungelesen > 0
          ? `${ungelesen} neu · ${offen} offene Anfragen per Mail und Website`
          : `${offen} offene Anfragen per Mail und Website`}
      </Typography>

      {fehler ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
          Posteingang konnte nicht geladen werden.
        </Typography>
      ) : mails === null ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
          Lade …
        </Typography>
      ) : mails.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
          Keine offenen Anfragen.
        </Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", mx: -1 }}>
          {mails.map((m) => (
            <ButtonBase
              key={m.id}
              onClick={() => navigate(`/posteingang?mail=${m.id}`)}
              sx={{
                display: "block",
                textAlign: "left",
                px: 1,
                py: 0.75,
                borderRadius: 1.5,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <Box sx={{ display: "flex", gap: 1, alignItems: "baseline" }}>
                <Typography
                  noWrap
                  sx={{
                    flex: 1,
                    fontSize: 15,
                    fontWeight: m.Gelesen ? 500 : 700,
                  }}
                >
                  {m.Von_Name?.trim() || m.Von}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 12,
                    color: (theme) => tokensFor(theme).text3,
                    whiteSpace: "nowrap",
                  }}
                >
                  {empfangenKurz(m.Empfangen)}
                </Typography>
              </Box>
              <Typography
                noWrap
                component="div"
                sx={{ fontSize: 13, fontWeight: m.Gelesen ? 400 : 600 }}
              >
                {m.Quelle === "Website" && (
                  <Chip
                    size="small"
                    label="Website"
                    variant="outlined"
                    sx={{ height: 18, fontSize: 11, mr: 0.75 }}
                  />
                )}
                {m.Kategorie !== "Anfrage" && (
                  <Chip
                    size="small"
                    color={kategorieFarbe(m.Kategorie)}
                    label={m.Kategorie}
                    sx={{ height: 18, fontSize: 11, mr: 0.75 }}
                  />
                )}
                {m.Betreff || "(kein Betreff)"}
              </Typography>
              <Typography
                noWrap
                sx={{ fontSize: 12, color: (theme) => tokensFor(theme).text3 }}
              >
                {vorschau(m, 90)}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      )}
      <Box sx={{ mt: "auto", pt: 0.5 }}>
        <Button size="small" onClick={() => navigate("/posteingang")}>
          Zum Posteingang
        </Button>
      </Box>
    </Card>
  );
};
