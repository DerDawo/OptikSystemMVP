// Rechnungen-Übersicht (#56): listet alle Aufträge (`brille`), denen bereits
// eine Rechnungsnummer zugewiesen wurde. Verlinkt aus dem Menüpunkt
// "Rechnungen" (MyMenu.tsx) auf die Route "/rechnungen" (App.tsx) - bewusst
// keine eigene react-admin `Resource`, sondern eine mit `ListBase` gefilterte
// Sicht auf die bestehende `brille`-Tabelle (gleiches Muster wie
// LastCustomersSearched.tsx).
import { Box, Typography } from "@mui/material";
import {
  DataTable,
  DateField,
  FunctionField,
  ListBase,
  Pagination,
  ReferenceField,
  Title,
} from "react-admin";
import { CurrencyField } from "./CurrencyField";
import { BrilleStatusChip, brilleRowSx } from "./orderStatus";

export const RechnungenList = () => (
  <Box sx={{ display: "flex", flexDirection: "column", gap: "1em" }}>
    <Title title="Rechnungen" />
    <ListBase
      resource="brille"
      disableSyncWithLocation
      storeKey={false}
      filter={{ "Rechnungsnummer@not": "is.null" }}
      sort={{ field: "Rechnungsnummer", order: "DESC" }}
      perPage={25}
    >
      <DataTable rowSx={brilleRowSx} bulkActionButtons={false}>
        <DataTable.Col source="Rechnungsnummer" label="Rechnungsnr." />
        <DataTable.Col source="id" label="Auftrag Nr." />
        <DataTable.Col label="Kunde">
          <ReferenceField source="kunde_id" reference="kunde" link="show">
            <FunctionField
              render={(record) => {
                if (!record) return "";
                const anrede = record.Anrede ? record.Anrede : "";
                const nachname = record.Nachname ? record.Nachname : "";
                const vorname = record.Vorname ? record.Vorname : "";
                return `${anrede} ${vorname} ${nachname}`.trim();
              }}
            />
          </ReferenceField>
        </DataTable.Col>
        <DataTable.Col source="Datum">
          <DateField source="Datum" />
        </DataTable.Col>
        <DataTable.Col label="Status">
          <FunctionField
            render={(record) => <BrilleStatusChip record={record} />}
          />
        </DataTable.Col>
        <DataTable.Col sx={{ textAlign: "end" }} source="Summe">
          <CurrencyField source="Summe" />
        </DataTable.Col>
        <DataTable.Col sx={{ textAlign: "end" }} source="Anzahlung">
          <CurrencyField source="Anzahlung" />
        </DataTable.Col>
        <DataTable.Col
          sx={{ textAlign: "end" }}
          source="KKAnteil"
          label="KK-Anteil"
        >
          <CurrencyField source="KKAnteil" />
        </DataTable.Col>
        <DataTable.Col source="Zahlungsstatus" />
      </DataTable>
      <Pagination />
    </ListBase>

    {/* Storno-/Retourenrechnungen (StornoDialog.tsx); Klick öffnet den
        Auftrag, dort lassen sie sich erneut drucken */}
    <Typography variant="h6" sx={{ mt: 2 }}>
      Stornorechnungen
    </Typography>
    <ListBase
      resource="stornorechnung"
      disableSyncWithLocation
      storeKey={false}
      sort={{ field: "id", order: "DESC" }}
      perPage={10}
    >
      <DataTable
        bulkActionButtons={false}
        rowClick={(_id, _res, rec) => `/brille/${rec.brille_id}/show`}
        empty={
          <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
            Noch keine Stornorechnung erstellt.
          </Typography>
        }
      >
        <DataTable.Col source="Rechnungsnummer" label="Storno-Nr." />
        <DataTable.Col source="Originalnummer" label="zu Rechnung" />
        <DataTable.Col source="brille_id" label="Auftrag Nr." />
        <DataTable.Col label="Kunde">
          <ReferenceField source="brille_id" reference="brille" link={false}>
            <ReferenceField source="kunde_id" reference="kunde" link={false}>
              <FunctionField
                render={(record) =>
                  record
                    ? `${record.Vorname ?? ""} ${record.Nachname ?? ""}`.trim()
                    : ""
                }
              />
            </ReferenceField>
          </ReferenceField>
        </DataTable.Col>
        <DataTable.Col source="Rechnungsdatum" label="Datum">
          <DateField source="Rechnungsdatum" />
        </DataTable.Col>
        <DataTable.Col
          label="Art"
          render={(rec) => (rec.Vollstorno ? "Storno" : "Teilstorno")}
        />
        <DataTable.Col sx={{ textAlign: "end" }} source="Brutto" label="Betrag">
          <CurrencyField source="Brutto" />
        </DataTable.Col>
        <DataTable.Col source="Grund" />
      </DataTable>
      <Pagination rowsPerPageOptions={[10, 25]} />
    </ListBase>
  </Box>
);
