// in src/App.tsx
import { DatensicherungSeite } from "./DatensicherungSeite";
import { BenutzerSeite } from "./BenutzerSeite";
import { ProtokollSeite } from "./ProtokollSeite";
import { AuftragsverfolgungSeite } from "./AuftragsverfolgungSeite";
import { RefraktionsprotokollSeite } from "./RefraktionsprotokollSeite";
import { SerienbriefSeite } from "./SerienbriefSeite";
import { MarketingSeite } from "./MarketingSeite";
import { BeratungsbilderSeite } from "./BeratungsbilderSeite";
import { Admin, CustomRoutes, Resource } from "react-admin";
import { lightTheme, darkTheme } from "./theme";
import { dataProvider } from "./dataProvider";
import { MyLayout } from "./MyLayout";
import { authProvider } from "./authProvider";
import { i18nProvider } from "./i18nProvider";
import {
  byField,
  fassungRepresentation,
  glassRepresentation,
  kundeRepresentation,
} from "./recordRepresentations";
import { ForgotPasswordPage, LoginPage, SetPasswordPage } from "ra-supabase";
import {
  KundenList,
  KundeShow,
  KundeEdit,
  KundeCreate,
  KundeMessage,
} from "./kunden";
import { BrilleList, BrilleShow, BrilleEdit, BrilleCreate } from "./brillen";
import {
  KontaktlinseList,
  KontaktlinseShow,
  KontaktlinseEdit,
  KontaktlinseCreate,
} from "./kontaktlinsen";
import { GlassList, GlassShow, GlassEdit, GlassCreate } from "./glass";
import {
  GlastypList,
  GlastypShow,
  GlastypEdit,
  GlastypCreate,
} from "./glasstyp";
import {
  BrillenartList,
  BrillenartShow,
  BrillenartEdit,
  BrillenartCreate,
} from "./brillenart";
import {
  FassungList,
  FassungShow,
  FassungEdit,
  FassungCreate,
} from "./fassung";
import {
  Brille_hat_zusatzleistungenList,
  Brille_hat_zusatzleistungenShow,
  Brille_hat_zusatzleistungenEdit,
  Brille_hat_zusatzleistungenCreate,
} from "./brille_hat_zusatzleistungen";
import {
  Kunde_leistet_zauzahlung_fuer_brilleList,
  Kunde_leistet_zauzahlung_fuer_brilleShow,
  Kunde_leistet_zauzahlung_fuer_brilleEdit,
  Kunde_leistet_zauzahlung_fuer_brilleCreate,
} from "./kunde_leistet_zauzahlung_fuer_brille";
import {
  ZusatzleistungList,
  ZusatzleistungShow,
  ZusatzleistungEdit,
  ZusatzleistungCreate,
} from "./zusatzleistung";
import { GlaslagerCreate, GlaslagerEdit, GlaslagerList } from "./glaslager";
import { TerminList, TerminShow, TerminEdit, TerminCreate } from "./termin";
import {
  KrankenkasseList,
  KrankenkasseEdit,
  KrankenkasseCreate,
} from "./krankenkassen";
import { TerminKalender } from "./TerminKalender";
import { OnlineAnfragenSeite } from "./OnlineAnfragenSeite";
import { TelefonAssistentSeite } from "./TelefonAssistentSeite";
import { WhatsAppSeite } from "./WhatsAppSeite";
import { MailEingangSeite } from "./MailEingangSeite";
import {
  DokumentvorlageList,
  DokumentvorlageShow,
  DokumentvorlageEdit,
  DokumentvorlageCreate,
} from "./dokumentvorlage";
import {
  GlashersstellerList,
  GlashersstellerShow,
  GlaskatalogList,
  GlaskatalogShow,
  GlaskatalogOptionList,
  GlaskatalogOptionShow,
} from "./glaskatalog/glaskatalogResource";
import { GlaskatalogImportPage } from "./glaskatalog/GlaskatalogImportPage";
import { RechnungenList } from "./Rechnungen";
import { Fundusarchiv } from "./Fundusarchiv";
import { MahnungenList } from "./Mahnungen";
import { KassenrezepteSeite } from "./Kassenrezepte";
import { OpticaAbrechnungenSeite } from "./OpticaAbrechnungen";
import { AbrechnungSperre } from "./AbrechnungSperre";
import { FirmenrechnungSeite } from "./FirmenrechnungSeite";
import { Dashboard, StatistikSeite } from "./Dashboard";
import { BetriebEdit } from "./betrieb";
import {
  ArztCreate,
  ArztEdit,
  ArztList,
  arztRepresentation,
} from "./aerzteSeite";

