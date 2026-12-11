import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Title, useNotify } from "react-admin";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { supabase } from "./utils";
import {
  buildExternalMessageUrl,
  openExternalMessage,
  readFunctionError,
  whatsappCloudAktiv,
  whatsappLinkAktiv,
} from "./messaging";

/*
 * Menü „WhatsApp“: Nachrichten an den WhatsApp-Firmen-Account. Zu jeder
 * Kundennachricht schreibt die KI einen Antwortvorschlag. Einfache Fragen
 * (Öffnungszeiten, Auftragsstatus bei bekannter Nummer) beantwortet sie auf
 * Wunsch selbst, alles andere wird hier geprüft und mit einem Klick gesendet.
 * Antworten aus der WhatsApp-Business-App auf dem Handy erscheinen ebenfalls.
 */

export const WHATSAPP_GEAENDERT = "whatsapp-geaendert";
const OFFEN = ["neu", "vorschlag", "fehler"];

type Nachricht = {
  id: number;
  created_at: string;
  richtung: "ein" | "aus";
  nummer: string;
  profilname: string | null;
  kunde_id: number | null;
  text: string | null;
  status: string;
  kategorie: string | null;
  vorschlag: string | null;
  dringend: boolean;
  gesendet_von: string | null;
  fehler: string | null;
  kunde: { Vorname: string | null; Nachname: string | null } | null;
};

type Gespraech = {
  nummer: string;
  nachrichten: Nachricht[]; // älteste zuerst
  offen: Nachricht[];
  letzte: Nachricht;
};

const KATEGORIE: Record<string, string> = {
  oeffnungszeiten: "Öffnungszeiten",
  auftragsstatus: "Auftragsstatus",
  termin: "Termin",
  notfall: "Notfall",
  sonstiges: "Sonstiges",
};

const zeitpunkt = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "short",
    timeStyle: "short",
  });

const anzeigeNummer = (n: string) => (n.startsWith("49") ? `+${n}` : n);

/** Nachrichten (neueste zuerst) zu Gesprächen je Nummer bündeln. */
export const zuGespraechen = (liste: Nachricht[]): Gespraech[] => {
  const map = new Map<string, Nachricht[]>();
  for (const n of liste) map.set(n.nummer, [...(map.get(n.nummer) ?? []), n]);
  return [...map.entries()]
    .map(([nummer, ns]) => {
      const nachrichten = [...ns].reverse();
      const offen = nachrichten.filter(
        (n) => n.richtung === "ein" && OFFEN.includes(n.status),
      );
      return { nummer, nachrichten, offen, letzte: ns[0] };
    })
    .sort((a, b) => {
      if (!!a.offen.length !== !!b.offen.length) return a.offen.length ? -1 : 1;
      const da = a.offen.some((n) => n.dringend);
      const db = b.offen.some((n) => n.dringend);
      if (da !== db) return da ? -1 : 1;
      return b.letzte.created_at.localeCompare(a.letzte.created_at);
    });
};

// Offene Kundennachrichten fürs Menü
export const useOffeneWhatsApp = () => {
  const [anzahl, setAnzahl] = useState(0);
  useEffect(() => {
    const laden = () =>
      supabase
        .from("whatsapp_nachricht")
        .select("id", { count: "exact", head: true })
        .eq("richtung", "ein")
        .in("status", OFFEN)
        .then(({ count }) => setAnzahl(count ?? 0));
    laden();
    const timer = window.setInterval(laden, 60_000);
    window.addEventListener(WHATSAPP_GEAENDERT, laden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(WHATSAPP_GEAENDERT, laden);
    };
  }, []);
  return anzahl;
};

