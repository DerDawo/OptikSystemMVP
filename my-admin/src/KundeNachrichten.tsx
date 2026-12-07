// Bereich "Nachrichten" in der Kundenkarte: alle aus UNICORN an diesen
// Kunden geschickten SMS, E-Mails und (über die Geschäftsnummer)
// WhatsApp-Nachrichten, neueste zuerst. Ein Klick auf eine Nachricht zeigt
// den ganzen Text. Lädt neu, wenn man zum Fenster zurückkehrt (z. B. nach
// dem Senden in der SMS-App).
import { useCallback, useEffect, useState } from "react";
import { useRecordContext } from "react-admin";
import {
  Box,
  ButtonBase,
  Card,
  Chip,
  CircularProgress,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { supabase } from "./utils";
import {
  KANAL_TEXT,
  ProtokollNachricht,
  statusText,
  vonText,
} from "./nachrichtProtokoll";

const MAX = 100;

export const KundeNachrichten = () => {
  const kunde = useRecordContext();
  const kundeId = kunde?.id as number | undefined;
  const [liste, setListe] = useState<ProtokollNachricht[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [offen, setOffen] = useState<number | null>(null);

  const laden = useCallback(() => {
    if (kundeId == null) return;
    void supabase
      .from("kunde_nachricht")
      .select(
        "id, created_at, kanal, an, betreff, text, anlass, status, fehler, gesendet_von",
      )
      .eq("kunde_id", kundeId)
      .order("created_at", { ascending: false })
      .limit(MAX)
      .then(({ data, error }) => {
        if (error) {
          console.error("Nachrichten konnten nicht geladen werden", error);
          setFehler(true);
          setListe([]);
          return;
        }
        setFehler(false);
        setListe((data ?? []) as ProtokollNachricht[]);
      });
  }, [kundeId]);

  useEffect(() => {
    laden();
    window.addEventListener("focus", laden);
    return () => window.removeEventListener("focus", laden);
  }, [laden]);

  if (kundeId == null) return null;

  return (
    <Card variant="outlined" sx={{ p: 1.5, width: "100%" }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
        Nachrichten{liste && liste.length > 0 ? ` (${liste.length})` : ""}
      </Typography>
      {liste === null ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}>
          <CircularProgress size={22} />
        </Box>
      ) : fehler ? (
        <Typography variant="body2" color="error" sx={{ py: 1 }}>
          Die Nachrichten konnten nicht geladen werden.
        </Typography>
      ) : liste.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
          Noch keine Nachricht aus UNICORN an diesen Kunden.
        </Typography>
      ) : (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 0.5,
            maxHeight: 360,
            overflow: "auto",
          }}
        >
          {liste.map((n) => {
            const ganz = offen === n.id;
            return (
              <ButtonBase
                key={n.id}
                onClick={() => setOffen(ganz ? null : n.id)}
                sx={{
                  display: "block",
                  textAlign: "left",
                  borderRadius: 1,
                  px: 1,
                  py: 0.75,
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.75,
                    flexWrap: "wrap",
                  }}
                >
                  <Chip size="small" label={KANAL_TEXT[n.kanal]} />
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {dayjs(n.created_at).format("DD.MM.YYYY HH:mm")}
                  </Typography>
                  {n.anlass && (
                    <Typography variant="body2" color="text.secondary">
                      · {n.anlass}
                    </Typography>
                  )}
                  <Typography
                    variant="caption"
                    color={n.status === "fehler" ? "error" : "text.secondary"}
                    sx={{ ml: "auto" }}
                  >
                    {statusText(n)} · {vonText(n.gesendet_von)}
                  </Typography>
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    mt: 0.25,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    ...(ganz
                      ? {}
                      : {
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }),
                  }}
                >
                  {n.betreff ? `${n.betreff}: ` : ""}
                  {n.text}
                </Typography>
                {ganz && (
                  <Typography variant="caption" color="text.secondary">
                    an {n.an}
                    {n.fehler ? ` · ${n.fehler}` : ""}
                  </Typography>
                )}
              </ButtonBase>
            );
          })}
        </Box>
      )}
    </Card>
  );
};
