import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useDataProvider, useNotify } from "react-admin";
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
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import dayjs from "dayjs";
import { tokensFor } from "./designTokens";
import {
  FRISTEN,
  NACHRICHTEN,
  isoTag,
  istFertigungsauftrag,
  istGleitsicht,
  wannText,
  zuletztBenutzt,
} from "./aufgabenRegeln";
import {
  choosePhoneNumberForMessaging,
  isMobilePhoneNumber,
  whatsappBusinessAktiv,
} from "./messaging";
import { SMS_HINWEIS, sendeNachricht } from "./nachrichtSenden";
import { RECHNUNG_ABSENDER } from "./rechnungTemplate";
import { ErinnerungenKarte } from "./ErinnerungenKarte";
import { PosteingangKarte } from "./PosteingangKarte";
import { SchuldnerlisteKarte } from "./SchuldnerlisteKarte";
import { BewertungsbittenKarte } from "./BewertungsbittenKarte";

/*
 * "Heute zu tun" im Dashboard: Listen aus den Daten der Kartei
 * (Knöpfe Bestellt/Fertig/Abgeholt, KV verschickt/genehmigt,
 * CL-Nachkontrolle), dazu die Schuldnerliste. Klick auf eine Zeile öffnet den Auftrag
 * bzw. Kunden; das WhatsApp-Symbol öffnet eine vorbereitete Nachricht.
 */

type Datensatz = Record<string, unknown> & { id: number | string };
type Kunde = Datensatz & {
  Anrede?: string | null;
  Vorname?: string | null;
  Nachname?: string | null;
  Handy?: string | null;
  TelefonnummerPrivat?: string | null;
};

type Zeile = {
  key: string;
  ziel: string;
  kunde?: Kunde;
  detail: string;
  nachricht?: (kunde: Kunde | undefined, firma: string) => string;
  // Taste "aus der Liste nehmen" (Auftrag bleibt erhalten)
  ausblenden?: { resource: string; id: number | string; wert: string };
};

type Liste = {
  titel: string;
  hinweis: string;
  leer: string;
  zeilen: Zeile[];
  // reine Übersicht (keine Aufgabe): ohne Anzahl oben rechts
  ohneZahl?: boolean;
  // abweichende Zeilenzahl (sonst ZULETZT_ANZAHL)
  max?: number;
};

// Sichtbare Zeilen je Karte; weitere Einträge erreicht man durch Scrollen
// in der Karte (Zeilenhöhe ca. 52 px).
const ZEILEN_HOEHE = 52;
const ZULETZT_ANZAHL = 10;
// geladen werden mehr Kunden, als die Kachel auf einmal zeigt - der Rest
// ist per Scrollen erreichbar
const ZULETZT_LADEN = 40;

const datum = (wert: unknown) =>
  wert ? dayjs(String(wert)).format("DD.MM.YYYY") : "—";

const kundeName = (kunde?: Kunde) =>
  kunde
    ? [kunde.Nachname, kunde.Vorname].filter(Boolean).join(", ") ||
      `Kunde ${kunde.id}`
    : "Unbekannter Kunde";

