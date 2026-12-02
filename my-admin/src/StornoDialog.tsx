import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Confirm,
  useGetList,
  useGetMany,
  useGetOne,
  useNotify,
  useRecordContext,
  useRefresh,
} from "react-admin";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import PrintIcon from "@mui/icons-material/Print";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import EmailIcon from "@mui/icons-material/Email";
import dayjs from "dayjs";
import type { DocumentMergeEntities } from "./documentTemplateEngine";
import { supabase } from "./utils";
import { druckeDirekt } from "./direktDruck";
import { belegAlsPdf, belegVersenden, herunterladen } from "./belegPdf";
import { istHandy } from "./messaging";
import { leseZahl } from "./karteikarteEingabe";
import { formatEuro } from "./rechnungTemplate";
import {
  StornoDaten,
  StornoPosition,
  buildStornoPreviewHtml,
  buildStornoPrintHtml,
  stornierbarePositionen,
  stornoSumme,
  stornoTitel,
} from "./stornoTemplate";

/*
 * Storno-/Retourenrechnung zur Rechnung eines Brillenauftrags (Optionen ▾
 * "2 Auftrag stornieren"): ganze Rechnung oder einzelne Positionen, bei
 * Positionen auch ein geringerer Betrag (z. B. Kulanz). Die Nummer vergibt
 * der Server beim Erstellen (stornorechnung_anlegen). Gestellte
 * Stornorechnungen lassen sich hier erneut drucken oder als PDF speichern.
 * Das Geld wird weiterhin über die Kasse erstattet.
 */
export const STORNO_OEFFNEN = "storno-oeffnen";

type Datensatz = Record<string, unknown> & { id: number | string };

type Storno = {
  id: number;
  Rechnungsnummer: string;
  Rechnungsdatum: string;
  Originalnummer: string;
  Vollstorno: boolean;
  Positionen: StornoPosition[];
  Brutto: number;
  MwStSatz: number;
  Grund: string | null;
};

const rund = (wert: number) => Math.round(wert * 100) / 100;