const Blase = ({ n }: { n: Nachricht }) => (
  <Box
    sx={{
      alignSelf: n.richtung === "ein" ? "flex-start" : "flex-end",
      maxWidth: "80%",
      px: 1.5,
      py: 1,
      borderRadius: 2,
      bgcolor: n.richtung === "ein" ? "action.hover" : "success.light",
      color: n.richtung === "ein" ? "text.primary" : "success.contrastText",
    }}
  >
    <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
      {n.text}
    </Typography>
    <Typography variant="caption" sx={{ opacity: 0.75 }}>
      {zeitpunkt(n.created_at)}
      {n.richtung === "aus" && n.gesendet_von && ` · ${n.gesendet_von}`}
    </Typography>
  </Box>
);

const GespraechKarte = ({
  g,
  geaendert,
}: {
  g: Gespraech;
  geaendert: () => void;
}) => {
  const notify = useNotify();
  const mitVorschlag = [...g.offen].reverse().find((n) => n.vorschlag);
  const [text, setText] = useState(mitVorschlag?.vorschlag ?? "");
  const [laeuft, setLaeuft] = useState(false);
  const [alle, setAlle] = useState(false);
  useEffect(
    () => setText(mitVorschlag?.vorschlag ?? ""),
    [mitVorschlag?.vorschlag],
  );

  const kunde = g.nachrichten.find((n) => n.kunde)?.kunde;
  const kundeId = g.nachrichten.find((n) => n.kunde_id)?.kunde_id;
  const name =
    [kunde?.Vorname, kunde?.Nachname].filter(Boolean).join(" ") ||
    g.nachrichten.find((n) => n.profilname)?.profilname ||
    anzeigeNummer(g.nummer);
  const dringend = g.offen.some((n) => n.dringend);
  const fehler = g.offen.find((n) => n.fehler)?.fehler;
  const sichtbar = alle ? g.nachrichten : g.nachrichten.slice(-6);

  const senden = async () => {
    // ohne Meta-Anmeldung: WhatsApp-App am Laden-PC mit fertigem Text öffnen
    if (!whatsappCloudAktiv() && whatsappLinkAktiv()) {
      openExternalMessage(
        buildExternalMessageUrl("whatsapp", {
          to: g.nummer,
          message: text.trim(),
        }),
      );
      notify("WhatsApp geöffnet, bitte dort auf Senden drücken.", {
        type: "info",
      });
      return;
    }
    setLaeuft(true);
    const { error } = await supabase.functions.invoke("whatsapp-agent/senden", {
      body: { nummer: g.nummer, text: text.trim() },
    });
    setLaeuft(false);
    if (error) return notify(await readFunctionError(error), { type: "error" });
    notify("Per WhatsApp gesendet.", { type: "success" });
    geaendert();
  };

  const erledigen = async () => {
    const { data: sitzung } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("whatsapp_nachricht")
      .update({
        status: "erledigt",
        erledigt_am: new Date().toISOString(),
        erledigt_von: sitzung.user?.email ?? null,
      })
      .in(
        "id",
        g.offen.map((n) => n.id),
      );
    if (error) return notify(error.message, { type: "error" });
    notify("Als erledigt markiert.", { type: "success" });
    geaendert();
  };

  return (
    <Card
      variant="outlined"
      sx={dringend ? { borderColor: "error.main" } : undefined}
    >
      <CardContent>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <Typography fontWeight={700}>{name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {anzeigeNummer(g.nummer)}
          </Typography>
          {kundeId && (
            <Button size="small" component={Link} to={`/kunde/${kundeId}/show`}>
              Kunde öffnen
            </Button>
          )}
          {g.offen.length > 0 ? (
            <Chip size="small" label="offen" color="warning" />
          ) : (
            <Chip size="small" label="erledigt" variant="outlined" />
          )}
          {mitVorschlag?.kategorie && (
            <Chip
              size="small"
              variant="outlined"
              label={
                KATEGORIE[mitVorschlag.kategorie] ?? mitVorschlag.kategorie
              }
            />
          )}
          {dringend && <Chip size="small" label="dringend" color="error" />}
        </Stack>

        <Stack gap={1} sx={{ mt: 1.5 }}>
          {g.nachrichten.length > sichtbar.length && (
            <Button
              size="small"
              onClick={() => setAlle(true)}
              sx={{ alignSelf: "flex-start", px: 0 }}
            >
              Ältere Nachrichten anzeigen
            </Button>
          )}
          {sichtbar.map((n) => (
            <Blase key={n.id} n={n} />
          ))}
        </Stack>

        {g.offen.length > 0 && (
          <Stack gap={1.5} sx={{ mt: 2 }}>
            {fehler && <Alert severity="warning">{fehler}</Alert>}
            <TextField
              label={
                mitVorschlag ? "Antwortvorschlag der KI (änderbar)" : "Antwort"
              }
              value={text}
              onChange={(e) => setText(e.target.value)}
              multiline
              minRows={2}
              fullWidth
            />
            <Stack direction="row" gap={1}>
              <Button
                variant="contained"
                disabled={laeuft || !text.trim()}
                onClick={senden}
              >
                Per WhatsApp senden
              </Button>
              <Button disabled={laeuft} onClick={erledigen}>
                Erledigt ohne Antwort
              </Button>
            </Stack>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
};

const Automatik = () => {
  const notify = useNotify();
  const [an, setAn] = useState<boolean | null>(null);
  useEffect(() => {
    supabase
      .from("whatsapp_einstellung")
      .select("auto_antwort")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => setAn(data?.auto_antwort ?? null));
  }, []);
  const umschalten = async (wert: boolean) => {
    const { error } = await supabase
      .from("whatsapp_einstellung")
      .update({ auto_antwort: wert, geaendert_am: new Date().toISOString() })
      .eq("id", 1);
    if (error) return notify(error.message, { type: "error" });
    setAn(wert);
  };
  if (an === null) return null;
  return (
    <FormControlLabel
      control={
        <Switch checked={an} onChange={(e) => umschalten(e.target.checked)} />
      }
      label="Öffnungszeiten und Auftragsstatus automatisch beantworten"
    />
  );
};

export const WhatsAppSeite = () => {
  const notify = useNotify();
  const [liste, setListe] = useState<Nachricht[]>([]);
  const [geladen, setGeladen] = useState(false);

  const laden = useCallback(() => {
    supabase
      .from("whatsapp_nachricht")
      .select("*, kunde:kunde_id(Vorname, Nachname)")
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        setGeladen(true);
        if (error) return notify(error.message, { type: "error" });
        setListe((data ?? []) as Nachricht[]);
      });
  }, [notify]);
  useEffect(laden, [laden]);
  useEffect(() => {
    const timer = window.setInterval(laden, 30_000);
    return () => window.clearInterval(timer);
  }, [laden]);

  const geaendert = () => {
    laden();
    window.dispatchEvent(new Event(WHATSAPP_GEAENDERT));
  };
  const gespraeche = useMemo(() => zuGespraechen(liste), [liste]);

  return (
    <Box sx={{ p: 2, maxWidth: 900 }}>
      <Title title="WhatsApp" />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        gap={1}
        sx={{ mb: 2 }}
      >
        <Typography variant="h5">WhatsApp</Typography>
        <Automatik />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Nachrichten an den WhatsApp-Firmen-Account. Die KI schlägt zu jeder
        Nachricht eine Antwort vor. Häufige Fragen und Antworten pflegen Sie
        unter <Link to="/telefon-assistent">Telefon-Assistent</Link>; die KI
        nutzt dasselbe Wissen.
      </Typography>
      {geladen && !gespraeche.length && (
        <Alert severity="info">
          Noch keine WhatsApp-Nachrichten. Sobald der Webhook bei Meta
          eingerichtet ist (siehe supabase/README.md), erscheinen sie hier.
        </Alert>
      )}
      <Stack gap={2}>
        {gespraeche.map((g) => (
          <GespraechKarte key={g.nummer} g={g} geaendert={geaendert} />
        ))}
      </Stack>
    </Box>
  );
};