const AufgabenKarte = ({ liste }: { liste: Liste }) => {
  const navigate = useNavigate();
  const notify = useNotify();
  const dataProvider = useDataProvider();
  // ausgeblendete Zeilen sofort weg, bei Fehler wieder da
  const [weg, setWeg] = useState<Set<string>>(() => new Set());
  const zeilen = liste.zeilen.filter((z) => !weg.has(z.key));
  const ausblenden = async (zeile: Zeile) => {
    if (!zeile.ausblenden) return;
    setWeg((alt) => new Set(alt).add(zeile.key));
    try {
      await dataProvider.update(zeile.ausblenden.resource, {
        id: zeile.ausblenden.id,
        data: { StartseiteAusgeblendet: zeile.ausblenden.wert },
        previousData: { id: zeile.ausblenden.id },
      });
      notify(`${kundeName(zeile.kunde)} aus der Liste genommen.`, {
        type: "success",
        undoable: false,
      });
    } catch (err) {
      console.error(err);
      setWeg((alt) => {
        const neu = new Set(alt);
        neu.delete(zeile.key);
        return neu;
      });
      notify("Eintrag konnte nicht aus der Liste genommen werden.", {
        type: "error",
      });
    }
  };
  const firma = RECHNUNG_ABSENDER.firma;
  // WhatsApp nur über die Geschäftsnummer, sonst SMS
  const kanal = whatsappBusinessAktiv() ? "whatsapp" : "sms";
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
          {liste.titel}
        </Typography>
        <Typography
          hidden={liste.ohneZahl}
          sx={(theme) => ({
            fontSize: 13,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            color: zeilen.length > 0 ? "warning.dark" : tokensFor(theme).text3,
          })}
        >
          {zeilen.length}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontSize: 12,
          color: (theme) => tokensFor(theme).text3,
          mt: -0.5,
        }}
      >
        {liste.hinweis}
      </Typography>
      {zeilen.length === 0 ? (
        <Typography
          sx={{ fontSize: 13.5, color: "text.secondary", px: 1.5, py: 1 }}
        >
          {liste.leer}
        </Typography>
      ) : (
        <Box
          tabIndex={0}
          role="list"
          aria-label={`${liste.titel}, scrollbar`}
          sx={{
            display: "flex",
            flexDirection: "column",
            maxHeight: (liste.max ?? ZULETZT_ANZAHL) * ZEILEN_HOEHE,
            overflowY: "auto",
            overscrollBehavior: "contain",
            scrollbarGutter: "stable",
            "&::-webkit-scrollbar": { width: 8 },
            "&::-webkit-scrollbar-thumb": {
              backgroundColor: "rgba(120,130,145,0.55)",
              borderRadius: 4,
            },
            "&::-webkit-scrollbar-track": {
              backgroundColor: "rgba(120,130,145,0.12)",
              borderRadius: 4,
            },
          }}
        >
          {zeilen.map((zeile) => {
            const nummer = choosePhoneNumberForMessaging([
              zeile.kunde?.Handy,
              zeile.kunde?.TelefonnummerPrivat,
            ]);
            return (
              <Box
                key={zeile.key}
                role="listitem"
                sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
              >
                <ButtonBase
                  onClick={() => navigate(zeile.ziel)}
                  sx={(theme) => ({
                    flex: 1,
                    minWidth: 0,
                    display: "block",
                    textAlign: "left",
                    px: 1.5,
                    py: 0.75,
                    borderRadius: "10px",
                    "&:hover": { backgroundColor: tokensFor(theme).hover },
                  })}
                >
                  <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>
                    {kundeName(zeile.kunde)}
                  </Typography>
                  <Typography
                    noWrap
                    sx={{
                      fontSize: 12.5,
                      color: (theme) => tokensFor(theme).text3,
                    }}
                  >
                    {zeile.detail}
                  </Typography>
                </ButtonBase>
                {zeile.nachricht && nummer && isMobilePhoneNumber(nummer) && (
                  <Tooltip
                    title={
                      kanal === "whatsapp"
                        ? "Nachricht per WhatsApp (Geschäftsnummer)"
                        : `Nachricht per SMS – ${SMS_HINWEIS}`
                    }
                  >
                    <IconButton
                      size="small"
                      aria-label={`${kanal === "whatsapp" ? "WhatsApp" : "SMS"} an ${kundeName(zeile.kunde)}`}
                      onClick={() => {
                        void sendeNachricht({
                          kanal,
                          an: nummer,
                          text: zeile.nachricht!(zeile.kunde, firma),
                          kundeId: zeile.kunde?.id ?? null,
                          anlass: liste.titel,
                        }).then((e) =>
                          notify(
                            e.ok
                              ? kanal === "whatsapp"
                                ? "WhatsApp über die Geschäftsnummer gesendet."
                                : "SMS-App wurde mit der Nachricht geöffnet."
                              : (e.fehler ?? "Nachricht nicht gesendet."),
                            { type: e.ok ? "info" : "error" },
                          ),
                        );
                      }}
                      sx={{
                        color:
                          kanal === "whatsapp" ? "#1da851" : "primary.main",
                      }}
                    >
                      {kanal === "whatsapp" ? (
                        <WhatsAppIcon fontSize="small" />
                      ) : (
                        <SmsOutlinedIcon fontSize="small" />
                      )}
                    </IconButton>
                  </Tooltip>
                )}
                {zeile.ausblenden && (
                  <Tooltip title="Aus der Liste nehmen (nichts wird gelöscht)">
                    <IconButton
                      size="small"
                      aria-label={`${kundeName(zeile.kunde)} aus der Liste nehmen`}
                      onClick={() => void ausblenden(zeile)}
                      sx={{ color: (theme) => tokensFor(theme).text3 }}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Card>
  );
};

const ZULETZT_TITEL = "Zuletzt angelegt oder angesehen";
const UEBERFAELLIG_TITEL = "Überfällige Aufträge";
// Karten, die im oberen Kartenbereich (obenSlot) statt in "Heute zu tun" stehen,
// in dieser Reihenfolge nach den Erinnerungen und dem Posteingang:
// "Zuletzt angelegt oder angesehen", danach die überfälligen Aufträge.
const OBEN_TITEL = [ZULETZT_TITEL, UEBERFAELLIG_TITEL];

// obenSlot: Erinnerungen, Überfällige Aufträge und "Zuletzt angelegt oder
// angesehen" erscheinen im oberen Kartenbereich. untenRef: Platz für die
// "Abholbereiten Brillen", die dafür hier unten stehen.
export const DashboardAufgaben = ({
  stand,
  obenSlot,
  untenRef,
}: {
  stand: Date | null;
  obenSlot?: HTMLElement | null;
  untenRef?: (el: HTMLElement | null) => void;
}) => {
  const dataProvider = useDataProvider();
  const [listen, setListen] = useState<Liste[] | null>(null);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    let abgebrochen = false;
    const laden = async () => {
      const heute = dayjs().startOf("day");
      const vor = (tage: number) => isoTag(heute.subtract(tage, "day"));
      const liste = (resource: string, filter: Record<string, unknown>) =>
        dataProvider
          .getList(resource, {
            pagination: { page: 1, perPage: 300 },
            sort: { field: "id", order: "ASC" },
            filter,
          })
          .then((r) => r.data as Datensatz[]);

      const [nichtAbgeholt, ueberfaellig, neueKunden, gleitsicht, clKontrolle] =
        await Promise.all([
          liste("brille", {
            "Fertig@lte": vor(FRISTEN.nichtAbgeholtTage),
            "Abholung@is": "null",
            "StartseiteAusgeblendet@is": "null",
          }),
          liste("brille", {
            "Datum@lte": vor(FRISTEN.ueberfaelligTage),
            "Datum@gte": isoTag(
              heute.subtract(FRISTEN.ueberfaelligBisMonate, "month"),
            ),
            "Fertig@is": "null",
            "Abholung@is": "null",
            "StartseiteAusgeblendet@is": "null",
          }),
          // zuletzt angelegte und zuletzt angesehene Kunden
          Promise.all([
            dataProvider.getList("kunde", {
              pagination: { page: 1, perPage: ZULETZT_LADEN },
              sort: { field: "id", order: "DESC" },
              filter: {},
            }),
            dataProvider.getList("kunde", {
              pagination: { page: 1, perPage: ZULETZT_LADEN },
              sort: { field: "last_viewed_at", order: "DESC" },
              filter: { "last_viewed_at@not.is": "null" },
            }),
          ]).then(([angelegt, angesehen]) =>
            zuletztBenutzt(
              angelegt.data as Kunde[],
              angesehen.data as Kunde[],
              ZULETZT_LADEN,
            ),
          ),
          liste("brille", {
            "Abholung@gte": vor(FRISTEN.gleitsichtBisTage),
            "Abholung@lte": vor(FRISTEN.gleitsichtVonTage),
            "BrillenArt@ilike": "*gleitsicht*",
          }),
          liste("kontaktlinse", {
            "Nachkontrolltermin@gte": vor(FRISTEN.nachkontrolleVorTage),
            "Nachkontrolltermin@lte": isoTag(
              heute.add(FRISTEN.nachkontrolleNachTage, "day"),
            ),
          }),
        ]);

      const alleAuftraege = [
        ...nichtAbgeholt,
        ...ueberfaellig,
        ...gleitsicht,
        ...clKontrolle,
      ];
      const kundeIds = [
        ...new Set(
          alleAuftraege.map((a) => a.kunde_id).filter((id) => id != null),
        ),
      ] as (number | string)[];
      const kunden =
        kundeIds.length > 0
          ? ((await dataProvider.getMany("kunde", { ids: kundeIds }))
              .data as Kunde[])
          : [];
      const kundeVon = new Map(kunden.map((k) => [String(k.id), k]));
      const k = (id: unknown) => kundeVon.get(String(id ?? ""));
      const nachDatum = (feld: string) => (x: Datensatz, y: Datensatz) =>
        String(x[feld] ?? "").localeCompare(String(y[feld] ?? ""));

      const ergebnis: Liste[] = [
        {
          titel: "Nicht abgeholt",
          hinweis: `fertig seit über ${FRISTEN.nichtAbgeholtTage} Tagen`,
          leer: "Keine Brille wartet zu lange.",
          zeilen: [...nichtAbgeholt].sort(nachDatum("Fertig")).map((b) => ({
            key: `b${b.id}`,
            ziel: `/brille/${b.id}/show`,
            kunde: k(b.kunde_id),
            detail: `fertig seit ${datum(b.Fertig)} · ${String(b.BrillenArt ?? "Brille")}`,
            nachricht: NACHRICHTEN.abholen,
            ausblenden: {
              resource: "brille",
              id: b.id,
              wert: dayjs().format("YYYY-MM-DD"),
            },
          })),
        },
        {
          titel: UEBERFAELLIG_TITEL,
          hinweis: `seit über ${FRISTEN.ueberfaelligTage} Tagen nicht fertig`,
          leer: "Keine überfälligen Aufträge.",
          zeilen: ueberfaellig
            .filter((b) => istFertigungsauftrag(b.BrillenArt))
            .sort(nachDatum("Datum"))
            .map((b) => ({
              key: `u${b.id}`,
              ziel: `/brille/${b.id}/show`,
              kunde: k(b.kunde_id),
              detail: `Auftrag ${datum(b.Datum)} · ${
                b.Bestellt
                  ? `bestellt ${datum(b.Bestellt)}`
                  : "noch nicht bestellt"
              }`,
              ausblenden: {
                resource: "brille",
                id: b.id,
                wert: dayjs().format("YYYY-MM-DD"),
              },
            })),
        },
        {
          titel: ZULETZT_TITEL,
          hinweis: "die neuesten zuerst",
          leer: "Noch keine Kunden angelegt oder angesehen.",
          ohneZahl: true,
          max: ZULETZT_ANZAHL,
          zeilen: neueKunden.map(({ kunde, art, zeit }) => ({
            key: `n${kunde.id}`,
            ziel: `/kunde/${kunde.id}/show`,
            ausblenden: {
              resource: "kunde",
              id: kunde.id,
              wert: new Date().toISOString(),
            },
            kunde,
            detail: [
              kunde.KundenNummer ? `Kd.-Nr. ${String(kunde.KundenNummer)}` : "",
              `${art} ${wannText(zeit)}`,
            ]
              .filter(Boolean)
              .join(" · "),
          })),
        },
        {
          titel: "Nachkontrollen",
          hinweis: "Kontaktlinsen-Termine und Gleitsicht-Eingewöhnung",
          leer: "Keine Nachkontrollen fällig.",
          zeilen: [
            ...[...clKontrolle]
              .sort(nachDatum("Nachkontrolltermin"))
              .map((c) => ({
                key: `c${c.id}`,
                ziel: `/kontaktlinse/${c.id}/show`,
                kunde: k(c.kunde_id),
                detail: `CL-Nachkontrolle ${datum(c.Nachkontrolltermin)}`,
              })),
            ...gleitsicht
              .filter((b) => istGleitsicht(b.BrillenArt))
              .sort(nachDatum("Abholung"))
              .map((b) => ({
                key: `g${b.id}`,
                ziel: `/brille/${b.id}/show`,
                kunde: k(b.kunde_id),
                detail: `Gleitsicht abgeholt ${datum(b.Abholung)} – nachfragen`,
                nachricht: NACHRICHTEN.gleitsicht,
              })),
          ],
        },
      ];
      if (!abgebrochen) {
        setListen(ergebnis);
        setFehler(false);
      }
    };
    laden().catch((err) => {
      console.error("Aufgaben im Dashboard konnten nicht geladen werden", err);
      if (!abgebrochen) setFehler(true);
    });
    return () => {
      abgebrochen = true;
    };
  }, [dataProvider, stand]);

  if (fehler)
    return (
      <Typography variant="body2" color="error">
        „Heute zu tun“ konnte nicht geladen werden.
      </Typography>
    );
  if (!listen) return null;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography
        component="h2"
        sx={{ fontSize: 17, fontWeight: 700, px: 0.5, mt: 0.5 }}
      >
        Heute zu tun
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: "repeat(2, minmax(0, 1fr))",
            xl: "repeat(3, minmax(0, 1fr))",
          },
          gap: 1.75,
        }}
      >
        <Box ref={untenRef} sx={{ display: "contents" }} />
        {obenSlot === undefined ? (
          <>
            <ErinnerungenKarte stand={stand} />
            <PosteingangKarte stand={stand} />
          </>
        ) : (
          obenSlot &&
          createPortal(
            <>
              <ErinnerungenKarte stand={stand} />
              <PosteingangKarte stand={stand} />
            </>,
            obenSlot,
          )
        )}
        {[...listen]
          .sort((a, b) => {
            const rang = (titel: string) => {
              const i = OBEN_TITEL.indexOf(titel);
              return i < 0 ? OBEN_TITEL.length : i;
            };
            return rang(a.titel) - rang(b.titel);
          })
          .map((liste) => {
            const karte = <AufgabenKarte key={liste.titel} liste={liste} />;
            if (!OBEN_TITEL.includes(liste.titel) || obenSlot === undefined)
              return karte;
            return obenSlot ? createPortal(karte, obenSlot) : null;
          })}
        <SchuldnerlisteKarte />
        <BewertungsbittenKarte stand={stand} />
      </Box>
    </Box>
  );
};