export const StornoDialog = () => {
  const brille = useRecordContext<Datensatz>();
  const notify = useNotify();
  const refresh = useRefresh();
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const oeffnen = () => setOffen(true);
    window.addEventListener(STORNO_OEFFNEN, oeffnen);
    return () => window.removeEventListener(STORNO_OEFFNEN, oeffnen);
  }, []);

  // Daten der Originalrechnung (wie im Formulardialog)
  const an = offen && brille != null;
  const { data: kunde } = useGetOne<Datensatz>(
    "kunde",
    { id: brille?.kunde_id as number },
    { enabled: an && brille?.kunde_id != null },
  );
  const glasIds = [brille?.GlasRechts, brille?.GlasLinks].filter(
    (id): id is number => typeof id === "number",
  );
  const { data: glaeser } = useGetMany<Datensatz>(
    "glass",
    { ids: glasIds },
    { enabled: an && glasIds.length > 0 },
  );
  const { data: glastyp } = useGetOne<Datensatz>(
    "glastyp",
    { id: brille?.Glastyp as number },
    { enabled: an && brille?.Glastyp != null },
  );
  const { data: fassung } = useGetOne<Datensatz>(
    "fassung",
    { id: brille?.Fassung as number },
    { enabled: an && brille?.Fassung != null },
  );
  const { data: zuordnungen } = useGetList<Datensatz>(
    "brille_hat_zusatzleistungen",
    {
      filter: { BrillenID: brille?.id },
      pagination: { page: 1, perPage: 100 },
      sort: { field: "id", order: "ASC" },
    },
    { enabled: an },
  );
  const leistungIds = (zuordnungen ?? []).map((z) => z.ZusatzleistungID);
  const { data: leistungen } = useGetMany<Datensatz>(
    "zusatzleistung",
    { ids: leistungIds },
    { enabled: an && leistungIds.length > 0 },
  );

  const entities: DocumentMergeEntities = useMemo(
    () => ({
      kunde,
      brille,
      glasRechts: glaeser?.find((g) => g.id === brille?.GlasRechts),
      glasLinks: glaeser?.find((g) => g.id === brille?.GlasLinks),
      glastyp,
      fassung,
      zusatzleistungen: (leistungen ?? []).map((l) => {
        const z = (zuordnungen ?? []).find((x) => x.ZusatzleistungID === l.id);
        return z?.Betrag != null ? { ...l, Betrag: z.Betrag } : l;
      }),
    }),
    [kunde, brille, glaeser, glastyp, fassung, leistungen, zuordnungen],
  );
  const positionen = useMemo(
    () => stornierbarePositionen(entities),
    [entities],
  );

  // bisherige Stornorechnungen zu diesem Auftrag
  const [bisher, setBisher] = useState<Storno[]>([]);
  const ladeBisher = useCallback(async () => {
    if (brille?.id == null) return;
    const { data } = await supabase
      .from("stornorechnung")
      .select("*")
      .eq("brille_id", brille.id)
      .order("id");
    setBisher((data ?? []) as Storno[]);
  }, [brille?.id]);
  useEffect(() => {
    if (offen) void ladeBisher();
  }, [offen, ladeBisher]);

  // Auswahl: je Position an/aus und Betrag (als Text, positiv eingegeben)
  const [gewaehlt, setGewaehlt] = useState<Record<number, boolean>>({});
  const [betraege, setBetraege] = useState<Record<number, string>>({});
  const [grund, setGrund] = useState("");
  const [frage, setFrage] = useState(false);
  const [arbeitet, setArbeitet] = useState(false);
  useEffect(() => {
    if (!offen) {
      setGewaehlt({});
      setBetraege({});
      setGrund("");
    }
  }, [offen]);

  const alleGewaehlt =
    positionen.length > 0 && positionen.every((_, i) => gewaehlt[i]);
  const setzeAlle = (an: boolean) => {
    setGewaehlt(Object.fromEntries(positionen.map((_, i) => [i, an])));
    if (an) setBetraege({});
  };

  // Stornozeilen aus der Auswahl; Fehlermeldung bei ungültigem Betrag
  let fehler = "";
  const zeilen: StornoPosition[] = [];
  positionen.forEach((p, i) => {
    if (!gewaehlt[i]) return;
    const eingabe = betraege[i];
    let wert = Math.abs(p.betrag);
    if (eingabe != null && eingabe.trim() !== "") {
      const zahl = leseZahl(eingabe.replace(/€|eur/gi, "").trim());
      if (zahl === null || zahl <= 0)
        fehler = `Betrag bei „${p.label}“ prüfen.`;
      else if (zahl > Math.abs(p.betrag) + 0.001)
        fehler = `„${p.label}“: höchstens ${formatEuro(Math.abs(p.betrag))}.`;
      else wert = rund(zahl);
    }
    zeilen.push({
      label: p.label,
      betrag: p.betrag > 0 ? -wert : wert,
    });
  });
  const summe = stornoSumme(zeilen);
  const bisherSumme = rund(bisher.reduce((s, b) => s + Number(b.Brutto), 0));
  const vollstorno =
    alleGewaehlt &&
    bisher.length === 0 &&
    positionen.every((_, i) => !betraege[i]?.trim());
  if (!fehler && zeilen.length > 0 && summe >= 0)
    fehler = "Der Stornobetrag muss größer als 0 sein.";

  const rechnungsnummer = String(brille?.Rechnungsnummer ?? "").trim();
  const daten = (
    nummer: string,
    z: StornoPosition[],
    voll: boolean,
    datum = dayjs().format("YYYY-MM-DD"),
    g: string | null = grund,
  ): StornoDaten => ({
    entities,
    nummer,
    originalnummer: rechnungsnummer,
    datum,
    zeilen: z,
    grund: g,
    vollstorno: voll,
  });
  const ausDatensatz = (s: Storno): StornoDaten => ({
    ...daten(
      s.Rechnungsnummer,
      s.Positionen,
      s.Vollstorno,
      s.Rechnungsdatum,
      s.Grund,
    ),
    originalnummer: s.Originalnummer,
    mwstSatz: Number(s.MwStSatz) || undefined,
  });

  const erstellen = async () => {
    setFrage(false);
    if (brille?.id == null) return;
    setArbeitet(true);
    try {
      const { data, error } = await supabase.rpc("stornorechnung_anlegen", {
        p_brille_id: brille.id,
        p: { Positionen: zeilen, Grund: grund, Vollstorno: vollstorno },
      });
      if (error) throw new Error(error.message);
      const neu = data as Storno;
      notify(
        `Stornorechnung ${neu.Rechnungsnummer} erstellt – bitte den Betrag über die Kasse erstatten.`,
        { type: "success", autoHideDuration: 12000 },
      );
      druckeDirekt(buildStornoPrintHtml(ausDatensatz(neu)));
      setGewaehlt({});
      setBetraege({});
      setGrund("");
      await ladeBisher();
      refresh();
    } catch (e) {
      notify(
        `Stornorechnung konnte nicht erstellt werden: ${e instanceof Error ? e.message : ""}`,
        { type: "error" },
      );
    } finally {
      setArbeitet(false);
    }
  };

  const pdf = async (s: Storno) => {
    setArbeitet(true);
    try {
      const d = ausDatensatz(s);
      herunterladen(
        await belegAlsPdf(buildStornoPrintHtml(d), `${stornoTitel(d)}.pdf`),
      );
    } catch {
      notify("PDF konnte nicht erstellt werden.", { type: "error" });
    }
    setArbeitet(false);
  };

  const perEmail = async (s: Storno) => {
    const vorab = istHandy()
      ? null
      : window.open("about:blank", "unicorn-gmail");
    setArbeitet(true);
    try {
      const d = ausDatensatz(s);
      const datei = await belegAlsPdf(
        buildStornoPrintHtml(d),
        `${stornoTitel(d)}.pdf`,
      );
      const anrede = [kunde?.Anrede, kunde?.Nachname].filter(Boolean).join(" ");
      const ergebnis = await belegVersenden(
        "email",
        datei,
        {
          an: String(kunde?.Email ?? "").trim(),
          betreff: `Stornorechnung ${s.Rechnungsnummer} zu Rechnung ${s.Originalnummer}`,
          text: `Guten Tag${anrede ? ` ${anrede}` : ""},\n\nanbei erhalten Sie die Stornorechnung ${s.Rechnungsnummer} zu Ihrer Rechnung ${s.Originalnummer} über ${formatEuro(-Number(s.Brutto))}.\n\nMit freundlichen Grüßen\nIhr Team von Augenoptik Ulm`,
        },
        undefined,
        vorab,
      );
      if (ergebnis === "heruntergeladen")
        notify(
          `PDF „${datei.name}“ im Ordner „Downloads“ gespeichert und Gmail geöffnet – bitte das PDF in die E-Mail ziehen.`,
          { type: "info", autoHideDuration: 15000 },
        );
    } catch {
      vorab?.close();
      notify("PDF konnte nicht erstellt werden.", { type: "error" });
    }
    setArbeitet(false);
  };

  if (!brille) return null;
  const vorschau =
    zeilen.length > 0
      ? buildStornoPreviewHtml(daten("(wird vergeben)", zeilen, vollstorno))
      : "";

  return (
    <Dialog
      open={offen}
      onClose={() => setOffen(false)}
      maxWidth="lg"
      fullWidth
    >
      <DialogTitle>Stornorechnung / Retoure</DialogTitle>
      <DialogContent>
        {!rechnungsnummer ? (
          <Alert severity="info">
            Dieser Auftrag hat noch keine Rechnung. Eine Stornorechnung gibt es
            erst, wenn eine Rechnung erstellt wurde.
          </Alert>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                md: "minmax(340px, 1fr) 1.1fr",
              },
              gap: 2,
              alignItems: "start",
            }}
          >
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography variant="body2">
                Zur Rechnung <b>{rechnungsnummer}</b>
                {brille.Summe != null
                  ? ` über ${formatEuro(rund(Number(brille.Summe) - (Number(brille.KKAnteil) || 0)))}`
                  : ""}
                . Die Originalrechnung bleibt unverändert; die Stornorechnung
                bekommt eine eigene Nummer.
              </Typography>

              {bisher.length > 0 && (
                <Box>
                  <Typography variant="subtitle2">
                    Bereits storniert: {formatEuro(-bisherSumme)}
                  </Typography>
                  {bisher.map((s) => (
                    <Box
                      key={s.id}
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                        fontSize: "0.85rem",
                      }}
                    >
                      <span>
                        Nr. {s.Rechnungsnummer} vom{" "}
                        {dayjs(s.Rechnungsdatum).format("DD.MM.YYYY")}:{" "}
                        {formatEuro(Number(s.Brutto))}
                      </span>
                      <Button
                        size="small"
                        startIcon={<PrintIcon />}
                        disabled={arbeitet}
                        onClick={() =>
                          druckeDirekt(buildStornoPrintHtml(ausDatensatz(s)))
                        }
                      >
                        Drucken
                      </Button>
                      <Button
                        size="small"
                        startIcon={<PictureAsPdfIcon />}
                        disabled={arbeitet}
                        onClick={() => void pdf(s)}
                      >
                        PDF
                      </Button>
                      <Button
                        size="small"
                        startIcon={<EmailIcon />}
                        disabled={arbeitet}
                        onClick={() => void perEmail(s)}
                      >
                        E-Mail
                      </Button>
                    </Box>
                  ))}
                </Box>
              )}

              <FormControlLabel
                control={
                  <Switch
                    checked={alleGewaehlt}
                    onChange={(e) => setzeAlle(e.target.checked)}
                  />
                }
                label="Ganze Rechnung stornieren"
              />
              <Typography variant="caption" color="text.secondary">
                Oder einzelne Positionen anhaken (Retoure); der Betrag lässt
                sich verringern, z. B. bei Teilerstattung.
              </Typography>
              {positionen.map((p, i) => (
                <Box
                  key={i}
                  sx={{ display: "flex", alignItems: "center", gap: 1 }}
                >
                  <Checkbox
                    size="small"
                    checked={Boolean(gewaehlt[i])}
                    onChange={(e) =>
                      setGewaehlt((g) => ({ ...g, [i]: e.target.checked }))
                    }
                    inputProps={{ "aria-label": `${p.label} stornieren` }}
                  />
                  <Box sx={{ flex: 1, fontSize: "0.9rem", minWidth: 0 }}>
                    {p.label}
                  </Box>
                  {p.betrag > 0 ? (
                    <TextField
                      size="small"
                      disabled={!gewaehlt[i]}
                      value={betraege[i] ?? ""}
                      placeholder={formatEuro(p.betrag).replace(" EUR", "")}
                      onChange={(e) =>
                        setBetraege((b) => ({ ...b, [i]: e.target.value }))
                      }
                      sx={{ width: 120 }}
                      inputProps={{
                        "aria-label": `Betrag ${p.label}`,
                        style: { textAlign: "right" },
                      }}
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">€</InputAdornment>
                        ),
                      }}
                    />
                  ) : (
                    <Box
                      sx={{
                        width: 120,
                        textAlign: "right",
                        fontSize: "0.9rem",
                      }}
                    >
                      {formatEuro(p.betrag)}
                    </Box>
                  )}
                </Box>
              ))}
              <TextField
                size="small"
                label="Grund (erscheint auf der Stornorechnung)"
                placeholder="z. B. Retoure Glas links, Unverträglichkeit"
                value={grund}
                onChange={(e) => setGrund(e.target.value)}
              />
              {zeilen.length > 0 && (
                <Typography sx={{ fontWeight: 600 }}>
                  Stornobetrag: {formatEuro(summe)}
                </Typography>
              )}
              {fehler && zeilen.length > 0 && (
                <Alert severity="warning">{fehler}</Alert>
              )}
              <Alert severity="info" variant="outlined">
                Das Geld bitte wie gewohnt über die Kasse (CASy) erstatten.
              </Alert>
            </Box>
            <Box
              component="iframe"
              title="Vorschau Stornorechnung"
              srcDoc={vorschau}
              sx={{
                width: "100%",
                height: 700,
                border: 0,
                bgcolor: "#eee",
                display: vorschau ? "block" : "none",
              }}
            />
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setOffen(false)}>Schließen</Button>
        {rechnungsnummer && (
          <Button
            variant="contained"
            color="error"
            disabled={arbeitet || zeilen.length === 0 || Boolean(fehler)}
            onClick={() => setFrage(true)}
          >
            Stornorechnung erstellen
          </Button>
        )}
      </DialogActions>
      <Confirm
        isOpen={frage}
        title="Stornorechnung erstellen?"
        content={`Stornorechnung über ${formatEuro(summe)} zur Rechnung ${rechnungsnummer}. Sie bekommt die nächste Rechnungsnummer und lässt sich danach nicht mehr ändern.`}
        confirm="Erstellen"
        cancel="Abbrechen"
        onConfirm={erstellen}
        onClose={() => setFrage(false)}
      />
    </Dialog>
  );
};