import PersonIcon from "@mui/icons-material/Person";
import PanoramaFishEyeIcon from "@mui/icons-material/PanoramaFishEye";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EventIcon from "@mui/icons-material/Event";
import { Route } from "react-router-dom";
import Search from "./Search";

export const App = () => {
  return (
    <Admin
      title="UNICORN"
      layout={MyLayout}
      dashboard={Dashboard}
      dataProvider={dataProvider}
      authProvider={authProvider}
      i18nProvider={i18nProvider}
      loginPage={LoginPage}
      theme={lightTheme}
      darkTheme={darkTheme}
      defaultTheme="light"
      requireAuth
    >
      <Resource
        name="kunde"
        recordRepresentation={kundeRepresentation}
        list={KundenList}
        show={KundeShow}
        edit={KundeEdit}
        create={KundeCreate}
        icon={PersonIcon}
      />
      <Resource
        name="brille"
        list={BrilleList}
        show={BrilleShow}
        edit={BrilleEdit}
        create={BrilleCreate}
      />
      <Resource
        name="kontaktlinse"
        list={KontaktlinseList}
        show={KontaktlinseShow}
        edit={KontaktlinseEdit}
        create={KontaktlinseCreate}
        icon={VisibilityIcon}
      />
      <Resource
        name="krankenkasse"
        recordRepresentation={byField("Name")}
        list={KrankenkasseList}
        edit={KrankenkasseEdit}
        create={KrankenkasseCreate}
      />
      <Resource
        name="arzt"
        options={{ label: "Ärzte" }}
        recordRepresentation={arztRepresentation}
        list={ArztList}
        edit={ArztEdit}
        create={ArztCreate}
      />
      <Resource
        name="brillenart"
        recordRepresentation={byField("Bezeichnung")}
        list={BrillenartList}
        show={BrillenartShow}
        edit={BrillenartEdit}
        create={BrillenartCreate}
      />
      <Resource
        name="glass"
        recordRepresentation={glassRepresentation}
        list={GlassList}
        show={GlassShow}
        edit={GlassEdit}
        create={GlassCreate}
        icon={PanoramaFishEyeIcon}
      />
      <Resource
        name="glastyp"
        recordRepresentation={byField("Bezeichnung")}
        list={GlastypList}
        show={GlastypShow}
        edit={GlastypEdit}
        create={GlastypCreate}
      />
      <Resource
        name="glashersteller"
        list={GlashersstellerList}
        show={GlashersstellerShow}
      />
      <Resource
        name="glaskatalog"
        recordRepresentation={byField("bezeichnung")}
        list={GlaskatalogList}
        show={GlaskatalogShow}
      />
      <Resource
        name="glaskatalog_option"
        recordRepresentation={byField("bezeichnung")}
        list={GlaskatalogOptionList}
        show={GlaskatalogOptionShow}
      />
      <Resource name="glaskatalog_hat_option" />
      <Resource
        name="fassung"
        recordRepresentation={fassungRepresentation}
        list={FassungList}
        show={FassungShow}
        edit={FassungEdit}
        create={FassungCreate}
      />
      <Resource
        name="brille_hat_zusatzleistungen"
        list={Brille_hat_zusatzleistungenList}
        show={Brille_hat_zusatzleistungenShow}
        edit={Brille_hat_zusatzleistungenEdit}
        create={Brille_hat_zusatzleistungenCreate}
      />
      <Resource
        name="kunde_leistet_zauzahlung_fuer_brille"
        list={Kunde_leistet_zauzahlung_fuer_brilleList}
        show={Kunde_leistet_zauzahlung_fuer_brilleShow}
        edit={Kunde_leistet_zauzahlung_fuer_brilleEdit}
        create={Kunde_leistet_zauzahlung_fuer_brilleCreate}
      />
      <Resource
        name="glaslager"
        recordRepresentation={byField("Bezeichnung")}
        list={GlaslagerList}
        edit={GlaslagerEdit}
        create={GlaslagerCreate}
      />
      <Resource
        name="zusatzleistung"
        recordRepresentation={byField("Bezeichnung")}
        list={ZusatzleistungList}
        show={ZusatzleistungShow}
        edit={ZusatzleistungEdit}
        create={ZusatzleistungCreate}
      />
      <Resource
        name="termin"
        list={TerminList}
        show={TerminShow}
        edit={TerminEdit}
        create={TerminCreate}
        icon={EventIcon}
      />
      <Resource
        name="dokumentvorlage"
        list={DokumentvorlageList}
        show={DokumentvorlageShow}
        edit={DokumentvorlageEdit}
        create={DokumentvorlageCreate}
      />
      <Resource name="betrieb" edit={BetriebEdit} />
      {/* Passwort vergessen / neues Passwort setzen, ohne Layout wie die Login-Seite */}
      <CustomRoutes noLayout>
        <Route
          path={ForgotPasswordPage.path}
          element={<ForgotPasswordPage />}
        />
        <Route path={SetPasswordPage.path} element={<SetPasswordPage />} />
      </CustomRoutes>
      <CustomRoutes>
        <Route path="/search" element={<Search />} />
        <Route
          path="/rechnungen"
          element={
            <AbrechnungSperre titel="Rechnungen">
              <RechnungenList />
            </AbrechnungSperre>
          }
        />
        <Route
          path="/mahnungen"
          element={
            <AbrechnungSperre titel="Mahnungen">
              <MahnungenList />
            </AbrechnungSperre>
          }
        />
        <Route path="/fundusarchiv" element={<Fundusarchiv />} />
        <Route
          path="/rezepte"
          element={
            <AbrechnungSperre titel="Abgerechnete Rezepte">
              <KassenrezepteSeite />
            </AbrechnungSperre>
          }
        />
        <Route
          path="/optica"
          element={
            <AbrechnungSperre titel="OPTICA-Abrechnungen">
              <OpticaAbrechnungenSeite />
            </AbrechnungSperre>
          }
        />
        <Route
          path="/firmenrechnung"
          element={
            <AbrechnungSperre titel="Firmenrechnung">
              <FirmenrechnungSeite />
            </AbrechnungSperre>
          }
        />
        <Route path="/datensicherung" element={<DatensicherungSeite />} />
        <Route path="/benutzer" element={<BenutzerSeite />} />
        <Route path="/protokoll" element={<ProtokollSeite />} />
        <Route
          path="/kunde/:id/refraktionsprotokoll"
          element={<RefraktionsprotokollSeite />}
        />
        <Route path="/statistiken" element={<StatistikSeite />} />
        <Route path="/serienbrief" element={<SerienbriefSeite />} />
        <Route path="/marketing" element={<MarketingSeite />} />
        <Route
          path="/auftragsverfolgung"
          element={<AuftragsverfolgungSeite />}
        />
        <Route path="/kalender" element={<TerminKalender />} />
        <Route path="/beratung" element={<BeratungsbilderSeite />} />
        <Route path="/online-anfragen" element={<OnlineAnfragenSeite />} />
        <Route path="/telefon-assistent" element={<TelefonAssistentSeite />} />
        <Route path="/whatsapp" element={<WhatsAppSeite />} />
        <Route path="/posteingang" element={<MailEingangSeite />} />
        <Route path="/kunde/:id/message" element={<KundeMessage />} />
        <Route path="/glaskatalog-import" element={<GlaskatalogImportPage />} />
      </CustomRoutes>
    </Admin>
  );
};
