#!/usr/bin/env node
import {profilePaths,profileHead,optimusPath,routes as companyRoutes,disclose,evidenceBoundary,coverageLinks} from './company-studies/profile.mjs';
import {teslaPages,teslaPaths,optimusGuide} from './company-studies/tesla.mjs';
import {decisionLink, decisionPaths, decisionPages} from './decision-research/index.mjs';
import {universalLink, universalPaths, universalPages} from './universal-robots/index.mjs';
import {modelEvidence} from './benchmark-model-evidence.mjs';
import {modelEvidencePaths,renderModelIndex,renderModelPassport,renderEvidenceExpansion} from './benchmark-evidence-view.mjs';
import { renderBenchmarkExplorer } from './benchmark-explorer-view.mjs';
import { renderIdentitySection } from './benchmark-identity-view.mjs';
import { teslaCompany, loadTeslaRobotics, renderTeslaRobotics, teslaResearchFeature } from './tesla-robotics-view.mjs';
import { companyDocs } from '../server/src/search/index.js';
import { norm } from '../server/src/search/normalize.js';
import { tagLabel, tagsFor } from '../server/src/search/vocabulary.js';
import { nvidiaCompany, loadNvidiaRobotics, renderNvidiaRobotics, nvidiaResearchFeature, nvidiaKeyFacts } from './nvidia-robotics-view.mjs';
import { renderProgrammes } from './deployment-programs-view.mjs';
import { readProgrammes } from './deployment-programs.mjs';
import { commercialCaseLine, renderCommercialEntry, renderCommercialPage } from './commercial-evidence-view.mjs';
import { COMMERCIAL_FILE, COMMERCIAL_PATH } from '../server/src/deployments/commercial.js';
import { REQUEST_DESCRIPTION as DV_REQUEST_DESCRIPTION, REQUEST_PATH_ES as DV_REQUEST_PATH_ES, REQUEST_TITLE as DV_REQUEST_TITLE, requestPageBody } from './diversification/request-view.mjs';
import { communityBody } from './community-view.mjs';
import { NEO, ROBOT as NEO_ROBOT } from './neo/model.mjs';
import { addNeo, neoTeaser } from './neo/view.mjs';
import { contactBody } from './contact-view.mjs';
import { renderAgenteOverview } from './agente-view.mjs';
import { renderPlannerGuide } from './planner-guide-view.mjs';
import { SIMULATOR_BUILDER_PATH, SIMULATOR_BUILDER_STYLE, simulatorBuilderPage } from './simulator-builder-view.mjs';
import { plannerAgentDownloads, plannerAgentPages, plannerAgentPaths, PLANNER_AGENTS_PATH } from './planner-agents-view.mjs';
import { catalogueSearch, contentSearchHead } from './catalogue-search-view.mjs';
import { renderServiceNav, serviceForPath } from './service-nav-view.mjs';
import { plannerServiceBody, reportsServiceBody, diversificationReportDetails, diversificationCampaignLinks } from './services-view.mjs';
import { paths as deploymentPaths, copy as deploymentCopy, order as deploymentOrder, spanishOrder, campaignLinks } from './deployment-report/offer.mjs';
import { outcomesFile, exportOutcomes } from './deployment-graphics/outcomes.mjs';
import { graphicFiles, humanoidCases, evidenceChart, overview } from './deployment-graphics/view.mjs';
import { series, studyPaths, edition, checkInfographics } from './deployment-report/series.mjs';
import { deploymentReportBody } from './deployment-report/page-view.mjs';
import { diversificationPageBody, diversificationIndexable } from './diversification/page-view.mjs';
import { COPY as DV_COPY, DELIVERY as DV_DELIVERY, GATES as DV_GATES, PATHS as DV_PATHS, PDF_PATHS as DV_PDF_PATHS, PRICE as DV_PRICE, ORDER_URL as DV_SPANISH_ORDER, SAMPLE_PDF as DV_SAMPLE_PDF } from './diversification/offer.mjs';
import { DEMO_PDF_PATH } from './planner-demo.mjs';
// Permanent public pages (Javier, 17 Nov 2026): one static page per catalogue robot (/robots/<slug>/) and one per
// public company (/companies/<slug>/), with the main content in the HTML itself, readable without JavaScript.
//
// Built only from public inputs: the free Humanoids catalogue (data/humanoids-catalogue.json), the 10-row previews of
// Deployments and Entities (data/preview/), the public relations graph of those previews (tools/relations.mjs) and
// the public projection (data/public/projection.json: allowlisted counts and summaries of every record, written by
// tools/export-public.mjs with server/src/public/projection.js; approved split, phase 1, 17 Nov 2026). Every company
// in the database gets a page. Nothing is invented: every value is shown as recorded; records are claims as recorded,
// not verified facts.
//
// Addresses are stable. A robot's slug ends with its catalogue id; a company's slug is its id without the prefix.
// tools/permalinks.json records every slug ever published (append-only). When a name changes, the old address gets
// a small redirect page to the new one (it works without JavaScript); an address whose robot or company left the
// public catalogue gets a page saying so. 404.html sends any other /robots/<anything>-<id>/ to the current page.
//
//   node tools/build-pages.mjs          write robots/, companies/, sitemap.xml, 404.html, data/pages.json, registry
//   node tools/build-pages.mjs --check  fail if any of them differs from the build or a stale page is left behind

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildData } from './build-site.mjs';
import { PAGE_FIELDS, catalogueIndex, previewGraph } from './relations.mjs';
import { robotDisplayName, robotPresentation } from './robot-presentation.mjs';
import { CONFIGURATIONS_PAGE, renderConfigurations } from './configurations-view.mjs';
import { renderAtlas, renderResultsIndex, renderResultsPage, resultPages, resultsPaths } from './atlas-view.mjs';
import { benchmarkProfilePath, readProfileSpecs, renderBenchmarkProfile } from './benchmark-profile-view.mjs';
import { renderBenchmarkGaps } from './benchmark-gaps-view.mjs';
import { renderDataAtlas } from './data-atlas-view.mjs';
import { renderProviderProfile } from './data-supply-view.mjs';
import { providerPath } from '../server/src/data-atlas/providers.js';
import { componentsModel, renderComponentsCategory, renderProductPage, robotComponentsList, actuationSnapshot, tactileSnapshot, batterySnapshot, forceTorqueSnapshot, powerElectronicsSnapshot } from './components-view.mjs';
import { PAGE as SUPPLIERS_PAGE, renderSupplierDirectory, supplierPageMeta } from './component-suppliers.mjs';
import { renderActuationPage, componentNodes, componentBacklink, PAGE_PATH as ACTUATION_PAGE } from './actuation-view.mjs';
import { actuationProblems } from '../server/src/actuation/contract.js';
import { renderTactilePage, referenceNodes as tactileReferences, componentBacklink as tactileBacklink, PAGE_PATH as TACTILE_PAGE } from './tactile-view.mjs';
import { tactileProblems } from '../server/src/tactile/contract.js';
import { renderBatteryPage, backlinkTargets as batteryTargets, componentBacklink as batteryBacklink, PAGE_PATH as BATTERY_PAGE } from './battery-view.mjs';
import { batteryProblems } from '../server/src/battery/contract.js';
import { renderForceTorquePage, backlinkTargets as forceTorqueTargets, componentBacklink as forceTorqueBacklink, PAGE_PATH as FORCE_TORQUE_PAGE } from './force-torque-view.mjs';
import { forceTorqueProblems } from '../server/src/force-torque/contract.js';
import { renderPowerElectronicsPage, backlinkTargets as powerElectronicsTargets, componentBacklink as powerElectronicsBacklink, PAGE_PATH as POWER_ELECTRONICS_PAGE } from './power-electronics-view.mjs';
import { powerElectronicsProblems } from '../server/src/power-electronics/contract.js';
import { renderRobotHardware } from './robot-hardware-view.mjs';
import { humanoidField } from './model-field.mjs';
import { digitField } from './digit-field.mjs';
import { historyJsonPath, renderRobotHistory, robotHistoryJson, robotHistoryMarkdown } from './robot-history-view.mjs';
import { renderReportPage, renderReportsAtlas } from './reports-view.mjs';
import { caseDescription, caseTitles, casePath, casesHtml, renderCasePage, renderDeploymentsCategory, reporterLabel } from './deployments-view.mjs';
import { renderDeploymentDataPilot } from './deployment-data-pilot-view.mjs';
import { DOCUMENT_DEPLOYMENT_PATHS, documentDeploymentFiles, renderDocumentDeploymentEntry } from './document-a-deployment-view.mjs';
import { caseHistoryLine, publicHistory, renderWhatChanged } from './deployment-updates-view.mjs';
import { PUBLIC_REPORT_TERMS, REPORT_LIMITS, REPORTS_LIVE_OPEN, SUPPORT_EMAIL, offerHtml, offerLine } from './offer-view.mjs';
import { USAGE_LIMITS } from '../server/src/usage.js';
import { readIntegratorsAtlas, renderIntegratorProfile, renderIntegratorsCategory, renderNamedBy } from './integrators-view.mjs';
import { ASSESSMENTS_PATH, assessmentsDescription, readAssessments, renderAssessmentsPage, renderProfileAssessment } from './integrator-assessments-view.mjs';
import { comparisonPath, profilePath, readSoftwareAtlas, renderSoftwareCategory, renderSoftwareComparison, renderSoftwareProfile, softwareAtlasExists } from './software-view.mjs';
import { readExplorer, renderModelExplorer, robotModelExplorerHtml } from './robot-model-explorer-view.mjs';
import { LAYERS_PATH, PATHWAYS_PATH, RECIPES_PATH, pathwayPath, renderContinue, renderLayers, renderPathway, renderPathwaysIndex, renderRecipes } from './simulators-ecosystem-view.mjs';
import { editorial, pageIntro } from './simulators-editorial.mjs';
import { movedSoftware, remainingSoftware, simulatorLabPage, simulatorLanding, simulatorPath, simulatorProfile, simulatorsAtlas, versionedSimulatorReviews } from './simulators-view.mjs';
import { publicCases } from '../server/src/public/cases.js';
import { API_ORIGIN, BROWSER_API } from './build-app.mjs';
import { LIVE_SALES_OPEN, PLAN } from '../server/src/pricing.js';
import { CATEGORIES, CATEGORIES_BY_ID, SERVICES, SUBSCRIPTION } from '../server/src/access/matrix.js';
import { hostKey, urlKey } from '../server/src/import/identity.js';
import { renderEvolutionSection } from './evolution-view.mjs';
import { OFFERS_PATH, offersModel, offersPaths, readOffersAtlas, renderOfferPage, renderOffersIndex } from './offers-view.mjs';
import { marketplaceListingsByRobot, purchaseShortcutLabel, routeInputs, robotRoutes } from './robot-routes.mjs';
import { renderPurchaseOptions, renderRobotRoutes, renderRouteHero } from './robot-routes-view.mjs';
import { validateTechnicalRadar, renderTechnicalRadarSection, renderTechnicalRadarIndex, technicalRadarHead } from './technical-radar-view.mjs';
import { ROBOT_SCOPE_FILE, SCOPE_VIEWS, robotScopePath } from '../server/src/deployments/robot-scope.js';
import { VIEWS as ROBOT_SCOPE_VIEWS, cardTitleProblems, caseRobotTypeHtml, modelDeploymentsHtml, renderRobotScopePage, renderRobotScopeSection } from './robot-scope-view.mjs';
import { REG_FRAMEWORKS, REG_PATH, REG_REGISTER, platformOf, recordFor, regulationsModel } from './regulations.mjs';
import { renderCeEvidenceLine, renderRegulationsPage, renderRobotRegulations } from './regulations-view.mjs';
import { SAFETY_HUB_PATH, companySafetyHtml, renderSafetyHub, renderSafetyProfile, renderSafetySection, robotSafetyHtml, safetyPaths, safetyProfilePath } from './safety-view.mjs';
import { interviewPages, interviewUrls } from './protagonistas-view.mjs';
import { editorialPages, editorialUrls, longDate } from './editorial-view.mjs';
import { companyRoute, declaredMakerRoutes, makerChainProblems, readMakersConfig } from './other-robots-makers.mjs';
import { modelNotes } from './other-model-notes.mjs';
import { archiveNavigation, archiveView } from './other-archive-view.mjs';
import { OR_PATH, OR_PATHS, RESERVED_SLUGS, otherRobotsModel, otherRobotsPaths, renderCasesPage, renderMakerModels, makerModelsJump, renderFamily, renderLanding, renderLegacyRelated, renderModelPage, renderModelProfile, renderModelsDirectory, renderProvidersPage, renderWorkflow } from './other-robots-view.mjs';
import { loadWiki, wikiUrls } from './wiki-model.mjs';
import { wikiPages } from './wiki-view.mjs';
import { TERMS_UPDATED, breadcrumbList, jsonLdScript, sitemapLastmods, visibleCrumbs } from './structured-data.mjs';
import { EDUCATION_PATH, educationDescription, renderEducation } from './education-view.mjs';
import { isLive as editorialLive, readStore as readEditorialStore } from './editorial-model.mjs';
import { readDailyPreview, renderDailyPreview } from './daily-preview-view.mjs';
import { dailyGroupId } from './daily-web-model.mjs';
import { correctionNote } from './editorial-view.mjs';
import { renderDailyWeb } from './daily-web-view.mjs';
import { CHECK_INBOX_PATH, CONFIRM_PATH, checkInboxBody, confirmBody, renderDailySignup } from './daily-signup-view.mjs';
import { componentsCore } from './export-components.mjs';
import { directoryData, directoryModel, hasRole, productRole } from './company-roles.mjs';
import { companyComponentsHead, directoryDescription, renderCompanyComponents, renderCompanyDirectory, renderRoles } from './companies-view.mjs';
import { companyNews, newsCompanyProblems, newsInventory, readNewsCompanies } from './news-companies-model.mjs';
import { companyNewsJump, directoryNewsCells, relatedCompaniesHtml, renderCompanyNews } from './news-companies-view.mjs';
import { readExposure, exposureIndex, exposureProblems } from './humanoid-exposure.mjs';
import { renderHumanoidExposure } from './humanoid-exposure-view.mjs';
import { readFunding, fundingProblems } from './funding-tracker.mjs';
import { renderFundingTracker } from './funding-tracker-view.mjs';
import { readManufacturing, manufacturingProblems, renderManufacturing, manufacturingSummary, renderManufacturingCoverage } from './manufacturing.mjs';
import { readEtf, repositoryProblems as etfRepositoryProblems } from './etf-overlap.mjs';
import { etfPairSources, renderEtfGroup, renderEtfHistory, renderEtfHoldings, renderEtfHoldings4, renderEtfLandingSelector, renderEtfOverlap, renderEtfOverlap4 } from './etf-overlap-view.mjs';
import { groupPath as etfGroupPath, groupsDirOf as etfGroupsDirOf, readGroups as readEtfGroups } from './etf-overlap-groups.mjs';
import { HISTORY_PATH as ETF_HISTORY_PATH, cutPath as etfCutPath, liveProfileKeys, readHistory as readEtfHistory } from './etf-overlap-history.mjs';
import { etf2Dir, etf2RepositoryProblems, isFixtureDir, readActiveEtf2 } from './etf-overlap-schema2.mjs';
import { chartOffered, deskIndex, readDesk, readFundamentals, renderCompanyChart, renderInvestmentDesk, renderListingResearch, renderAgilityThesisSample, renderTheses, renderThesisOffer } from './investment-view.mjs';
import { FOOTER_CSS, renderSiteFooterNav } from './footer-view.mjs';
import { BRAND_HEAD, renderBrandMark } from './brand-view.mjs';
import { SOCIAL_IMAGE_OG, SOCIAL_IMAGE_TWITTER } from './social-view.mjs';
import { agentDiscoveryFiles, robotMarkdownPath, renderRobotMarkdown } from './agent-discovery.mjs';
import { readRelationFile, renderCapabilities, renderCapabilitiesAgents } from './capabilities-view.mjs';
import { buildVerificationView, validateLedger } from '../server/src/verification/standard.js';
import { renderFieldCases } from './field-cases.mjs';
import { profileIntro, profileAfter, robotIndex } from './robot-first.mjs';
import { renderDecisionPanel, renderDirectory, renderProfileJump, renderQuickFind } from './humanoids-view.mjs';
import { renderVerificationProfile, renderVerificationComparison, renderVerificationStandard, renderVerificationMarkdown, renderVerificationReport } from './verification-view.mjs';
import { ANSWERS_JSON, ANSWERS_PATH, answersModel, answersProjection } from './answers-model.mjs';
import { answerTitle, renderAnswerBody, renderAnswerMarkdown, renderAnswersIndex } from './answers-view.mjs';
import { renderCitation } from './citation-view.mjs';
import { offerIndex as offersIndexOf, offerPath as offerPathOf } from '../server/src/offers/service.js';

export const SITE = 'https://whyhumanoid.com';
const APP = `${SITE}/app/`;
const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const VERIFICATION = existsSync(new URL('data/verification/claims.json', root)) ? read('data/verification/claims.json') : { schema_version: '1.0.0', as_of: '2026-11-27', events: [] };
validateLedger(VERIFICATION);
const VERIFICATION_ARCHIVES = existsSync(new URL('data/verification/archives.json', root)) ? read('data/verification/archives.json') : { schema_version: '1.0.0', captures: [] };
const verificationDate = () => VERIFICATION.as_of ?? '2026-11-27';
const verificationView = (rb) => buildVerificationView(rb.path.split('/')[2], VERIFICATION.events, verificationDate());
const verificationHead = () => `<link rel="stylesheet" href="/assets/verification.css?v=${assetVersion('assets/verification.css')}">\n`;
const verificationTail = () => `\n<script src="/assets/verification.js?v=${assetVersion('assets/verification.js')}" defer></script>`;
// Humanoids directory cards, comparator and profile decision panel (tools/humanoids-view.mjs, 22 Dec 2026).
const humanoidsHead = () => `<link rel="stylesheet" href="/assets/humanoids.css?v=${assetVersion('assets/humanoids.css')}">\n`;
const humanoidsTail = () => `\n<script src="/assets/humanoids.js?v=${assetVersion('assets/humanoids.js')}" defer></script>`;
const robotSlug = (rb) => rb.path.split('/')[2];
// The values a card, the comparator and the decision panel show: the record as recorded, its facets and its view.
function humanoidCard(rb) {
  const r = rb.record, cls = classificationOf(rb);
  return {
    image: rb.present?.image, slug: robotSlug(rb), path: rb.path, name: robotDisplayName(rb.name), lab: rb.lab, makerPath: rb.maker?.path ?? null,
    kind: cls ? 'uncertain' : 'humanoid', kindLabel: cls?.label ?? '', country: r.Country, countries: rb.facet.c ?? [],
    platform: r['Platform / mobility'], platformKind: rb.facet.mob ?? '', height: r['Height (cm)'], weight: r['Weight (kg)'],
    price: r['Price / availability'], release: r.Release, payload: r['Payload/carry (kg)'], runtime: r['Power (hours)'], walk: r['Walk (km/h)'],
    checked: rb.facet.chk.date, latestNote: rb.facet.chk.latestNote, h: rb.facet.h ?? null, w: rb.facet.w ?? null, view: verificationView(rb),
    deployRecords: rb.summary?.records ?? 0, deployStatus: rb.summary ? statusText(rb.summary.status) : '', na: NA,
  };
}
const REGISTRY = 'tools/permalinks.json';
// Visit counts without cookies (approved split, phase 3): Cloudflare Web Analytics, free; the token is a public site id.
const ANALYTICS = `<!-- Cloudflare Web Analytics: visit counts without cookies (approved split, phase 3) --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "76de8d3b4a534b91bd808e724f9c1594"}'></script><!-- End Cloudflare Web Analytics -->`;
// The stylesheet URL carries a hash of its content, so a changed stylesheet is never served from a browser's cache.
const CSS_VERSION = createHash('sha256').update(readFileSync(new URL('assets/pages.css', root))).digest('hex').slice(0, 10);
// The shared footer's rule lives in pages.css exactly as tools/footer-view.mjs defines it (no second copy to drift).
if (!readFileSync(new URL('assets/pages.css', root), 'utf8').includes(FOOTER_CSS)) throw new Error('assets/pages.css lacks the shared footer rule (FOOTER_CSS in tools/footer-view.mjs)');
// Robotics Evaluation Atlas assets, loaded on /benchmarks/ only (their own cache keys, so other pages do not change).
const assetVersion = (f) => createHash('sha256').update(readFileSync(new URL(f, root))).digest('hex').slice(0, 10);
// blog and news: the editorial sections (tools/editorial-view.mjs), outside the ten categories; newsletter holds the
// redirects of the Blog's former addresses.
const GENERATED_DIRS = ['answers', 'community', 'robots', 'companies', 'reports', 'method', 'planner', 'subscribe', 'blog', 'newsletter', 'news', 'protagonistas', 'wiki', 'offers', ...CATEGORIES.map((c) => c.path.slice(1, -1))];

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const human = (v) => String(v ?? '').replace(/_/g, ' ');
const NA = /^(not\b|n\/a\b|unknown\b|undisclosed\b|none\b|no\b|tbd\b|to be\b|pending\b|unverified\b)/i;
const known = (v) => nz(v) && !NA.test(String(v).trim());
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
// Text with URLs as links that stop before trailing punctuation; line breaks kept.
function text(v) {
  if (!nz(v)) return '<span class="na">Not recorded</span>';
  return esc(v).replace(/https?:\/\/[^\s<]+/g, (u) => {
    let tail = '';
    for (let m; (m = u.match(/(&quot;|&#39;|[.,;:!?\]]|\))$/)) && !(m[1] === ')' && u.includes('('));) { tail = m[1] + tail; u = u.slice(0, -m[1].length); }
    return `<a href="${u}" rel="noopener noreferrer">${u}</a>${tail}`;
  }).replace(/\n/g, '<br>');
}
const ext = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label ?? host(u))}</a>`;
const clip = (s, n = 158) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const cut = s.slice(0, n - 1); return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:.\s]+$/, '')}…`; };
const list = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const STATUS = (v) => { v = String(v || '').toLowerCase(); return v === 'operational' ? ['op', 'In operation'] : v === 'pilot' || v === 'testing' ? ['pilot', 'Pilot or trial'] : v === 'planned' ? ['ann', 'Announced'] : ['unc', 'Unconfirmed']; };
const RANK = { op: 0, pilot: 1, ann: 2, unc: 3 };
const STATUS_LABEL = { op: 'In operation', pilot: 'Pilot or trial', ann: 'Announced', unc: 'Unconfirmed' };
const ROLE = { maker: 'Maker', customer_operator: 'Operator or customer', customer_investor: 'Customer and investor', technology_partner: 'Technology partner or integrator' };
const firstUrl = (v) => String(v || '').match(/https?:\/\/[^\s|,;]+/)?.[0] ?? null;

// Since 23 Nov 2026 a catalogue robot lives under its category, /humanoids/<slug>/; /robots/<slug>/ redirects there.
export const robotPath = (slug) => `/humanoids/${slug.replace(/^r-/, '')}/`;
export const legacyRobotPath = (slug) => `/robots/${slug.replace(/^r-/, '')}/`;
// URL slug from a display name: ASCII, lower case, hyphens. Stable addresses come from the registry, not from here.
export const slugify = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'entry';
// Company identity across categories: the same name without legal-form suffixes, or the same website host.
const LEGAL = /\b(inc|ltd|limited|co|corp|corporation|plc|ag|sa|se|nv|llc|gmbh|kk)\b/g;
export const companyNameKey = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();
// Shared platforms never identify a company.
const SHARED_HOSTS = /(^|\.)(github\.com|github\.io|huggingface\.co|linkedin\.com|x\.com|twitter\.com|youtube\.com|arxiv\.org|google\.com|medium\.com|notion\.site|wikipedia\.org|robotheca\.org|ycombinator\.com|crunchbase\.com)$/;
const companyHost = (u) => { const h = hostKey(u); return h && !SHARED_HOSTS.test(h) ? h : null; };
export const companySlug = (id) => id.replace(/^(mfr|org)_/, '').replace(/_/g, '-');

// ---------- model: what is public ----------
// English on every page (23 Nov 2026): snapshot values still in Spanish are shown as pending, countries in English.
const DISPLAY = read('tools/display-translations.json');
const PENDING = '<span class="na">English text pending</span>';
export function englishRows(datasetId, rows) {
  const pending = DISPLAY.pending[datasetId] ?? [];
  return rows.map((r) => {
    const o = { ...r, _pending: pending.filter((f) => nz(r[f])) };
    if (nz(o.country)) o.country = DISPLAY.countries[o.country] ?? o.country;
    return o;
  });
}
const shown = (r, f, fmt = text) => (r?._pending?.includes(f) ? PENDING : fmt(r?.[f]));

const readRegistry = () => (existsSync(new URL(REGISTRY, root)) ? read(REGISTRY) : { robots: {}, companies: {}, other_robots: {} });

// A slug for a key: the registry's latest slug while the name still gives it, else a new one, never one in use.
function slugFor(key, name, previous, taken) {
  const last = previous?.at(-1);
  const base = slugify(name);
  if (last && (last === base || last.replace(/-\d+$/, '') === base) && !taken.has(last)) return last;
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

// opts.makers / opts.orSnapshot: synthetic inputs for tests only (the build reads the committed files).
export function publicModel(registry = readRegistry(), opts = {}) {
  const manufacturing = readManufacturing();
  const manufacturingErrors = manufacturingProblems(manufacturing);
  if (manufacturingErrors.length) throw new Error(manufacturingErrors.join('\n'));
  const exported = read('data/humanoids-catalogue.json');
  const overrides = read('tools/humanoids-facet-overrides.json').overrides;
  const { models } = buildData(exported, overrides, null);
  const facets = new Map(models.map((m) => [m.id, m]));
  const records = new Map(exported.records.map((r) => [r.id, r]));
  const index = catalogueIndex();
  const { graph } = previewGraph();
  const depPreview = read('data/preview/deployments.json');
  const rows = new Map(depPreview.rows.map((r) => [r.record_id, r]));
  const entities = new Map(read('data/preview/entities.json').rows.map((r) => [r.entity_id, r]));
  const tabs = read('data/preview/index.json').tabs;
  const depTotal = tabs.find((t) => t.id === 'deployments')?.entries_total ?? null;

  const projection = read('data/public/projection.json');
  const makerOf = new Map(graph.robots.map((r) => [r.id, r.maker]));
  const previewNames = new Map(graph.companies.map((c) => [c.id, c.names]));
  // Anonymous customer labels identify cases, not companies. Keep the underlying records.
  const anonymousIds = new Set([
    'org_not_disclosed_european_lighting_manufacturer',
    'org_not_disclosed_conveyor_automation_technologies_customer',
  ]);
  const anonymousCustomers = projection.companies.filter(c => anonymousIds.has(c.id) && /^Not disclosed \(/.test(c.name) && !c.robots?.length && !c.as_maker);
  const companies = projection.companies.filter(c => !anonymousCustomers.includes(c)).map((c) => ({ ...c, names: previewNames.get(c.id) ?? [c.name] }));
  const companyById = new Map();
  for (const c of companies) { companyById.set(c.id, c); for (const o of c.organization_ids || []) if (!companyById.has(o)) companyById.set(o, c); }

  // Public preview records, in sheet order, with only the fields a page shows (no record identifiers).
  const groups = [...new Set(graph.records.map((r) => r.deployment_id ?? r.record_id))];
  const recs = graph.records.map((g) => {
    const row = rows.get(g.record_id);
    return {
      row: row._row, group: groups.indexOf(g.deployment_id ?? g.record_id), robot: g.robot, level: g.level,
      maker: g.maker, operator: g.operator, role: g.role,
      ...Object.fromEntries(PAGE_FIELDS.map((f) => [f, row[f] ?? null])),
    };
  }).sort((a, b) => a.row - b.row);

  // Display name, image and order link come from tools/robot-presentation.json; the slug keeps the recorded name.
  const presentation = robotPresentation();
  const robots = index.map((ix) => ({
    id: ix.id, slug: ix.slug, path: robotPath(ix.slug), name: presentation.get(String(ix.id))?.name ?? ix.robot, lab: ix.lab,
    present: presentation.get(String(ix.id)) ?? null,
    record: records.get(ix.id), facet: facets.get(ix.id),
    maker: companyById.get(makerOf.get(ix.id)) ?? null,
    records: recs.filter((r) => r.robot === ix.id),
    summary: projection.robots[ix.id] ?? null,
  }));
  const robotById = new Map(robots.map((r) => [r.id, r]));
  for (const c of companies) {
    c.path = `/companies/${c.slug}/`;
    const ids = new Set([c.id, ...(c.organization_ids || [])]);
    c.robotList = (c.robots || []).map((id) => robotById.get(id)).filter(Boolean);
    c.asMaker = recs.filter((r) => r.maker === c.id);
    c.asOrg = recs.filter((r) => ids.has(r.operator) && r.maker !== c.id);
  }
  void entities;

  // ---- Companies from the free directories (access matrix, 23 Nov 2026): every listed company (Investment) and
  // every integrator gets one canonical company page. A directory row joins an existing company when the name is the
  // same without legal-form suffixes or the website host is the same; otherwise it is a new company. Nothing is
  // inferred beyond that: groups and subsidiaries stay separate.
  const tabMeta = new Map(tabs.map((t) => [t.id, t]));
  const byName = new Map();
  const byHost = new Map();
  const remember = (c) => {
    byName.set(companyNameKey(c.name), c);
    for (const n of c.names || []) if (!byName.has(companyNameKey(n))) byName.set(companyNameKey(n), c);
    for (const h of c.hosts || []) if (!byHost.has(h)) byHost.set(h, c);
  };
  for (const c of companies) {
    c.hosts = [...new Set([...(c.robotList || []).map((rb) => companyHost(rb.record.Web)), companyHost(c.entity?.reference_url)].filter(Boolean))];
    c.listings = []; c.integrator = null; c.categories = new Set();
    if (c.robotList.length) c.categories.add('humanoids');
    if (c.as_organisation || c.as_maker) c.categories.add('deployments');
    remember(c);
  }
  const usedSlugs = new Set(companies.map((c) => c.slug));
  const join = (name, url, make, { slugName = name, aliases = [] } = {}) => {
    const h = companyHost(url);
    let c = [name, ...aliases].map((n) => byName.get(companyNameKey(n))).find(Boolean) ?? (h ? byHost.get(h) : null);
    if (!c) {
      c = make();
      c.slug = slugFor(c.id, slugName, registry.companies?.[c.id]?.slugs, usedSlugs);
      usedSlugs.add(c.slug);
      c.path = `/companies/${c.slug}/`;
      Object.assign(c, { names: [name], hosts: h ? [h] : [], robots: [], robotList: [], asMaker: [], asOrg: [], organization_ids: [], roles: {}, listings: [], integrator: null, categories: new Set(), directoryOnly: true });
      companies.push(c);
      remember(c);
    } else if (h && !c.hosts.includes(h)) { c.hosts.push(h); byHost.set(h, c); }
    if (/^https?:\/\//.test(url ?? '')) (c.companyUrls ??= []).push(url);
    return c;
  };
  const stocks = englishRows('stocks', read('data/preview/stocks.json').rows);
  for (const r of stocks) {
    const c = join(r.name, r.url, () => ({ id: `lst_${slugify(r.name)}`, name: r.name }));
    c.listings.push(r);
    c.categories.add('investment');
  }
  // An explicitly recorded engineering partner network can have a sourced company page without a product or case.
  // Only public identity fields are projected; provenance and notes remain private.
  for (const e of entities.values()) {
    if (e.entity_type !== 'engineering_and_manufacturing_partner_network') continue;
    if (!/^org_[a-z0-9_]+$/.test(e.entity_id) || !e.canonical_name || !/^https:\/\//.test(e.reference_url ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(e.reviewed_at ?? '')) throw new Error('Reviewed company identity needs an organisation id, name, source and check date');
    const c = join(e.canonical_name, e.reference_url, () => ({ id: e.entity_id, name: e.canonical_name }));
    c.reviewedCompanyIdentity = true;
    c.entity ??= Object.fromEntries(['canonical_name', 'entity_type', 'reference_url', 'reviewed_at'].map(k => [k, e[k] ?? null]));
  }
  // Components (subscription; product catalogue since 23 Nov 2026): the organisations of the public products, as the
  // reviewed tools/components-makers.json names them (public products only). An organisation joins the company with
  // the same name or website; otherwise it is a company under the name as recorded. Roles are the record's own.
  const cm = componentsModel();
  const makerPath = new Map();
  for (const r of [...cm.products, ...cm.software]) {
    for (const m of cm.makers[r.component_id] ?? []) {
      const h = m.url ? companyHost(m.url) : null;
      const c = join(m.name, m.url, () => ({ id: `cmp_${h ?? slugify(m.name)}`, name: m.name }));
      (c.components ??= []).push({ id: r.component_id, name: r.name, role: m.role, software: cm.software.includes(r) });
      c.categories.add('components');
      makerPath.set(m.name, c);
    }
  }
  // Integrators (24 Nov 2026): every provider of the atlas (data/integrators/atlas.json) gets one company page, its
  // integrator profile. A provider joins the company with the same name (its sheet name or canonical display name) or
  // website. A new page keeps the address its sheet name gave it before (the registry entry whose slug that name
  // gives), even when the website changed (Syntech: now synergytech.es), and shows the canonical display name.
  const integrators = opts.integrators ?? readIntegratorsAtlas();
  const providerCompany = new Map();
  // A maker of Other Robots declared as this same provider keeps its published company id and address.
  const orMakers = opts.makers ?? readMakersConfig(root);
  declaredMakerRoutes(orMakers);
  const makerOfProvider = new Map(orMakers.makers.filter((e) => e.integrator_provider_id).map((e) => [e.integrator_provider_id, e]));
  for (const [id, e] of makerOfProvider) {
    const p = integrators.providers.find((x) => x.id === id);
    if (!p) throw new Error(`${e.company_id}: integrator_provider_id ${id} is not in the Integrators atlas`);
    if (!companyHost(e.url) || companyHost(p.url) !== companyHost(e.url)) throw new Error(`${e.company_id}: ${id} has another website; one organisation needs the same one`);
  }
  for (const p of integrators.providers) {
    const legacy = Object.entries(registry.companies ?? {}).find(([id, v]) => id.startsWith('int_') && v.slugs.includes(slugify(p.name)))?.[0];
    const c = join(p.display_name, p.url, () => ({ id: makerOfProvider.get(p.id)?.company_id ?? legacy ?? `int_${companyHost(p.url) ?? slugify(p.name)}`, name: p.display_name }), { slugName: makerOfProvider.get(p.id)?.slug ?? p.name, aliases: [p.name] });
    // A supplier can acquire a maker profile after its integrator page was published.
    // Preserve the registered integrator key on that same page.
    if (legacy && legacy !== c.id) c.legacyIntegratorId = legacy;
    c.integrator = p;
    c.categories.add('integrators');
    providerCompany.set(p.id, c);
  }
  // Other Robots makers without another company page (Javier, 2 Dec 2026): only the explicit, reviewed entries of
  // tools/other-robots-makers.json, each with its documented manufacturer chain in the published snapshot. An entry
  // that matches an existing company (name, alias, website or slug) stops the build: that provider must point to the
  // existing page instead. Never a humanoid row or an integrator profile.
  if (orMakers.makers.length) {
    const snap = opts.orSnapshot ?? (existsSync(new URL('data/other-robots/atlas.json', root)) ? read('data/other-robots/atlas.json') : null);
    const chain = snap ? makerChainProblems(orMakers, snap) : ['data/other-robots/atlas.json is missing'];
    if (chain.length) throw new Error(`Other Robots makers:\n- ${chain.join('\n- ')}`);
    const modelName = new Map(snap.models.map((m) => [m.model_id, m.name]));
    for (const e of orMakers.makers) {
      const h = companyHost(e.url);
      const clash = [e.name, ...(e.aliases ?? [])].map((n) => byName.get(companyNameKey(n))).find(Boolean) ?? (h ? byHost.get(h) : null) ?? companies.find((c) => c.slug === e.slug || c.id === e.company_id);
      // Reviewed manufacturer identity. The Thorvald case and the maker cite the same Saga Robotics domain.
      const saga = e.provider_id === 'OR-P-SAGA' && e.company_id === 'orm_saga_robotics'
        && e.name === 'Saga Robotics' && e.slug === 'saga-robotics' && clash?.id === 'mfr_saga_robotics'
        && clash.name === e.name && clash.slug === e.slug && clash.as_maker && h === 'sagarobotics.com'
        && companyHost(clash.evidence?.source_url) === h;
      const declared = saga || clash && e.integrator_provider_id && clash.id === e.company_id && clash.slug === e.slug && clash.integrator?.id === e.integrator_provider_id;
      if (clash && !declared) throw new Error(`${e.company_id} (${e.name}) matches the existing company page ${clash.path}; point ${e.provider_id}'s related_page there instead`);
      const prior = registry.companies?.[e.company_id]?.slugs ?? [];
      if (prior.length && prior[prior.length - 1] !== e.slug) throw new Error(`${e.company_id}: slug ${e.slug} differs from its published address ${companyRoute(prior[prior.length - 1])}`);
      const provider = snap.providers.find((p) => p.provider_id === e.provider_id);
      const orMaker = { ...e, models: provider.platforms.map((id) => modelName.get(id)).filter(Boolean) };
      if (saga) {
        if (companyById.has(e.company_id)) throw Error('Conflicting maker page for ' + e.company_id);
        companyById.set(e.company_id, clash);
      }
      if (declared) { clash.categories.add('other-robots'); clash.orMaker = orMaker; continue; }
      const c = {
        id: e.company_id, name: e.name, slug: e.slug, path: companyRoute(e.slug), names: [e.name, ...(e.aliases ?? [])], hosts: h ? [h] : [],
        robots: [], robotList: [], asMaker: [], asOrg: [], organization_ids: [], roles: {}, listings: [], integrator: null,
        categories: new Set(['other-robots']), directoryOnly: true,
        orMaker,
      };
      usedSlugs.add(c.slug);
      companies.push(c);
      remember(c);
    }
  }
  // Exact reviewed company IDs and paths; a new company needs an explicit identity source. Never fuzzy-join claims.
  for (const claim of manufacturing.claims) {
    let c = companies.find((x) => x.id === claim.company_id);
    if (!c) {
      if (!claim.company_id.startsWith('mfg_')) throw new Error(`Unknown manufacturing company ${claim.company_id}`);
      const identity = manufacturing.claims.find((x) => x.company_id === claim.company_id && x.metric === 'identity');
      if (!identity) throw new Error(`Missing manufacturing identity for ${claim.company_id}`);
      const clash = companies.find((x) => x.path === claim.company_path || companyNameKey(x.name) === companyNameKey(claim.company_name) || x.hosts?.includes(companyHost(claim.company_url)));
      if (clash) throw new Error(`Manufacturing identity collides with ${clash.path}`);
      c = join(claim.company_name, claim.company_url, () => ({ id: claim.company_id, name: claim.company_name }), { slugName: claim.company_path.split('/')[2] });
      c.manufacturingIdentity = identity;
    }
    if (c.path !== claim.company_path) throw new Error(`Manufacturing path mismatch for ${claim.company_id}`);
  }
  for (const c of companies) c.categories = CATEGORIES.filter((k) => c.categories.has(k.id)).map((k) => k.id);
  companies.sort((a, b) => a.name.localeCompare(b.name));
  for (const c of companies) if (!companyById.has(c.id)) companyById.set(c.id, c);

  // ---- Other Robots: one page per directory entry, keyed like the backend identity (list and URL), so a renamed
  // entry keeps its address history in the registry.
  const otherTaken = new Set();
  const seenKeys = new Map();
  const otherRobots = read('data/preview/other-robots.json').rows.map((r) => {
    let key = `${r.list}|${r.url ? urlKey(r.url) ?? r.url : `name:${slugify(r.name)}`}`;
    const n = (seenKeys.get(key) ?? 0) + 1;
    seenKeys.set(key, n);
    if (n > 1) key = `${key}#${n}`;
    const slug = slugFor(key, r.name, registry.other_robots?.[key], otherTaken);
    if (RESERVED_SLUGS.includes(slug)) throw new Error(`Other Robots entry ${key}: slug ${slug} is reserved for the section's own pages`);
    otherTaken.add(slug);
    return { key, slug, path: `/other-robots/${slug}/`, name: r.name, url: r.url, description: r.description, list: r.list, row: r._row };
  });
  // Entries that share a name are told apart by their website in titles and descriptions.
  const nameCount = new Map();
  for (const r of otherRobots) nameCount.set(r.name.toLowerCase(), (nameCount.get(r.name.toLowerCase()) ?? 0) + 1);
  for (const r of otherRobots) r.label = nameCount.get(r.name.toLowerCase()) > 1 ? `${r.name} (${hostKey(r.url) ? (urlKey(r.url) ?? r.url) : `row ${r.row}`})` : r.name;
  const directory = (id) => ({ meta: tabMeta.get(id), rows: englishRows(id, read(`data/preview/${id}.json`).rows) });

  // ---- Deployment cases (24 Nov 2026): every case, from the public rows only, linked to robot and company pages through
  // the public relations graph (record id -> catalogue robot, maker, organisation).
  const graphByRecord = new Map(graph.records.map((g) => [g.record_id, g]));
  const cases = publicCases(depPreview.rows);
  const caseLinks = {
    company: (id) => (id ? companyById.get(id)?.path ?? null : null),
    robots: (c) => {
      const seen = new Map();
      for (const id of c.record_ids) {
        const g = graphByRecord.get(id);
        const rb = g && g.robot !== null && g.robot !== undefined ? robotById.get(g.robot) : null;
        if (rb && !seen.has(rb.id)) seen.set(rb.id, { path: rb.path, name: `${rb.name} by ${rb.lab}`, family: g.level === 'family' });
      }
      return [...seen.values()];
    },
  };
  for (const rb of robots) rb.cases = cases.filter((c) => c.record_ids.some((id) => graphByRecord.get(id)?.robot === rb.id));
  for (const c of companies) {
    const ids = new Set([c.id, ...(c.organization_ids || [])]);
    c.cases = cases.filter((k) => k.record_ids.some((id) => { const g = graphByRecord.get(id); return g && (ids.has(g.operator) || ids.has(g.maker)); }));
  }

  const companyByName = (n) => byName.get(companyNameKey(n)) ?? null;
  return { anonymousCustomers, cases, caseLinks, integrators, providerCompany, companyByName, robots, robotById, companies, companyById, otherRobots, directory, stocks, cm, makerPath, snapshot: exported.snapshot, depSnapshot: depPreview.snapshot, depTotal, depPreview: depPreview.rows, totals: projection.totals, aggregates: projection.aggregates, projSnapshot: projection.snapshot, previewSnapshot: read('data/preview/index.json').snapshot };
}

// ---------- layout ----------
// The ten categories, in the confirmed order, on every page.
const nav = (section) => CATEGORIES.map((c) => `<a href="${c.path}"${c.id === section ? ' aria-current="page"' : ''}>${esc(c.label)}${c.access === 'subscription' && !c.open ? '<span class="nav-lock" aria-label=" (subscription)" title="Complete data with the subscription"></span>' : ''}</a>`).join('');
const FONTS = 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wdth,wght@75..100,400..700&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@300..600&display=swap';
function page({ title, description, path, body, type = 'website', noindex = false, refresh = null, section = null, head = '', wide = false, tail = '', lang = 'en', alternates = null }) {
  const url = SITE + path;
  // Include research articles even when noindex. Account and confirmation
  // screens, error notices and automatic redirects are not content pages.
  const search = !refresh && !['/404.html', '/community/', '/news/check-your-inbox/', '/news/confirm/', DV_REQUEST_PATH_ES].includes(path);
  if (search) head = contentSearchHead + '\n' + head;
  if (body.includes('class="ev-')) head += `<link rel="stylesheet" href="/assets/deployment-graphics.css?v=${assetVersion('assets/deployment-graphics.css')}">\n`;
  if (body.includes('class="fr-')) head += `<link rel="stylesheet" href="/assets/deployment-studies.css?v=${assetVersion('assets/deployment-studies.css')}">\n`;
  if (body.includes('class="ev-study fr-study pt-study"') || body.includes('id="pilot-reviews"')) head += `<link rel="stylesheet" href="/assets/deployment-pilots.css?v=${assetVersion('assets/deployment-pilots.css')}">\n`;
  // BreadcrumbList only where the page shows a breadcrumb, read back from that breadcrumb (tools/structured-data.mjs).
  const trail = visibleCrumbs(body);
  if (trail) head += `${jsonLdScript(breadcrumbList(trail))}\n`;
  const html = `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
${alternates ? Object.entries(alternates).map(([l, p]) => `<link rel="alternate" hreflang="${esc(l)}" href="${esc(SITE + p)}">\n`).join('') : ''}${noindex ? '<meta name="robots" content="noindex">\n' : ''}${refresh ? `<meta http-equiv="refresh" content="0; url=${esc(refresh)}">\n` : ''}<meta name="theme-color" content="#0B0C0E">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="whyhumanoid">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${SOCIAL_IMAGE_OG}
${SOCIAL_IMAGE_TWITTER}
${BRAND_HEAD}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="/assets/pages.css?v=${CSS_VERSION}">
${head}</head>
<body>
<header class="top"><div class="site-primary"><a class="brand" href="/">${renderBrandMark()}Why Humanoid?</a><button class="cat-toggle" id="cat-toggle" type="button" aria-expanded="false" aria-controls="cat-menu" hidden>Categories<span class="chev" aria-hidden="true"></span></button><nav class="cats" id="cat-menu" aria-label="Categories"><a href="/humanoids/">Humanoids</a></nav></div>${renderServiceNav(serviceForPath(path))}</header>
${search ? catalogueSearch({ lang }) + '\n' : ''}<main${wide ? ' class="wide"' : ''}>
${body}
</main>${tail}
<script src="/assets/nav.js?v=${assetVersion('assets/nav.js')}" defer></script>
${section ? "<script>(function(){var a=document.querySelector('nav.cats [aria-current]');if(a&&a.parentNode.scrollWidth>a.parentNode.clientWidth)a.parentNode.scrollLeft=a.offsetLeft-a.parentNode.offsetLeft-16;})();</script>" : ''}
<footer class="foot"><nav class="rf-directory" aria-label="All categories">${nav(section)}</nav>${renderSiteFooterNav()}<nav class="more" aria-label="More"><a href="/companies/">Companies</a><a href="/reports/deployment-records/">Deployment records</a><a href="/planner/">Planner</a><a href="/reports/">Reports</a><a href="/app/">Your account</a><a href="/privacy/">Privacy</a></nav><p>whyhumanoid by Integrarobot. Public values as recorded in the database, with their sources. Data snapshot and method on <a href="/">whyhumanoid.com</a>.</p></footer>
${ANALYTICS}
</body>
</html>
`;
  return lang === 'es' ? spanishChrome(html, path) : html;
}
// Spanish pages (diversification, 17 Dec 2026): the shared header and footer labels in Spanish. The catalogue and the
// other sections stay in English and say so; only the labels of these routes change, never the rest of the site.
const ES_CHROME = [
  ['<nav class="crumbs" aria-label="Breadcrumb">', '<nav class="crumbs" aria-label="Ruta de navegación">'],
  ['>Categories<span class="chev"', '>Categorías<span class="chev"'],
  ['aria-label="Categories">', 'aria-label="Categorías del catálogo (en inglés)" lang="en">'],
  ['aria-label="Subscriber area"', 'aria-label="Área de clientes"'],
  [/<a href="\/reports\/"( aria-current="page")?>Reports<\/a>(?=\s*<a class="session-link")/, '<a href="/reports/"$1 hreflang="en">Informes</a>'],
  ['<a class="session-link" href="/app/">Sign in</a><button type="button" class="session-exit" hidden>Sign out</button>', '<a class="session-link" href="/app/#reports" hreflang="en">Entrar</a><button type="button" class="session-exit" hidden>Salir</button>'],
  ['aria-label="Site"><a href="/about/">About</a><a href="/answers/">Answers</a><a href="/contact/">Contact</a>', 'aria-label="Sitio (en inglés)" lang="en"><a href="/about/" lang="es">Quiénes somos</a><a href="/answers/" lang="es">Respuestas</a><a href="/contact/" lang="es">Contacto</a>'],
  ['<a href="/agents/">For agents</a><a href="/method/">Method</a>', '<a href="/agents/" lang="es">Para agentes</a><a href="/method/" lang="es">Método</a>'],
  ['<nav class="more" aria-label="More"><a href="/companies/">Companies</a><a href="/reports/deployment-records/">Deployment records</a><a href="/planner/">Planner</a><a href="/reports/">Reports</a><a href="/app/">Your account</a><a href="/privacy/">Privacy</a></nav>', `<nav class="more" aria-label="Más"><a href="/companies/">Empresas</a><a href="/reports/deployment-records/">Registros de despliegues</a><a href="/planner/">Planner</a><a href="/reports/">Informes</a>${DV_GATES.spanishForm ? '<a href="/es/diversificacion-industrial/solicitud/">Solicitar estudio</a>' : '<a href="/app/" hreflang="en">Tu cuenta</a>'}<a href="/privacy/">Privacidad</a></nav>`],
  ['<p>whyhumanoid by Integrarobot. Public values as recorded in the database, with their sources. Data snapshot and method on <a href="/">whyhumanoid.com</a>.</p>', '<p>whyhumanoid, de Integrarobot. El catálogo y el resto de secciones están en inglés: valores públicos tal como constan en la base de datos, con sus fuentes. Instantánea de datos y método en <a href="/" hreflang="en">whyhumanoid.com</a>.</p>'],
];
function spanishChrome(html, path) {
  let out = html;
  for (const [en, es] of ES_CHROME) {
    if (!(en instanceof RegExp ? en.test(out) : out.includes(en))) throw new Error(`Spanish page chrome: shared label not found, update ES_CHROME: ${String(en).slice(0, 80)}`);
    out = out.replace(en, es);
  }
  // Keep the account link separate. Only the commercial footer link follows the study.
  const target = path.startsWith(deploymentPaths.es) ? spanishOrder : DV_SPANISH_ORDER;
  if (DV_GATES.spanishForm) out = out.replace(`href="${DV_REQUEST_PATH_ES}">Solicitar estudio`, `href="${target}">Solicitar estudio`);
  return out;
}
const kv = (pairs) => `<dl class="kv">${pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
// Links the integrator views need, from the page model.
const integratorLinks = (model) => {
  const cases = new Set(model.cases.map((k) => casePath(k)));
  return {
    companyPath: (id) => model.providerCompany.get(id)?.path ?? null,
    casePath: (slug) => (cases.has(`/deployments/${slug}/`) ? `/deployments/${slug}/` : null),
    robotPath: (id) => model.robotById.get(id)?.path ?? null,
    makerPath: (name) => model.companyByName(name)?.path ?? null,
  };
};
export const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([href, label]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`)).join(' <span aria-hidden="true">/</span> ')}</nav>`;

const price = () => PLAN.display;
// Records are claims from named sources with a status as recorded; the page says so wherever it counts them.
const RECORDS_NOTE = '<p class="key">Each deployment record is a claim from a named source, with its status as recorded: In operation, Pilot or trial, Announced (planned or agreed, not evidence of work) or Unconfirmed (claimed by a vendor or unresolved). Counting records is not independent verification. Every case is listed below with its public summary and sources; sites, task descriptions, timelines, metrics, claims and evidence relations are available in the full public record.</p>';
const statusText = (st) => STATUS_KEYS_ORDER.filter((k) => st[k]).map((k) => `${st[k]} ${STATUS_LABEL[k].toLowerCase()}`).join(', ');
const STATUS_KEYS_ORDER = ['op', 'pilot', 'ann', 'unc'];
const yearsText = (y) => (y ? (y[0] === y[1] ? String(y[0]) : `${y[0]} to ${y[1]}`) : 'not recorded');
// One selected record per robot and company (approved split, phase 2), with the fields the projection allows.
// A record linked to its catalogue robot only by the model line (match_level 'family', 16 Dec 2026) says so on the card:
// its source does not identify this catalogue version, so nothing on the card is to be read as that version's.
function evidenceHtml(e, { robotPage = false } = {}) {
  if (!e) return '';
  const line = e.match_level === 'family';
  const lineNote = line ? `<p class="key">This record names the model line only. Its source does not identify the version, so it is not evidence about ${robotPage ? 'this catalogue version' : 'a specific catalogue version'}.</p>\n` : '';
  const facts = [nz(e.verification_status) ? esc(reporterLabel(e) ?? human(e.verification_status)) : '', `${ext(e.source_url, `${e.source_publisher || 'Source'} ↗`)}${nz(e.publication_date) ? `, published ${esc(e.publication_date)}` : ''}`].filter(Boolean);
  return `<section><h2>Selected evidence</h2><article class="dep"><header><p><b>${esc(e.organization_name || 'Organisation not recorded')}</b> <span class="dim">· robot as recorded: ${esc(e.robot_recorded || 'not recorded')}${line ? ' (model line, version not identified)' : ''}${nz(e.country) ? ` · ${esc(e.country)}` : ''}</span></p></header><ul><li><span class="st ${e.status}">${STATUS_LABEL[e.status]}</span><p class="facts">${facts.join(' · ')}</p></li></ul></article>
${lineNote}<p class="key">One record chosen by a fixed rule (<a href="/method/">method</a>): the most advanced status as recorded, then a primary source, then customer confirmation, then the latest publication. It is one claim as recorded, not verification.</p></section>`;
}

// A summary of the projection (counts and counterparts only) and its table of counterparts.
function summaryHtml(sum, model, { head, otherLabel }) {
  if (!sum) return '';
  const rows = sum.counterparts.map((x) => {
    const c = x.company ? model.companyById.get(x.company) : null;
    const rb = x.robot !== null && x.robot !== undefined ? model.robotById.get(x.robot) : null;
    return `<tr><td>${c ? `<a href="${c.path}">${esc(x.name)}</a>` : esc(x.name || 'Not recorded')}</td><td>${esc(x.robot_recorded || 'Not recorded')}${rb ? `<br><a href="${rb.path}">${esc(rb.name)} by ${esc(rb.lab)}</a>${x.level === 'family' ? ' <span class="dim">(model line, not this version)</span>' : ''}` : ''}</td><td>${x.records}</td><td>${esc(statusText(x.status))}</td><td>${esc(yearsText(x.years))}</td></tr>`;
  }).join('');
  return `<p>${head} Status as recorded: ${esc(statusText(sum.status))}. Sectors: ${esc(sum.sectors.map(human).join(', ') || 'not recorded')}. Deployment countries: ${esc(sum.site_countries.join(', ') || 'not recorded')}. Years: ${esc(yearsText(sum.years))}.</p>
<div class="scroll"><table><thead><tr><th scope="col">${esc(otherLabel)}</th><th scope="col">Robot as recorded</th><th scope="col">Records</th><th scope="col">Status as recorded</th><th scope="col">Years</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// ---------- robot page ----------
const SPEC_FIELDS = [
  ['Height (cm)', 'Height (cm)'], ['Weight (kg)', 'Weight (kg)'], ['Payload or carry (kg)', 'Payload/carry (kg)'], ['Runtime (hours)', 'Power (hours)'],
  ['Walking speed (km/h)', 'Walk (km/h)'], ['Running speed (km/h)', 'Run (km/h)'], ['Unveiled', 'Release'], ['Platform and mobility', 'Platform / mobility'],
  ['Degrees of freedom and grippers', 'DoF / grippers'], ['Sensors and compute', 'Sensors / compute'], ['Battery and charging', 'Battery / charging'],
  ['Software', 'Software'], ['Voice', 'Voice'], ['Clothed', 'Clothed?'], ['Autonomy and supervision', 'Autonomy / supervision'],
];
const MARKET_FIELDS = [['Price and availability', 'Price / availability'], ['B2B clients', 'B2B Client']];
const COMPANY_FIELDS = [['Company country', 'Country'], ['Listing', 'Stock'], ['Valuation', 'Valuation'], ['Rounds', 'Rounds'], ['Investors', 'Investors'], ['Careers', 'Careers']];
// Funding values recorded as a bare number (old market-data snapshots: no currency, no date) are not shown as amounts.
export const BARE_AMOUNT = /^[\s\d.,~+-]+$/;
export const BARE_AMOUNT_TEXT = 'Amount recorded without currency or date: not shown';
const fundingValue = (v) => (nz(v) && BARE_AMOUNT.test(String(v)) && /\d/.test(String(v)) ? `<span class="na">${BARE_AMOUNT_TEXT}</span>` : text(v));
const LINK_FIELDS = [['Website', 'Web'], ['X', 'X'], ['LinkedIn', 'Linkedin'], ['YouTube', 'Youtube']];

function robotSummary(rb) {
  const r = rb.record;
  const parts = [`${robotDisplayName(rb.name)} is a humanoid robot by ${rb.lab}${known(r.Country) ? ` (${r.Country})` : ''}.`];
  if (known(r['Platform / mobility'])) parts.push(`Platform: ${r['Platform / mobility']}.`);
  // Only plain numbers go into the summary sentence; every value, as recorded, is in Key facts.
  const nums = [['height', 'Height (cm)', 'cm'], ['weight', 'Weight (kg)', 'kg']]
    .filter(([, f]) => /^~?\d+(\.\d+)?$/.test(String(r[f] ?? '').trim())).map(([l, f, u]) => `${l} ${String(r[f]).trim()} ${u}`);
  if (nums.length) parts.push(`Recorded ${list(nums)}.`);
  if (known(r['Price / availability'])) parts.push(`Price and availability: ${r['Price / availability']}.`);
  return parts.join(' ');
}

// Heading block of a robot page. With a reviewed image (tools/robot-presentation.json) it is a two-column head: text
// and the maker's order link on one side, the full-body cutout on the other (one column on phones).
// Internal hardware (Javier, 1 Dec 2026): published Robot Hardware Facts (data/robots/hardware-facts.json) and the robot's
// documented Components relations, in one section on every robot page.
let hardwareFactsCache;
const hardwareFacts = () => (hardwareFactsCache ??= existsSync(new URL('data/robots/hardware-facts.json', root)) ? read('data/robots/hardware-facts.json').facts : []);
export const robotFacts = (id) => hardwareFacts().filter((f) => f.robot_model_id === Number(id));
function robotHardwareHtml(rb, model) {
  const publicIds = new Set(model.cm.products.map((p) => p.component_id));
  return renderRobotHardware(robotFacts(rb.id), { hasRadar: !!technicalRadarOf(rb, model), componentsHtml: robotComponentsList(model.cm, rb.id), componentPath: (id) => (publicIds.has(id) ? `/components/${id.toLowerCase()}/` : null) });
}
// Development history (Javier, 7 Dec 2026): published Robot History (data/robots/history.json), by robot page path.
let robotHistoryCache;
const robotHistorySnapshot = () => (robotHistoryCache ??= existsSync(new URL('data/robots/history.json', root)) ? read('data/robots/history.json') : { robots: [], exported_at: null });
export const robotHistory = (rb) => robotHistorySnapshot().robots.find((h) => h.robot_path === rb.path) ?? null;
const robotHistoryHead = () => `<link rel="stylesheet" href="/assets/robot-history.css?v=${assetVersion('assets/robot-history.css')}">\n`;
const hardwareHead = () => `<link rel="stylesheet" href="/assets/robot-hardware.css?v=${assetVersion('assets/robot-hardware.css')}">\n`;
// Technical radar (22 Dec 2026): reviewed deployment-first checks (data/robots/technical-radar.json, optional), validated
// against the existing robot page paths. Without the file, or for robots without a profile, pages render as before.
let technicalRadarCache;
const technicalRadar = (model) => (technicalRadarCache ??= existsSync(new URL('data/robots/technical-radar.json', root))
  ? validateTechnicalRadar(read('data/robots/technical-radar.json'), { knownPaths: new Set(model.robots.map((rb) => rb.path)), today: new Date().toISOString().slice(0, 10) }).profiles
  : []);
const technicalRadarOf = (rb, model) => technicalRadar(model).find((p) => p.path === rb.path) ?? null;

// Regulations and CE (Javier, 22 Dec 2026): tools/regulations.mjs over data/regulations/ce-register.json and
// frameworks.json. A record reaches a robot page only by its exact page path or catalogue id; every humanoid page has
// the section, with or without a record. Without the files, the section says no review is recorded.
const regulationsCache = new WeakMap();
export const regulationsFor = (model) => {
  if (!regulationsCache.has(model)) regulationsCache.set(model, regulationsModel({
    register: existsSync(new URL(REG_REGISTER, root)) ? read(REG_REGISTER) : [],
    frameworks: existsSync(new URL(REG_FRAMEWORKS, root)) ? read(REG_FRAMEWORKS) : [],
    knownPaths: new Set(model.robots.map((rb) => rb.path)),
    idToPath: new Map(model.robots.map((rb) => [String(rb.id), rb.path])),
  }));
  return regulationsCache.get(model);
};
const regulationsHead = () => `<link rel="stylesheet" href="/assets/regulations.css?v=${assetVersion('assets/regulations.css')}">\n`;
function robotRegulationsHtml(rb, model) {
  const reg = regulationsFor(model);
  return renderRobotRegulations({ rec: recordFor(reg, rb.path), name: robotDisplayName(rb.name), platform: platformOf(rb.record['Platform / mobility']), refs: reg.refs });
}
function regulationsPage(model) {
  const v = renderRegulationsPage(regulationsFor(model));
  return page({ title: `${v.title} · whyhumanoid`, description: v.description, path: REG_PATH, head: regulationsHead(),
    body: `${crumbs([['/', 'whyhumanoid'], [null, 'Regulations and CE']])}\n<article class="entity reg-page">\n${v.html}\n</article>`,
    tail: `\n<script src="/assets/regulations.js?v=${assetVersion('assets/regulations.js')}" defer></script>` });
}

// Maker and provider routes (Javier, 1 Dec 2026): tools/robot-routes.mjs over validated inputs only.
let routeInputsCache;
const routesOf = (rb, model) => (rb.routes ??= robotRoutes({
  id: rb.id, displayName: robotDisplayName(rb.name), lab: rb.lab, record: rb.record,
  maker: rb.maker ? { name: rb.maker.name, path: rb.maker.path } : null, makerCompany: rb.maker ?? null,
  checked: rb.facet.chk.date, uncertain: !known(rb.record.Robot) || classificationOf(rb)?.kind === 'uncertain',
}, routeInputsCache ??= routeInputs(), { providerCompany: (id) => model.providerCompany.get(id) ?? null, companyByName: model.companyByName, known }));
export const allRobotRoutes = (model = publicModel()) => model.robots.map((rb) => routesOf(rb, model));
const routesHead = () => `<link rel="stylesheet" href="/assets/robot-routes.css?v=${assetVersion('assets/robot-routes.css')}">\n`;
let listingsByRobot;
const marketplaceListings = (id) => (listingsByRobot ??= marketplaceListingsByRobot((routeInputsCache ??= routeInputs()).links)).get(id) ?? [];
function robotHead(rb, m, summary, routes, listings) {
  const p = rb.present;
  const by = m ? `<a href="${m.path}">${esc(rb.lab)}</a>` : esc(rb.lab);
  const cls = classificationOf(rb);
  const text = `<p class="kicker">${cls ? `${esc(cls.label)} · listed in the Humanoids catalogue` : 'Humanoid robot'} · catalogue record ${rb.id}</p>${cls ? `\n<p class="note"><b>${esc(cls.label)}.</b> Its own record says so: ${cls.excerpts.map((e) => `${esc(e.field)}: “${esc(e.text)}”`).join('; ')}. It stays in the catalogue and at this address while its place in the workbook is reviewed; ${cls.kind === 'software' ? 'it is not counted as a humanoid robot' : 'it is not counted as a confirmed humanoid robot model'}.</p>` : ''}
<h2 class="robot-title">${esc(robotDisplayName(rb.name))} <em>by ${by}</em></h2>
<p class="lede">${esc(summary)}</p>${renderRouteHero(routes)}`;
  if (!p?.image) return text;
  const im = p.image;
  return `<div class="robot-head"><div class="robot-head-text">${text}</div>
<figure class="robot-figure"><picture><source type="image/webp" srcset="${esc(im.src)}"><img src="${esc(im.fallback ?? im.src)}" width="${im.width}" height="${im.height}" alt="${esc(im.alt)}" decoding="async" fetchpriority="high"></picture><figcaption>${esc(im.credit)}</figcaption></figure></div>`;
}
// An outbound link to the maker's own order page: no purchase or payment happens on Why Humanoid?.

function robotPage(rb, model) {
  const p = robotIndex(model).robots.find(x=>x.id===rb.id);
  const r = rb.record, chk = rb.facet.chk, m = rb.maker;
  const summary = robotSummary(rb);
  const routes = routesOf(rb, model);
  const listings = marketplaceListings(rb.id);
  const purchases = renderPurchaseOptions(listings);
  const radar = technicalRadarOf(rb, model);
  const links = LINK_FIELDS.filter(([, f]) => /^https?:\/\//.test(r[f] ?? '')).map(([l, f]) => ext(r[f], `${l} ↗`));
  const sources = chk.urls.map((u) => `<li>${ext(u, u)}</li>`).join('');
  const sourceNotes = (chk.notes ?? []).map((note) => `<li>${esc(note)}</li>`).join('');
  const body = `${crumbs([['/', 'whyhumanoid'], ['/humanoids/', 'Humanoids'], [null, robotDisplayName(rb.name)]])}
<article class="entity robot-profile">
${profileIntro(rb,p,(rb.path === NEO_ROBOT ? '<p class="order"><a class="rt-btn rt-btn-strong" href="/neo/">NEO at home · Track the rollout →</a> <a href="/neo/#buyer">Check price and refund terms</a></p>' : '') + `${listings.length ? `<p class="order"><a class="rt-btn rt-btn-strong purchase-shortcut" href="#where-to-buy">${purchaseShortcutLabel(listings)} <span aria-hidden="true">↓</span></a></p>\n` : ''}`,renderCeEvidenceLine(recordFor(regulationsFor(model), rb.path)))}
${rb.path === NEO_ROBOT ? neoTeaser() : ''}${renderFieldCases(p)}${Number(rb.id) === 58 ? `
<section id="stuttgart-demo"><h2>What did 4NE1 demonstrate in Stuttgart?</h2>
<p>At the Founders Forum in Leinfelden-Echterdingen, NEURA reports that 4NE1 Gen 4 and MAiRA palletised goods together. The company did not break down their individual contributions or report a cycle time. In a separate demonstration, MiPA prepared shopping baskets for click-and-collect orders.</p>
<p>NEURA plans to open its training centre on the Bosch Power Tools campus in spring 2027. Companies will be able to keep skills for their own use or license them to others. The demonstrations do not establish production use at Bosch or a completed licensing deal.</p>
<p class="key"><a href="https://neura-robotics.com/neura-gym-stuttgart-physical-ai-training/">NEURA Robotics · 17 December 2026 ↗</a></p></section>` : ''}
${profileAfter(rb,p)}
${robotRegulationsHtml(rb, model)}
${robotHead(rb, m, summary, routes, listings)}
${robotJump(rb, listings, radar)}
${rb.path===optimusPath?optimusGuide():''}${robotDecision(rb, model, listings)}
${known(r['Buyer checks']) ? `<p class="note"><b>Before comparing:</b> ${text(r['Buyer checks'])}</p>` : ''}
${Number(rb.id) === 6 ? `${digitField(rb, model)}\n` : rb.cases.length ? `${humanoidField(rb, model)}\n` : ''}<section id="key-facts"><h2>Key facts</h2>${kv(SPEC_FIELDS.map(([l, f]) => [f === 'Payload/carry (kg)' ? 'Payload / carry claim (conditions unclassified)' : f === 'Power (hours)' ? 'Runtime claim (conditions unclassified)' : l, text(r[f])]))}<p class="key">Imported specification claims remain pending attribute-level audit unless the structured evidence below identifies the relevant value, source and conditions.</p></section>
${renderVerificationProfile(rb, verificationView(rb), VERIFICATION_ARCHIVES)}
${renderRobotHistory(robotHistory(rb))}<section id="market"><h2>Market</h2>${kv(MARKET_FIELDS.map(([l, f]) => [l, text(r[f])]))}</section>
${renderRobotRoutes(routes)}
${purchases ? `${purchases}\n` : ''}<section id="company"><h2>Company</h2>${kv([['Maker', m ? `<a href="${m.path}">${esc(rb.lab)}</a>` : esc(rb.lab)], ...COMPANY_FIELDS.map(([l, f]) => [l, f === 'Valuation' ? fundingValue(r[f]) : text(r[f])])])}${links.length ? `<p class="links">${links.join(' ')}</p>` : ''}</section>
<section id="deployment-records"><h2>Deployment records</h2>${rb.summary ? summaryHtml(rb.summary, model, { head: `${rb.summary.records} deployment record${rb.summary.records === 1 ? '' : 's'} in the database ${rb.summary.records === 1 ? 'names' : 'name'} ${rb.summary.model_line_only ? 'the model line of this robot, not necessarily this version' : 'this robot or its model line'}.`, otherLabel: 'Organisation' }) + RECORDS_NOTE : '<p>No deployment record in the database names this robot or its model line. The database records only deployments with a public source reviewed by Integrarobot, so this is not evidence that the robot has no deployments.</p>'}</section>
${radar ? renderTechnicalRadarSection(radar, esc) : ''}${evidenceHtml(rb.summary?.evidence, { robotPage: true })}
${casesHtml(rb.cases, model.caseLinks, { heading: 'Deployment cases that name this robot' })}
${renderNamedBy(model.integrators.providers.filter((p) => p.links.robots.some((x) => x.id === rb.id)), model.integrators, { ...integratorLinks(model), heading: 'Directory providers that name this robot', intro: `Providers in the Integrators category whose platform cell names ${rb.name}.` })}${rb.path==='/humanoids/unitree-g1-138/'?`<section class="card" id="measured-benchmark"><h2>Measured benchmark evidence</h2><p>Fraunhofer IPA reports tests on a G1 EDU-4 delivered in May 2025, firmware 1.04 and Dex3-1 hands: up to 169 minutes standing still and 109 minutes with mixed standing and walking; collision force exceeded 500 N. These are configuration-specific reported measurements, not generic G1 specifications, an exact force measurement or a safety certification. Repetition counts are not disclosed.</p><p><a href="/benchmarks/results/fraunhofer-humanoid/">Measured results, conditions and primary source</a> · <a href="/benchmarks/#evidence-expansion">Physical AI evidence explorer</a></p></section>`:''}${robotHardwareHtml(rb, model)}${robotModelExplorerHtml(explorerData(), rb.path, rb.lab)}${robotSafetyHtml(safetySnapshot(), rb.path)}${rb.cases.length ? `<p class="cta"><a href="${APP}#robot/${rb.id}">The detail of every case (sites, task descriptions, timelines, metrics, claims and evidence) is free →</a></p>` : ''}
<section id="sources-checks"><h2>Sources and checks</h2><p class="dim">A later source note can cover a single field. Other checks keep their original scope.</p>${kv([['Initial review', text(chk.date)], ['Latest dated source note', text(chk.latestNote)], ['Checks recorded', chk.statements.length ? esc(chk.statements.join('; ')) : '<span class="na">Not recorded</span>'], ['Model identity', text(r['Model checked'])]])}${sourceNotes ? `<h3>Source updates and scope</h3><ul class="sources">${sourceNotes}</ul>` : ''}${sources ? `<ul class="sources">${sources}</ul>` : '<p class="na">No linked sources.</p>'}</section>
${RELATED_ANSWERS[rb.id] ? `<p class="key">Related answer: <a href="${RELATED_ANSWERS[rb.id][0]}">${esc(RELATED_ANSWERS[rb.id][1])}</a></p>\n` : ''}${renderCitation(robotCitation(rb, model), { id: 'cite', heading: 'Cite this robot page' })}
<p class="meta">Values as recorded in the free Humanoids catalogue, data as of ${esc(String(model.snapshot).slice(0, 10))}. Also on the <a href="/#${esc(rb.slug)}">catalogue page</a>.</p>
</article>`;
  const markdown = robotMarkdownPath(rb);
  return page({ title: `${robotDisplayName(rb.name)} by ${rb.lab}: specifications and sources · whyhumanoid`, description: clip(`${summary} Specifications, sources and deployment cases.`), path: rb.path, body, type: 'article', section: 'humanoids', head: `<link rel="stylesheet" href="/assets/robot-first.css?v=${assetVersion('assets/robot-first.css')}"><link rel="stylesheet" href="/assets/field-cases.css?v=${assetVersion('assets/field-cases.css')}"><script src="/assets/field-cases.js?v=${assetVersion('assets/field-cases.js')}" defer></script><link rel="alternate" type="text/markdown" href="${esc(markdown)}">\n${robotHistory(rb) ? `<link rel="alternate" type="application/json" href="${esc(historyJsonPath(rb.path))}" title="Development history">\n${robotHistoryHead()}` : ''}${verificationHead()}${humanoidsHead()}${routesHead()}${regulationsHead()}${hardwareHead()}${robotSafetyHtml(safetySnapshot(), rb.path) ? safetyHead() : ''}${radar ? technicalRadarHead(assetVersion) : ''}${citationHead()}${rb.path===optimusPath?profileHead(assetVersion):''}`, tail: `${verificationTail()}${humanoidsTail()}${citationTail()}` });
}
// The profile's jump list (anchors that exist on every profile, plus the optional ones this robot has).
function robotJump(rb, listings, radar = null) {
  return renderProfileJump([['decide', 'Overview'], ['key-facts', 'Key facts'], ['verification', 'Evidence'], ...(robotHistory(rb) ? [['history', 'History']] : []), ['market', 'Market'], ['routes', 'Maker and providers'], ...(listings.length ? [['where-to-buy', 'Where to buy']] : []), ['company', 'Company'], ['deployment-records', 'Deployments'], ['regulations', 'Regulations'], ...(radar ? [['technical-radar', 'Technical radar']] : []), ['hardware', 'Hardware'], ['sources-checks', 'Sources']]);
}
function robotDecision(rb, model, listings) {
  const d = humanoidCard(rb), r = rb.record;
  return renderDecisionPanel({ ...d, id: rb.id, modelChecked: r['Model checked'], listings: listings.length > 0, snapshot: String(model.snapshot).slice(0, 10),
    specsStatements: rb.facet.chk.statements ?? [], cases: rb.cases.length, markdown: robotMarkdownPath(rb), hasHistory: Boolean(robotHistory(rb)), historyJson: robotHistory(rb) ? historyJsonPath(rb.path) : null,
    kindLabel: classificationOf(rb)?.label ?? '' });
}
// Copyable citation of a robot page (tools/citation-view.mjs): the page as a whole, with the catalogue snapshot (export
// date), initial review and scoped notes kept apart from the reader's retrieval date.
const citationHead = () => `<link rel="stylesheet" href="/assets/citation.css?v=${assetVersion('assets/citation.css')}">\n`;
const citationTail = () => `\n<script src="/assets/citation.js?v=${assetVersion('assets/citation.js')}" defer></script>`;
const RELATED_ANSWERS = { 138: ['/answers/can-the-unitree-g1-be-programmed/', 'Can the Unitree G1 be programmed?'] };
function robotCitation(rb, model) {
  const { date, latestNote } = rb.facet.chk;
  const scope = latestNote && latestNote !== date ? 'Latest dated source note ' + latestNote + ' (may cover one field). ' : '';
  return { site: SITE, path: rb.path, title: `${robotDisplayName(rb.name)} by ${rb.lab}: specifications and sources`, scope: 'page', record: `Humanoids catalogue record ${rb.id}`,
    snapshots: [{ label: 'Humanoids catalogue', date: String(model.snapshot).slice(0, 10), meaning: 'snapshot exported' }],
    checked: rb.facet.chk.date ? { label: 'Initial record review', date: String(rb.facet.chk.date).slice(0, 10) } : null,
    note: scope + 'A page citation: values on the page come from the sources it links and were not all independently verified; cite those sources for specific facts. The URL loads the current page, not an archived copy.' };
}

// ---------- answers (Javier, 7 Dec 2026) ----------
// Five source-linked answers from the public snapshots (tools/answers-model.mjs, tools/answers-review.json). One model
// renders the pages, the Markdown copies and data/answers/answers.json. A stale excerpt or reference stops the build.
let answersCache = null;
export function answerInputs(model) {
  const robots = model.robots.map((rb) => ({ id: rb.id, path: rb.path, name: robotDisplayName(rb.name), lab: rb.lab, recordName: rb.record.Robot, record: rb.record, flagged: Boolean(classificationOf(rb)), checks: { date: rb.facet.chk.date ? String(rb.facet.chk.date).slice(0, 10) : null, urls: rb.facet.chk.urls } }));
  const offers = readOffersAtlas();
  return {
    catalogue: { snapshot: model.snapshot }, robots, robotIds: new Set(robots.filter((r) => !r.flagged).map((r) => r.id)),
    deployments: { snapshot: model.depSnapshot, rows: model.depPreview }, cases: model.cases, casePath, graphRecords: previewGraph().graph.records, companyPath: model.caseLinks.company,
    links: read('data/robots/commercial-links.json'), offers, offerIndex: offersIndexOf(offers), offerPath: offerPathOf,
    integrators: model.integrators, providerPath: (id) => model.providerCompany.get(id)?.path ?? null,
    software: read('data/software/atlas.json'), softwarePath: (id) => `/software/${id}/`,
    verification: VERIFICATION, hardwareFacts: hardwareFacts(),
  };
}
export function answers(model) {
  if (answersCache) return answersCache;
  const m = answersModel(answerInputs(model), read('tools/answers-review.json'));
  if (m.problems.length) throw new Error(`Answers (tools/answers-review.json): ${m.problems.slice(0, 10).join('; ')}${m.problems.length > 10 ? ` and ${m.problems.length - 10} more` : ''}`);
  return (answersCache = m);
}
function answerPages(model) {
  const m = answers(model);
  const head = `<link rel="stylesheet" href="/assets/answers.css?v=${assetVersion('assets/answers.css')}">\n${citationHead()}`;
  const out = [[`${ANSWERS_PATH.slice(1)}index.html`, page({ title: 'Answers: source-linked questions about humanoid robots · whyhumanoid', description: 'Short answers to buyer questions about humanoid robots, derived from the public catalogue with filters, dates, gaps and original sources.', path: ANSWERS_PATH, head: `<link rel="stylesheet" href="/assets/answers.css?v=${assetVersion('assets/answers.css')}">\n`, body: `${crumbs([['/', 'whyhumanoid'], [null, 'Answers']])}\n${renderAnswersIndex(m)}` })]];
  for (const a of m.answers) {
    out.push([`${a.path.slice(1)}index.html`, page({ title: answerTitle(a), description: clip(a.description), path: a.path, type: 'article', wide: true, head: `<link rel="alternate" type="text/markdown" href="${esc(a.markdown)}">\n${head}`, tail: citationTail(),
      body: `${crumbs([['/', 'whyhumanoid'], [ANSWERS_PATH, 'Answers'], [null, a.question]])}\n${renderAnswerBody(a, m, SITE)}` })]);
    out.push([a.markdown.slice(1), renderAnswerMarkdown(a, m, SITE)]);
  }
  out.push([ANSWERS_JSON, `${JSON.stringify(answersProjection(m, SITE), null, 1)}\n`]);
  return out;
}

function publicRobotMarkdown(rb, model) {
  const r = rb.record;
  return renderRobotMarkdown({
    site: SITE,
    robot: rb,
    classification: classificationOf(rb),
    snapshot: String(model.snapshot).slice(0, 10),
    checks: rb.facet.chk,
    buyerChecks: known(r['Buyer checks']) ? r['Buyer checks'] : '',
    sections: [
      ['Specifications', SPEC_FIELDS.map(([label, field]) => [label, r[field]])],
      ['Market', MARKET_FIELDS.map(([label, field]) => [label, r[field]])],
      ['Company', COMPANY_FIELDS.map(([label, field]) => [label, field === 'Valuation' && BARE_AMOUNT.test(String(r[field] ?? '')) && /\d/.test(String(r[field])) ? BARE_AMOUNT_TEXT : r[field]])],
    ],
    links: LINK_FIELDS.map(([label, field]) => [label, r[field]]),
    cases: rb.cases.map((c) => [c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || c.slug, casePath(c)]),
  }) + '\n' + renderVerificationMarkdown(verificationView(rb)) + (robotHistory(rb) ? `\n${robotHistoryMarkdown(robotHistory(rb), { site: SITE })}` : '');
}

// ---------- company page ----------
// Reuse the company's public records across categories. Preserve differing robot values and provider qualifiers.
export function companyFacts(c) {
  const out = [];
  for (const [l, f] of COMPANY_FIELDS) {
    // A listed company's page leaves out a bare-number valuation: its market data comes from the provider widgets.
    const bare = (v) => f === 'Valuation' && BARE_AMOUNT.test(String(v)) && /\d/.test(String(v));
    const vals = c.robotList.map((rb) => [rb, rb.record[f]]).filter(([, v]) => known(v) && !(c.listings?.length && bare(v)));
    const distinct = [...new Set(vals.map(([, v]) => v))];
    if (!vals.length) continue;
    const show = (v) => (f === 'Valuation' ? fundingValue(v) : text(v));
    out.push([l, distinct.length === 1 ? show(distinct[0]) : vals.map(([rb, v]) => `${show(v)} <span class="dim">(row for ${esc(rb.name)})</span>`).join('<br>')]);
  }
  const listings = c.listings ?? [];
  const countries = [...new Set(listings.map((l) => l.country).filter(known))];
  if (!out.some(([label]) => label === 'Company country') && !c.countries?.length && countries.length) out.push(['Company country', esc(countries.join('; '))]);
  if (listings.length) {
    out.push(['Stock listing', listings.filter((l) => known(l.ticker) || known(l.exchange)).map((l) => esc([l.ticker, l.exchange].filter(known).join(' · '))).join('<br>')]);
    const segments = [...new Set(listings.map((l) => DESK_INDEX.byKey.get(l.gf_symbol)?.segment).filter(known))];
    if (segments.length) out.push(['Business segment', esc(segments.join('; '))]);
  }
  if (c.integrator) {
    for (const [label, field] of [['Provider roles as stated', 'roles'], ['Location as stated', 'evidenced_location'], ['Stated service coverage', 'service_coverage']]) {
      const value = c.integrator.fields[field];
      if (known(value) && !c.integrator.unknown?.includes(field)) out.push([label, `${text(value)} <a href="#integrator">Profile and limitations ↓</a>`]);
    }
  }
  if (c.components?.length) {
    const roles = [...new Set(c.components.map((r) => r.role).filter(known))];
    out.push(['Component catalogue', `<a href="#components">${c.components.length} linked product${c.components.length === 1 ? '' : 's'}</a>${roles.length ? ` · roles as recorded: ${esc(roles.join('; '))}` : ''}`]);
  }
  if (c.orMaker?.models.length) out.push(['Other robot models', esc(c.orMaker.models.join('; '))]);
  if (nvidiaCompany(c)) out.push(...nvidiaKeyFacts());
  if (c.reviewedCompanyIdentity) out.push(['Company role as stated', `${esc(human(c.entity.entity_type))} · <a href="${esc(c.entity.reference_url)}">Company source ↗</a>`], ['Source checked', esc(c.entity.reviewed_at)]);
  return out.filter(([, value]) => nz(value));
}
function companySummary(c) {
  const parts = [];
  if (c.reviewedCompanyIdentity) parts.push(`${c.name} is recorded as an engineering and manufacturing partner network, as described by its company source.`);
  if (c.manufacturingIdentity) parts.push(`${c.name} presents ${c.manufacturingIdentity.models}. Its manufacturing claims and their source limits are documented below.`);
  // A record whose model is not confirmed is described as planned, never as a robot the company makes.
  const planned = c.robotList.filter(plannedRobot), confirmed = c.robotList.filter((rb) => !planned.includes(rb));
  if (planned.length) parts.push(`${c.name} is linked to ${list(planned.map((rb) => rb.name))} in the Why Humanoid? catalogue, a planned platform whose model is not confirmed.`);
  if (confirmed.length) {
    const country = [...new Set(confirmed.map((rb) => rb.record.Country).filter(known))];
    parts.push(`${c.name} makes ${list(confirmed.map((rb) => rb.name))}, ${confirmed.length === 1 ? 'a humanoid robot' : 'humanoid robots'} in the Why Humanoid? catalogue${country.length ? `; company country as recorded: ${country.join(', ')}` : ''}.`);
  }
  const o = c.as_organisation, m = c.as_maker;
  if (o) {
    const roles = Object.keys(c.roles || {}).filter((k) => k !== 'maker').map((k) => (ROLE[k] || human(k)).toLowerCase());
    parts.push(`${c.name}${c.countries?.length ? ` (${c.countries.join(', ')})` : ''} appears as ${list(roles.length ? roles : ['organisation'])} in ${o.records} deployment record${o.records === 1 ? '' : 's'}; status as recorded: ${statusText(o.status)}.`);
  }
  if (m) parts.push(`${m.records} deployment record${m.records === 1 ? '' : 's'} name ${c.name} as the maker; status as recorded: ${statusText(m.status)}.`);
  for (const l of c.listings || []) parts.push(`${c.name} is listed${nz(l.ticker) ? ` as ${l.ticker}` : ''}${nz(l.exchange) ? ` on ${l.exchange}` : ''}${nz(l.country) ? ` (${l.country})` : ''}.`);
  if (c.integrator) {
    const st = { humanoid: 'a humanoid-specific provider', exception: 'a requested specialist exception, not counted as a humanoid provider', unconfirmed: 'a record whose humanoid scope is unconfirmed', general: 'a general robotics provider with no humanoid scope established' }[c.integrator.status];
    parts.push(`${c.name} is in the Integrators category as ${st}: ${c.integrator.fields.roles.toLowerCase()}.`);
  }
  // A long product list is counted by role here and read in full, grouped by family, in the Components section.
  const past = (c.components ?? []).filter((r) => !r.software && productRole(r.role).past);
  if (past.length && past.length === c.components.length) {
    const why = past[0].role.match(/\((.*)\)/)?.[1];
    parts.push(`${c.name} is recorded as the former maker of ${list(past.map((r) => r.name))} in the Components category${why ? `: ${why}` : ''}.`);
  } else if (c.components?.length > 3) {
    const byRole = [...new Set(c.components.map((r) => r.role))].map((role) => [role, c.components.filter((r) => r.role === role).length]);
    parts.push(`${c.name} is recorded for ${c.components.length} products in the Components category: ${byRole.map(([role, n]) => `${n} as ${role.toLowerCase()}`).join(', ')}.`);
  } else if (c.components?.length) parts.push(`${c.name} is recorded for ${c.components.map((r) => `${r.name} (${r.role.toLowerCase()})`).join(', ')} in the Components category.`);
  if (c.orMaker?.models.length) parts.push(`${c.name} makes ${list(c.orMaker.models)}, ${c.orMaker.models.length === 1 ? 'a robot model' : 'robot models'} listed in Other Robots.`);
  if (!parts.length) parts.push(`${c.name} is in the Why Humanoid? database.`);
  return parts.join(' ');
}
// Never publish an empty summary or definition list, including companies without a humanoid catalogue row.
export const keyFacts = (pairs, links) => (pairs.length || links.length ? `<section><h2>Key facts</h2>${pairs.length ? kv(pairs) : ''}${links.length ? `<p class="links">${links.join(' ')}</p>` : ''}</section>` : '');
// A family-level demonstration, separate from both deployment evidence and product specifications.
// One reviewed source for the company page section and the company search document: the published catalogue note and
// video, nothing added. No robot version is attributed (the note says Kepler did not identify it) and no deployment or
// customer site is linked; null when either the note or the video is absent.
const KEPLER_ASSEMBLY_ANCHOR = 'assembly-demonstration';
// Bounded search aliases (English and Spanish) for the 8-second assembly step the note reports.
const KEPLER_ASSEMBLY_ALIASES = ['cycle time', 'tiempo de ciclo'];
export function keplerAssemblyEvidence(c) {
  if (c?.path !== '/companies/kepler/') return null;
  const family = (c.robotList ?? []).find(rb => rb.record?.id === 215);
  const note = family?.record?.Software?.split('\n').find(line => line.startsWith('Bumblebee family demonstration (17 December 2026).'));
  const video = family?.facet?.chk?.urls?.find(url => url.includes('activity-7539259030532370432-'));
  if (!note || !video) return null;
  return {
    title: 'Kepler’s assembly demonstration with GPT-6.3 Astra',
    note,
    video_url: video,
    section: `${c.path}#${KEPLER_ASSEMBLY_ANCHOR}`,
    site_note: 'No customer site was identified.',
  };
}
function keplerAssembly(c) {
  const e = keplerAssemblyEvidence(c);
  if (!e) return '';
  return `<section id="${KEPLER_ASSEMBLY_ANCHOR}"><h2>${esc(e.title)}</h2>
<p>${esc(e.note)}</p>
<p class="meta">${ext(e.video_url, 'Watch the Kepler Robotics demonstration ↗')} · ${esc(e.site_note)}</p></section>`;
}

// Roles, products and countries of every company, once per model (tools/company-roles.mjs).
const directories = new WeakMap();
const plannedRobot = (rb) => ['uncertain', 'software'].includes(classificationOf(rb)?.kind);
export function companyDirectory(model) {
  if (!directories.has(model)) {
    const or = orModel(model);
    directories.set(model, directoryModel(model, {
      otherModels: (path) => or?.makerModelsOf(path) ?? [],
      plannedRobot,
    }));
  }
  return directories.get(model);
}

function companyPage(c, model, study=null) {
  const fold=(title,text,id)=>study?disclose(title,text,id):'';
  const endFold=study?'</details>':'';
  const entry = companyDirectory(model).byPath.get(c.path);
  const componentMaker = hasRole(entry.roles, 'component_maker') ? (entry.former ? 'former component maker' : 'component maker') : null;
  const humanoidMaker = c.robotList.length > entry.planned.length;
  const summary = teslaCompany(c) ? loadTeslaRobotics().summary : nvidiaCompany(c) ? loadNvidiaRobotics().summary : companySummary(c);
  const manufacturingHtml = renderManufacturing(c, readManufacturing(), { maker: c.robotList.length > 0 || Boolean(c.orMaker) });
  // Other Robots models of this maker (reviewed provider association, tools/other-robots-view.mjs), apart from humanoids.
  const makerModels = renderMakerModels(orModel(model), c.path, { humanoids: c.robotList.length > 0 });
  const makerModelCount = orModel(model)?.makerModelsOf(c.path).length ?? 0;
  const news = model.news?.byCompany.get(c.path) ?? [];
  const facts = companyFacts(c);
  const reviewedSoftware = c.path === '/companies/unitree/' && softwareAtlasExists()
    ? readSoftwareAtlas().profiles.find((profile) => profile.id === 'unitree-robotskills')
    : null;
  const link = (f) => [...new Set(c.robotList.map((rb) => rb.record[f]).filter((u) => /^https?:\/\//.test(u ?? '')))];
  const websites = [...new Set([...link('Web'), ...(c.listings ?? []).map(l => l.url), c.integrator?.url, c.orMaker?.url, c.manufacturingIdentity?.company_url].filter((u) => /^https?:\/\//.test(u ?? '')))];
  const resource = !websites.length ? c.companyUrls?.[0] : null;
  const links = [...LINK_FIELDS.filter(([, f]) => f !== 'Web').flatMap(([l, f]) => link(f).map((u) => ext(u, `${l} ↗`))), ...websites.map((u) => ext(u, 'Website ↗')), ...(resource ? [ext(resource, new URL(resource).pathname === '/' ? 'Website ↗' : 'Company resource ↗')] : [])];
  // Robots in its records, from the projection: each with its statuses as recorded, never as robots "in use".
  const used = (c.as_organisation?.counterparts ?? []).filter((x) => x.robot !== null && x.robot !== undefined && model.robotById.get(x.robot));
  const e = c.entity;
  const sources = [...new Set([
    ...(c.companyUrls ?? []),
    ...readManufacturing().claims.filter((f) => f.company_id === c.id && f.company_path === c.path).map((f) => f.source_url),
    ...c.robotList.flatMap((rb) => rb.facet.chk.urls),
    ...[...c.asOrg, ...c.asMaker].map((r) => firstUrl(r.source_url)).filter(Boolean),
    ...(e?.reference_url ? [e.reference_url] : []),
    ...(c.evidence?.source_url ? [c.evidence.source_url] : []),
    ...(c.integrator?.sources ?? []),
    ...(c.orMaker ? [c.orMaker.source_url] : []),
    ...(c.listings || []).flatMap((l) => [l.source, ...String(l.etf_sources ?? '').split(/[\s|,;]+/)].filter((u) => /^https?:\/\//.test(u ?? ''))),
  ])];
  const roles = Object.entries(c.roles || {}).map(([k, n]) => `${ROLE[k] || human(k)} (${n} record${n === 1 ? '' : 's'})`);
  // A listed company whose chart TradingView offers shows it beside its identity and key facts (stacked under the
  // intro on narrow screens), once; Market data then points to it. Without a chart, Market data keeps the state.
  const top = (c.listings || []).find((l) => chartOffered(DESK_INDEX.byKey.get(l.gf_symbol)));
  const body = `${crumbs([['/', 'whyhumanoid'], ['/companies/', 'Companies'], [null, c.name]])}
<article class="entity${study?' cs-profile':''}">
${study?`<div class="ir cs-shell">${study.nav}</div>`:''}<div class="co-head${top ? ' with-chart' : ''}"><div class="co-id"${study?' id="company-content" tabindex="-1"':''}>
<p class="kicker">Company${humanoidMaker ? ' · humanoid robot maker' : c.robotList.length ? ' · planned robot, not confirmed' : ''}${makerModels ? ' · other robots' : ''}${c.listings?.length ? ' · listed' : ''}${c.integrator ? ' · integrator' : ''}${componentMaker ? ` · ${componentMaker}` : c.components?.length ? ' · components' : ''}</p>
<h1>${esc(c.name)}</h1>
${c.categories?.length ? `<p class="meta">In ${c.categories.map((id) => { const k = CATEGORIES_BY_ID.get(id); return `<a href="${k.path}">${esc(k.label)}</a>`; }).join(' · ')}</p>` : ''}
<p class="lede">${esc(study?.lead||summary)}</p>
${c.path === '/companies/1x/' ? neoTeaser() : ''}${study?coverageLinks(study,c)+companyRoutes(study):c.path==='/companies/teradyne/'?universalLink('investment','Universal Robots and MiR · Explore Teradyne’s Robotics segment')+'\n':''}${c.components?.length ? `<p class="co-news-jump"><a href="#components">Components: ${c.components.length}</a></p>` : ''}${companyNewsJump(news)}${makerModelsJump(makerModelCount)}${c.robotList.length || c.orMaker || c.manufacturingIdentity ? '<p><a href="#manufacturing">Manufacturing capacity ↓</a></p>' : ''}</div>${top ? renderCompanyChart(top, DESK_INDEX.byKey.get(top.gf_symbol)) : ''}${study?.cover??''}<div class="co-facts">${fold('Company facts','Identity, records and links','company-facts')}${study?.lead?`<p>${esc(summary)}</p>`:''}
${keyFacts([
    ...(c.robotList.length ? [[humanoidMaker ? 'Robots in the catalogue' : 'Planned robot, not confirmed', c.robotList.map((rb) => `<a href="${rb.path}">${esc(rb.name)}</a>`).join('<br>')]] : []),
    ...(used.length ? [['Catalogue robots in its records', used.map((x) => { const rb = model.robotById.get(x.robot); return `<a href="${rb.path}">${esc(rb.name)} by ${esc(rb.lab)}</a> <span class="dim">${esc(statusText(x.status))}${x.level === 'family' ? ' · the records name its model line, not this version' : ''}</span>`; }).join('<br>')]] : []),
    ...(roles.length ? [['Roles in the records', esc(roles.join('; '))]] : []),
    ...(c.countries?.length && !c.robotList.length ? [['Country as recorded', esc(c.countries.join(', '))]] : []),
    ...facts,
    ...(reviewedSoftware ? [['Reviewed software', `<a href="${profilePath(reviewedSoftware.id)}">${esc(reviewedSoftware.name)}</a>`]] : []),
    ...(e ? [['Identity record', `${esc(e.canonical_name || c.name)}${nz(e.entity_type) ? ` · ${esc(human(e.entity_type))}` : ''}${nz(e.reviewed_at) ? ` · reviewed ${esc(e.reviewed_at)}` : ''}`]] : []),
  ], [...links, ...(sources.length ? ['<a href="#company-sources">Sources ↓</a>'] : [])])}
${endFold}</div></div>
${study?.article??''}${renderRoles(entry)}
${keplerAssembly(c)}${teslaCompany(c) ? fold('Tesla robotics map','Development, training, hardware and the original source notes')+renderTeslaRobotics()+endFold : ''}${nvidiaCompany(c) ? renderNvidiaRobotics(model) : ''}${manufacturingHtml ? `${manufacturingHtml}\n` : ''}${renderCompanyNews(c, news)}
${c.listings?.length ? fold('Stock market and investment','Listing, market data, investment theses and fund holdings') : ''}${(c.listings || []).map((l) => { const x = DESK_INDEX.byKey.get(l.gf_symbol); return `<section><h2>Listing</h2>${kv([
    ['Ticker', text(l.ticker)], ['Exchange', text(l.exchange)], ['Country as recorded', text(l.country)],
    ...(x?.segment ? [['Segment as recorded', esc(x.segment)]] : []),
    ...[['ETF membership', 'etf_membership'], ['ETF membership as of', 'etf_as_of'], ['Verified', 'verified_at']].filter(([, f]) => nz(l[f])).map(([k, f]) => [k, shown(l, f)]),
    ...(x?.description ? [['Business description (our research, translated)', esc(x.description)]] : nz(l.description) ? [['Business description', shown(l, 'description')]] : []),
    ...(nz(l.url) ? [['Website', ext(l.url)]] : []),
  ])}<p class="key">From the Investment category (listed companies, snapshot ${esc(String(model.previewSnapshot).slice(0, 10))}). The business description is our research note, translated into English; the theses below are publishers' opinions; deployment records are claims from public sources, with those sources.</p></section>
${x ? `${renderListingResearch(l, x, DESK_INDEX.thesesOf(l.gf_symbol), { apiOrigin: API_ORIGIN, snapshot: model.previewSnapshot, chartAtTop: l === top, exposure: EXPOSURE_INDEX.of(l.gf_symbol).length, etf: etfProfileKey(l.gf_symbol) })}\n${renderTheses(l.name, DESK_INDEX.thesesOf(l.gf_symbol), DESK)}` : ''}`; }).join('\n')}
${exposureSection(c)}${etfSection(c)}${c.listings?.some((l) => l.gf_symbol === 'NASDAQ:AGLT') ? renderAgilityThesisSample() + '\n' : ''}${c.listings?.length ? `<p class="cta"><a href="/investment/#investment-thesis">Explore the investment thesis example</a></p>\n` : ''}${c.listings?.length ? endFold : ''}${renderCompanyComponents(entry, model.cm, componentsCore())}
${c.integrator ? renderIntegratorProfile(c.integrator, model.integrators, { ...integratorLinks(model), assessmentHtml: renderProfileAssessment(assessmentsCache ??= readAssessments(), c.integrator.id) }) : ''}${renderNamedBy(model.integrators.providers.filter((p) => p.links.makers.some((m) => model.companyByName(m) === c)), model.integrators, { ...integratorLinks(model), heading: 'Integrators that name its robots', intro: `Providers in the Integrators category whose platform cell names ${c.name} robots.` })}
${c.robotList.length ? `<section id="robots"><h2>Robots</h2><ul class="cards">${c.robotList.map((rb) => `<li><a href="${rb.path}"><b>${esc(rb.name)}</b></a><span>${esc(robotSummary(rb))}</span></li>`).join('')}</ul></section>` : ''}${makerModels ? `\n${makerModels}` : ''}
<section id="deployment-records"><h2>Deployment records</h2>${study?evidenceBoundary(study):''}${c.directoryOnly ? '<p>No deployment record is linked to this company page. Records are linked to a company by the organisation identifier in our research or by the maker\'s name as recorded, so a record that names it differently is not linked here.</p>' : c.as_organisation || c.as_maker ? `${c.as_organisation ? summaryHtml(c.as_organisation, model, { head: `As organisation: ${c.as_organisation.records} record${c.as_organisation.records === 1 ? '' : 's'}.`, otherLabel: 'Maker' }) : ''}${c.as_maker ? summaryHtml(c.as_maker, model, { head: `As maker: ${c.as_maker.records} record${c.as_maker.records === 1 ? '' : 's'}.`, otherLabel: 'Organisation' }) : ''}${RECORDS_NOTE}` : '<p>No deployment record in the database names this company. The database records only deployments with a public source reviewed by Integrarobot, so this is not evidence that it has none.</p>'}</section>
${evidenceHtml(c.evidence)}
${casesHtml(c.cases ?? [], model.caseLinks, { heading: 'Deployment cases that name this company' })}
${companySafetyHtml(safetySnapshot(), c.path)}${c.cases?.length ? `<p class="cta"><a href="${APP}#company/${encodeURIComponent(c.id)}">The detail of every case (sites, task descriptions, timelines, metrics, claims and evidence) is free →</a></p>` : ''}
${fold('Company sources','Original links in the catalogue')}<section id="company-sources"><h2>Sources</h2>${sources.length ? `<ul class="sources">${sources.map((u) => `<li>${ext(u, u)}</li>`).join('')}</ul>` : '<p class="na">No linked sources.</p>'}</section>
${endFold}<p class="meta">Only what the public data say: the free Humanoids catalogue (snapshot ${esc(model.snapshot)}), the public summary of every deployment case (snapshot ${esc(model.projSnapshot)}), the public identity register and the free Investment and Integrators categories${c.integrator ? ` (Integrators snapshot ${esc(String(model.integrators.snapshot ?? '').slice(0, 10))})` : ''}.${readManufacturing().claims.some((f) => f.company_id === c.id && f.company_path === c.path) ? ' Manufacturing evidence is separately sourced and dated above.' : teslaCompany(c) ? ' The Tesla robotics research map is separately sourced and dated above.' : nvidiaCompany(c) ? ' The NVIDIA robotics research map is separately sourced and dated above.' : ' No corporate data is added.'}</p>
</article>`;
  return page({ head: `${c.components?.length ? companyComponentsHead(assetVersion, entry, model.cm) : ''}${(nvidiaCompany(c) || teslaCompany(c)) ? `<link rel="stylesheet" href="/assets/nvidia-robotics.css?v=${assetVersion('assets/nvidia-robotics.css')}">` : ''}${manufacturingHtml ? manufacturingHead() : ''}${news.length ? `<link rel="stylesheet" href="/assets/editorial.css?v=${assetVersion('assets/editorial.css')}">\n<link rel="stylesheet" href="/assets/company-news.css?v=${assetVersion('assets/company-news.css')}">\n` : ''}${c.integrator ? `<link rel="stylesheet" href="/assets/integrators.css?v=${assetVersion('assets/integrators.css')}">\n` : ''}${c.listings?.length ? investmentHead() : ''}${c.listings?.some((l) => Object.hasOwn(ETF_PROFILES.profile_weights, l.gf_symbol)) ? etfHead() : ''}${companySafetyHtml(safetySnapshot(), c.path) ? safetyHead() : ''}${makerModels ? orHead() : ''}${study?.head??''}`, tail: (c.listings?.length ? investmentTail(true) : '')+(study?.tail??''), title: study ? study.profile.title+' · whyhumanoid' : nvidiaCompany(c) ? 'NVIDIA in robotics: hardware, models, simulation and evidence · whyhumanoid' : `${c.name}: ${c.robotList.length && !humanoidMaker ? 'planned robot, facts and sources' : c.robotList.length ? (makerModels ? 'humanoid and other robots, facts and sources' : 'humanoid robots, facts and sources') : makerModels ? 'robots, facts and sources' : c.integrator ? 'integrator profile, services and sources' : componentMaker ? `${componentMaker}, products and sources` : c.directoryOnly ? 'company facts and sources' : 'robot deployment records'} · whyhumanoid`, description: study ? clip(study.profile.description) : clip(`${summary}${makerModelCount ? ` Also lists ${makerModelCount} other robot model${makerModelCount === 1 ? '' : 's'} from Other Robots.` : ''} Public facts and sources.`), path: c.path, body, wide: Boolean(study), type: 'article' });
}

// ---------- index pages, redirects, sitemap, 404 ----------
function companiesIndex(model) {
  const W = componentsCore();
  const dir = companyDirectory(model);
  const claimed = new Set(readManufacturing().claims.map((x) => x.company_path));
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Companies']])}${renderCompanyDirectory(dir, directoryData(dir, W), {
    cm: model.cm, W,
    otherIntegrators: (orModel(model)?.providers ?? []).filter((p) => p.roles.includes('integrator') && !p.existing_integrator_url),
    newsCells: (c) => directoryNewsCells(c, model.news?.byCompany.get(c.path)),
    productionCell: (c) => (claimed.has(c.path) ? manufacturingSummary(c) : ''),
  })}${renderManufacturingCoverage()}${nvidiaResearchFeature()}${teslaResearchFeature()}`;
  return page({
    title: 'Companies: robot makers, component makers and integrators · whyhumanoid', description: directoryDescription(dir), path: '/companies/', body, wide: true,
    head: `${manufacturingHead()}<link rel="stylesheet" href="/assets/nvidia-robotics.css?v=${assetVersion('assets/nvidia-robotics.css')}">\n<link rel="stylesheet" href="/assets/companies.css?v=${assetVersion('assets/companies.css')}">\n`,
    tail: `\n<script src="/assets/companies-core.js?v=${assetVersion('assets/companies-core.js')}" defer></script>\n<script src="/assets/companies.js?v=${assetVersion('assets/companies.js')}" defer></script>`,
  });
}
function redirectPage(to, label) {
  const body = `<h1>This page has moved</h1><p class="lede">The page for ${esc(label)} is now at <a href="${to}">${esc(SITE + to)}</a>.</p>`;
  return page({ title: `Moved: ${label} · whyhumanoid`, description: `The page for ${label} has moved.`, path: to, body, noindex: true, refresh: to });
}
function gonePage(path, kind) {
  const index = kind === 'robot' ? ['/humanoids/', 'humanoid robots'] : kind === 'other robot' ? ['/other-robots/', 'other robots'] : kind === 'report' ? ['/research/', 'research reports'] : kind === 'deployment case' ? ['/deployments/', 'deployment cases'] : kind === 'software profile' ? ['/software/', 'Software entries'] : kind === 'wiki article' ? ['/wiki/', 'Wiki articles'] : kind === 'benchmark profile' ? ['/benchmarks/', 'benchmarks'] : kind === 'safety page' ? ['/deployments/', 'deployment cases'] : kind === 'commercial offer' ? ['/offers/', 'commercial offers'] : ['/companies/', 'companies'];
  const body = `<h1>No longer in the public catalogue</h1><p class="lede">This ${kind} page is no longer published. See all <a href="${index[0]}">${index[1]}</a>.</p>`;
  return page({ title: `Not in the public catalogue · whyhumanoid`, description: `This ${kind} is no longer in the public catalogue.`, path, body, noindex: true });
}
function movedRobotPage(mv, path) {
  const r = mv.record;
  const body = `${crumbs([['/', 'whyhumanoid'], ['/humanoids/', 'Humanoids'], [null, r.Robot]])}
<article class="entity">
<p class="kicker">Reclassified as ${esc(mv.to.label)} · historical Humanoids record</p>
<h1>${esc(r.Robot)} <em>by ${esc(r.Lab)}</em></h1>
<p class="note"><b>Reclassified as ${esc(mv.to.label)}:</b> this entry is now listed in <a href="${esc(mv.to.path)}">${esc(mv.to.label)}</a> as “${esc(mv.to.name)}”. It is not counted as a humanoid robot. This page is kept at its address as a historical record, with its last public values in the Humanoids catalogue.</p>
<section><h2>Last values in the Humanoids catalogue</h2>${kv(Object.keys(r).filter((f) => !['id', 'sheet_row'].includes(f) && known(r[f])).map((f) => [f, text(r[f])]))}</section>
</article>`;
  return page({ title: `${r.Robot} (moved to ${mv.to.label}) · whyhumanoid`, description: clip(`${r.Robot} by ${r.Lab} is no longer in the Humanoids catalogue: it is now listed in ${mv.to.label} as ${mv.to.name}.`), path, body, type: 'article', section: 'humanoids', noindex: true });
}
function notFound() {
  const body = `<h1>Page not found</h1><p class="lede">See the categories: ${CATEGORIES.map((c) => `<a href="${c.path}">${esc(c.label)}</a>`).join(', ')}; all <a href="/companies/">companies</a>; or the <a href="/">home page</a>.</p>
<script>
// A robot address with an unknown or old name but a known catalogue id goes to the current page.
(function () {
  var m = location.pathname.match(/^\\/(?:robots|humanoids)\\/[a-z0-9-]*?-?(\\d+)\\/?$/);
  if (!m) return;
  fetch('/data/pages.json').then(function (r) { return r.json(); }).then(function (p) { var to = p.robots && p.robots[m[1]]; if (to && to !== location.pathname) location.replace(to); }).catch(function () {});
})();
</script>`;
  return page({ title: 'Page not found · whyhumanoid', description: 'Page not found.', path: '/404.html', body, noindex: true });
}
// ---------- category pages (access matrix, 23 Nov 2026) ----------
// One directly loadable page per confirmed category, in the HTML itself. Free categories list every public entry;
// Deployments and Components show their public preview and say what the subscription adds. Gaps in the master
// workbook are stated, never filled.
const accessBadge = (c) => (c.access === 'subscription' && !c.open ? '<span class="badge sub">Subscription</span>' : '<span class="badge">Free</span>');
const subscriptionCta = (what) => `<p class="cta"><a href="/subscribe/">${esc(what)} comes with the data subscription, ${esc(price())} billed annually${LIVE_SALES_OPEN ? '' : ' (new subscriptions open soon)'} →</a></p>`;
function palletisingReportSamples() {
  const sampleLink = (edition, label) => {
    const file = `assets/palletising-report-${edition}.pdf`;
    return `<a href="/${file}?v=${assetVersion(file)}">${label} (PDF)</a>`;
  };
  return `<div class="report-samples" role="group" aria-labelledby="report-samples-title">
<p id="report-samples-title"><strong>Palletising sample reports</strong></p>
<p>Compare two 20-page PDFs based on the same fictional case.</p>
<ul>
<li>${sampleLink('executive', 'Executive sample')} · decision, investment and impact.</li>
<li>${sampleLink('technical', 'Technical sample')} · site conditions, integration and pilot acceptance.</li>
</ul>
</div>`;
}
function serviceHtml(id, { showSamples = false } = {}) {
  const sv = SERVICES.find((x) => x.id === id);
  if (!sv) return '';
  const planner = sv.delivery ? `<p>${esc(sv.delivery)} <a href="/deployment-planner/">How the Deployment Planner works</a>. Start by describing your context and tasks there, free.</p><div class="report-method"><p><b>Same AGENTE method as the Planner.</b> We apply all six stages to your case and deliver the findings in your report and populated plan.</p>${renderAgenteOverview()}</div>` : '';
  const samples = showSamples && sv.id === 'humanoid-adoption-assessment' ? palletisingReportSamples() : sv.id === 'component-manufacturing-study' ? diversificationCampaignLinks() : '';
  // Industrial diversification package (revision 3, draft): EUR 1,000 and seven days; no link to the USD checkout.
  if (sv.id === 'component-manufacturing-study') return `<aside class="service" id="report-${esc(sv.id)}" aria-label="Custom company report"><p class="kicker">Custom company report</p><h3>${esc(sv.name)}</h3><p>${esc(sv.summary)}</p>${samples}<p class="key"><b>${esc(DV_PRICE.display.en)} per company, ${esc(DV_PRICE.tax.en)} · one-off payment · no subscription required. We email the questionnaire and invoice you for payment by bank transfer once we receive your answers. ${esc(DV_DELIVERY.en)}</b></p><p class="cta"><a href="${DV_PATHS.en}">See the package and ten case studies →</a></p></aside>`;
  return `<aside class="service" id="report-${esc(sv.id)}" aria-label="Custom company report"><p class="kicker">Custom company report${REPORTS_LIVE_OPEN ? '' : ' · not available to order yet'}</p><h3>${esc(sv.name)}</h3><p>${esc(sv.summary)}</p>${planner}${sv.delivery ? campaignLinks() : ''}${samples}<p class="key"><b>${esc(PUBLIC_REPORT_TERMS)}</b> ${sv.delivery ? '' : esc(REPORT_LIMITS)}</p>${REPORTS_LIVE_OPEN ? `<p class="cta"><a href="${sv.delivery ? deploymentPaths.en : '/reports/'}">Order this report →</a></p>` : '<p class="key">Not available to order yet: ordering opens once the payment and questionnaire flow has been tested end to end.</p>'}</aside>`;
}
// evolution: false leaves the section's evolution chart out, for a page that places it itself (Deployments, after its
// story). Every other caller keeps the chart right after the header.
function categoryHead(c, model, extra = '', aside = '', { evolution = true, summary = c.summary } = {}) {
  return `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity">
${aside ? '<div class="deployment-intro"><div>' : ''}<p class="kicker">Category ${CATEGORIES.indexOf(c) + 1} of ${CATEGORIES.length}${accessBadge(c)}</p>
<h1>${esc(c.label)}</h1>
<p class="lede">${esc(summary)}</p>
${c.gap ? `<p class="gap"><b>Coverage:</b> ${esc(c.gap)}</p>` : ''}${extra}${aside ? `</div>${aside}</div>` : ''}${evolution && EVOLUTION.has(c.id) ? `\n${renderEvolutionSection(EVOLUTION.get(c.id))}` : ''}`;
}
// Evolution charts (Javier, 24 Nov 2026): the large chart of each of the seven sections, first after the page header,
// from data/evolution/charts.json (tools/export-evolution.mjs). The same chart model feeds the home carousel.
// Investment research desk (26 Nov 2026): data/investment/desk.json (tools/export-investment.mjs).
const DESK = readDesk();
const DESK_INDEX = deskIndex(DESK);
// Documented Humanoid Exposure (Javier, 3 Dec 2026): the reviewed reading of data/investment/humanoid-exposure.json,
// one section per profiled security (tools/humanoid-exposure-view.mjs). A security whose company page is not at the
// slug the reading gives fails the build, and so does a reviewed security left without its section.
const EXPOSURE = readExposure();
{ const p = exposureProblems(EXPOSURE); if (p.length) throw new Error(`Documented Humanoid Exposure: ${p.join('; ')}`); }
const EXPOSURE_INDEX = exposureIndex(EXPOSURE);
const EXPOSURE_RENDERED = new Set();
function exposureSection(c) {
  return (c.listings || []).map((l) => {
    const path = EXPOSURE_INDEX.path(l.gf_symbol);
    if (!path) return '';
    if (path !== c.path) throw new Error(`Documented Humanoid Exposure: ${l.gf_symbol} is reviewed for ${path}, but its company page is ${c.path}`);
    EXPOSURE_RENDERED.add(l.gf_symbol);
    return `${renderHumanoidExposure(EXPOSURE, l.gf_symbol)}\n`;
  }).join('');
}
// Humanoid Funding Tracker (3 Dec 2026): data/investment/funding-events.json (tools/funding-tracker.mjs), on
// /investment/#funding-history (tools/funding-tracker-view.mjs). Invalid data stops the build; each issuer's company and
// catalogue page and every related path must be a current page of this build (checked once every page is built).
const FUNDING = readFunding();
{ const p = fundingProblems(FUNDING); if (p.length) throw new Error(`Humanoid Funding Tracker: ${p.join('; ')}`); }
function fundingPathProblems(files) {
  const page = (p) => p === '/' || files.has(`${p.slice(1)}index.html`);
  const paths = [...Object.values(FUNDING.issuers).flatMap((i) => [i.company_path, i.catalogue_path]).filter(Boolean), ...FUNDING.events.flatMap((e) => e.related_paths)];
  return [...new Set(paths)].filter((p) => !page(p)).map((p) => `${p} is not a current page of this build`);
}
// ETF Holdings & Overlap (3 Dec 2026): data/investment/etf-overlap.json (tools/etf-overlap.mjs), on
// /investment/#etf-comparator and, for each exact security in its profile weights, on that security's company profile
// (#etf-holdings, tools/etf-overlap-view.mjs). Invalid data stops the build, and so does a weighted security left
// without its section or a company page holding two of them.
const ETF = readEtf();
{ const p = etfRepositoryProblems(ETF); if (p.length) throw new Error(`ETF Holdings & Overlap: ${p.join('; ')}`); }
// Four funds (schema 2, tools/etf-overlap-schema2.mjs): once data/investment/etf-overlap/index.json lists a snapshot,
// the comparator and the profiles show the newest one, and the two-fund snapshot above becomes the dated archive page
// /investment/etf-overlap/<its as_of>/, never mixed into the four-fund cross. Until then nothing changes. The browser
// check can point ETF_OVERLAP_DIR at a fixture directory for an in-memory build; the site is never written from one.
const ETF4 = readActiveEtf2();
// The published cut is checked for its bytes and schema only: a later catalogue edit never stops the build. Its profile
// links and badges follow today's catalogue instead (liveProfileKeys): a key no longer in the desk, or whose recorded
// ISIN is now another, shows the security by its own label and gets no profile badge.
if (ETF4) { const p = etf2RepositoryProblems(ETF4, { live: false }); if (p.length) throw new Error(`ETF Holdings & Overlap (four funds): ${p.join('; ')}`); }
const etfLiveKeys = new Map();
const etfLive = (x) => { if (!etfLiveKeys.has(x)) etfLiveKeys.set(x, liveProfileKeys(x, { fixture: isFixtureDir() })); return etfLiveKeys.get(x); };
// The profiles that carry the four-fund weights today (all keys of the two-fund snapshot while it is the current one).
const etfProfileKey = (k) => Object.hasOwn(ETF_PROFILES.profile_weights, k) && (!ETF4 || etfLive(ETF4.x).has(k));
const ETF_PROFILES = ETF4 ? ETF4.x : ETF;
export const ETF_ARCHIVE_PATH = `/investment/etf-overlap/${ETF.as_of}/`;
// Weekly history (tools/etf-overlap-history.mjs): every listed four-fund cut keeps its own dated page at
// /investment/etf-overlap/four-funds/<as_of>/, a namespace apart from the two-fund archive, and the history page
// /investment/etf-overlap/ compares them. The newest cut is the active one (comparator and profiles).
const ETF_CUTS = ETF4 ? readEtfHistory(etf2Dir()) : [];
if (ETF4 && ETF_CUTS.at(-1)?.as_of !== ETF4.x.as_of) throw new Error('ETF Holdings & Overlap: the active cut is not the newest listed cut');
// Exact-date comparison groups (tools/etf-overlap-groups.mjs): each group of funds at one close has its own page at
// /investment/etf-overlap/groups/<as_of>/<group_id>/, linked from the comparator's date list and the history page. They
// never become the active view and never feed the profile weights. With no group listed, no page changes.
const ETF_GROUPS = readEtfGroups(etfGroupsDirOf(etf2Dir()));
if (ETF_GROUPS.length && !ETF4) throw new Error('ETF Holdings & Overlap: exact-date groups need the four-fund comparator that links them');
const etfHistory = (asOf, archive = null) => { const i = ETF_CUTS.findIndex((c) => c.as_of === asOf); return { cuts: ETF_CUTS, previous: i > 0 ? ETF_CUTS[i - 1].x : null, archive, groups: ETF_GROUPS }; };
const etfArchivePaths = () => (ETF4 ? [ETF_ARCHIVE_PATH, ETF_HISTORY_PATH, ...ETF_CUTS.map((c) => etfCutPath(c.as_of)), ...ETF_GROUPS.map((g) => etfGroupPath(g.as_of, g.group_id))] : []);
const etfArchive = () => ({ path: ETF_ARCHIVE_PATH, x: ETF });
// Every verified source of every pair (two-fund archive, weekly cuts, exact-date groups), for the pair selectors: the
// Investment page shows each pair from its newest verified date, and dated pages link a pair's other dates.
const ETF_PAIRS = ETF4 ? etfPairSources({ archive: etfArchive(), cuts: ETF_CUTS, groups: ETF_GROUPS }) : null;
const etfPathOfSource = (model) => (src) => (src.kind === 'archive' ? etfPathOf(model) : etfPathOf(model, src.x));
const ETF_RENDERED = new Map();
function etfSection(c) {
  const keys = (c.listings || []).map((l) => l.gf_symbol).filter(etfProfileKey);
  if (!keys.length) return '';
  if (keys.length > 1) throw new Error(`ETF Holdings & Overlap: ${c.path} lists ${keys.join(' and ')}; one #etf-holdings section per page`);
  ETF_RENDERED.set(keys[0], c.path);
  const name = c.listings.find((l) => l.gf_symbol === keys[0]).name;
  return `${ETF4 ? renderEtfHoldings4(ETF4.x, keys[0], { name, cuts: ETF_CUTS.length }) : renderEtfHoldings(ETF, keys[0], { name })}\n`;
}
function etfArchivePage(model) {
  const path = ETF_ARCHIVE_PATH;
  return page({ title: `ETF Holdings & Overlap: ${ETF.pairs[0].funds.join(' and ')} at the ${longDate(ETF.as_of)} close (archive) · whyhumanoid`, description: `Archived two-fund comparison of ${ETF.pairs[0].funds.join(' and ')} at the ${longDate(ETF.as_of)} close: weights, shared holdings and weighted overlap as published. Not live, and not a recommendation.`, path, type: 'article', section: 'investment', head: `${investmentHead()}${etfHead(false)}${etfSelHead()}`, tail: etfTail(), wide: true,
    body: `${crumbs([['/', 'whyhumanoid'], ['/investment/', 'Investment'], [null, `ETF overlap, ${longDate(ETF.as_of)}`]])}\n<article class="entity">\n<p class="key">Archived comparison, kept as published. The current comparison of four funds is in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>; the two are never combined.</p>\n${renderEtfOverlap(ETF, { pathOf: etfPathOf(model), archive: true })}\n</article>` });
}
function etfCutPage(model, cut) {
  const newest = cut.as_of === ETF_CUTS.at(-1).as_of;
  return page({ title: `ETF Holdings & Overlap: KOID, BOTZ, ROBO and RBOT at the ${longDate(cut.as_of)} close · whyhumanoid`, description: `Dated four-fund comparison of KOID, BOTZ, ROBO and RBOT at the ${longDate(cut.as_of)} close: fund weights by role, the six pair overlaps and their shared securities, kept as published. Not live, and not a recommendation.`, path: etfCutPath(cut.as_of), type: 'article', section: 'investment', head: `${investmentHead()}${etfHead(true)}${etfSelHead()}`, tail: etfTail(), wide: true,
    body: `${crumbs([['/', 'whyhumanoid'], ['/investment/', 'Investment'], [ETF_HISTORY_PATH, 'ETF overlap history'], [null, `Four funds, ${longDate(cut.as_of)}`]])}\n<article class="entity">\n<h1>ETF Holdings &amp; Overlap at the ${esc(longDate(cut.as_of))} close</h1>\n<p class="key">${newest ? 'The newest dated cut of the four funds, also shown in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>.' : `A dated cut of the four funds, kept as published. The newest cut is shown in <a href="/investment/#etf-comparator">ETF Holdings &amp; Overlap</a>.`} The data of this cut: <a href="${esc(`/${etf2Dir().replace(/\/+$/, '')}/${cut.as_of}.json`)}">JSON</a>.</p>\n${renderEtfOverlap4(cut.x, { pathOf: etfPathOf(model, cut.x), history: etfHistory(cut.as_of, etfArchive()), dated: true, pairs: ETF_PAIRS, dataPath: `/${cut.file}` })}\n</article>` });
}
function etfHistoryPage() {
  return page({ title: `ETF Holdings & Overlap: dated history of KOID, BOTZ, ROBO and RBOT · whyhumanoid`, description: `Every dated cut of the four-fund comparison of KOID, BOTZ, ROBO and RBOT, from ${longDate(ETF_CUTS[0].as_of)} to ${longDate(ETF_CUTS.at(-1).as_of)}: the six pair overlaps and the weight by role in each fund at each close. Not live, and not a recommendation.`, path: ETF_HISTORY_PATH, type: 'article', section: 'investment', head: `${investmentHead()}${etfHead(true)}${etfSelHead()}`, tail: etfTail(), wide: true,
    body: `${crumbs([['/', 'whyhumanoid'], ['/investment/', 'Investment'], [null, 'ETF overlap history']])}\n<article class="entity">\n<h1>ETF Holdings &amp; Overlap: dated history</h1>\n${renderEtfHistory(ETF_CUTS, { archive: etfArchive(), dataPathOf: (c) => `/${c.file}`, groups: ETF_GROUPS, groupDataPathOf: (g) => `/${g.file}` })}\n</article>` });
}
function etfGroupPage(model, g) {
  const funds = g.funds.join(', ').replace(/, ([^,]+)$/, ' and $1');
  return page({ title: `ETF Holdings & Overlap: ${funds}, holdings of ${longDate(g.as_of)} · whyhumanoid`, description: `Exact-date comparison of ${funds} on the issuer-reported holdings date of ${longDate(g.as_of)}, the date every issuer's file states: fund weights by role, pair overlaps of the same listed share classes and their shared securities, kept as published. Not live, and not a recommendation.`, path: etfGroupPath(g.as_of, g.group_id), type: 'article', section: 'investment', head: `${investmentHead()}${etfHead(true)}${etfSelHead()}`, tail: etfTail(), wide: true,
    body: `${crumbs([['/', 'whyhumanoid'], ['/investment/', 'Investment'], [ETF_HISTORY_PATH, 'ETF overlap history'], [null, `${funds}, ${longDate(g.as_of)}`]])}\n<article class="entity">\n<h1>ETF Holdings &amp; Overlap: ${esc(funds)}, holdings of ${esc(longDate(g.as_of))}</h1>\n${renderEtfGroup(g.x, { pathOf: etfPathOf(model, g.x), groups: ETF_GROUPS, dataPath: `/${g.file}`, pairs: ETF_PAIRS })}\n</article>` });
}
const etfPagesFor = (model) => new Map([[ETF_ARCHIVE_PATH, () => etfArchivePage(model)], [ETF_HISTORY_PATH, () => etfHistoryPage()], ...ETF_CUTS.map((c) => [etfCutPath(c.as_of), () => etfCutPage(model, c)]), ...ETF_GROUPS.map((g) => [etfGroupPath(g.as_of, g.group_id), () => etfGroupPage(model, g)])]);
// x: a four-fund cut, whose profile links follow today's catalogue (etfLive); without it, the two-fund snapshot.
const etfPathOf = (model, x = null) => { const m = new Map(model.companies.flatMap((co) => (co.listings || []).map((l) => [l.gf_symbol, co.path]))); const live = x ? etfLive(x) : null; return (k) => (live && !live.has(k) ? null : m.get(k) ?? null); };
const etfHead = (four = Boolean(ETF4)) => `<link rel="stylesheet" href="/assets/etf-overlap.css?v=${assetVersion('assets/etf-overlap.css')}">\n${four ? `<link rel="stylesheet" href="/assets/etf-overlap-funds.css?v=${assetVersion('assets/etf-overlap-funds.css')}">\n` : ''}`;
// The pair selector (assets/etf-selector.js): on every page that shows an ETF comparison.
const etfSelHead = () => `<link rel="stylesheet" href="/assets/etf-selector.css?v=${assetVersion('assets/etf-selector.css')}">\n`;
const etfTail = () => `\n<script src="/assets/etf-selector.js?v=${assetVersion('assets/etf-selector.js')}" defer></script>`;
const fundingHead = () => `<link rel="stylesheet" href="/assets/funding-tracker.css?v=${assetVersion('assets/funding-tracker.css')}">\n`;
const manufacturingHead = () => `<link rel="stylesheet" href="/assets/manufacturing.css?v=${assetVersion('assets/manufacturing.css')}">\n`;
const fundingTail = () => `\n<script src="/assets/funding-tracker.js?v=${assetVersion('assets/funding-tracker.js')}" defer></script>`;
const investmentHead = () => `<link rel="stylesheet" href="/assets/investment.css?v=${assetVersion('assets/investment.css')}">\n`;
const investmentTail = (company) => (company
  ? `\n<script src="/assets/market.js?v=${assetVersion('assets/market.js')}" defer></script>\n<script src="/assets/news.js?v=${assetVersion('assets/news.js')}" defer></script>`
  : `\n<script src="/assets/value-chain.js?v=${assetVersion('assets/value-chain.js')}" defer></script><script src="/assets/investment.js?v=${assetVersion('assets/investment.js')}" defer></script>`);
const EVOLUTION = new Map(JSON.parse(readFileSync(new URL('data/evolution/charts.json', root), 'utf8')).charts.map((c) => [c.id, c]));
const evolutionHead = () => `<link rel="stylesheet" href="/assets/evolution.css?v=${assetVersion('assets/evolution.css')}">\n`;
const evolutionTail = () => `\n<script src="/assets/evolution.js?v=${assetVersion('assets/evolution.js')}" defer></script>`;
function withEvolution(c, body) {
  const evo = EVOLUTION.get(c.id);
  if (!evo || body.includes('id="evolution"')) return body;
  // A section can follow its chart with a second one (Benchmarks: the dated results after the publication chronology).
  const section = `${renderEvolutionSection(evo)}${evo.secondary ? `\n${renderEvolutionSection(evo.secondary, { anchor: 'evolution-results' })}` : ''}`;
  if (c.id === 'benchmarks' && body.includes('<!--benchmark-evolution-->')) return body.replace('<!--benchmark-evolution-->', `<div class="benchmark-history"><p class="benchmark-use">Find when evaluation methods appeared and how results changed within a fixed protocol. The publication timeline measures benchmark releases, not robot adoption.</p>${section}</div>`);
  const at = body.indexOf('</header>');
  if (at < 0) throw new Error(`${c.id}: no page header to place the evolution chart after`);
  return `${body.slice(0, at + 9)}\n${section}${body.slice(at + 9)}`;
}
const catPage = (c, model, body, description, opts = {}) => (EVOLUTION.has(c.id) ? page({ title: opts.title ?? `${c.label}: ${c.summary.replace(/[.:].*$/, '').toLowerCase()} · whyhumanoid`, description: clip(description), path: c.path, body: `${withEvolution(c, body)}\n</article>`, section: c.id, ...opts, head: `${opts.head ?? ''}${evolutionHead()}`, tail: `${opts.tail ?? ''}${evolutionTail()}` }) : page({ title: opts.title ?? `${c.label}: ${c.summary.replace(/[.:].*$/, '').toLowerCase()} · whyhumanoid`, description: clip(description), path: c.path, body: `${body}\n</article>`, section: c.id, ...opts }));
const dirTable = (rows, cols) => `<div class="scroll"><table class="dir"><thead><tr>${cols.map(([h]) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map(([, f]) => `<td>${f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const nameLink = (r) => (nz(r.url) ? ext(r.url, r.name) : esc(r.name));
const descr = (r) => (r._pending?.includes('description') ? PENDING : nz(r.description) ? text(r.description) : '<span class="na">No description recorded</span>');
const counted = (meta) => { const n = meta.canonical_entries ?? meta.entries_total; return `${n} ${n === 1 ? 'entry' : 'entries'}`; };

function humanoidsCategory(model) {
  const c = CATEGORIES_BY_ID.get('humanoids');
  const sorted = [...model.robots].sort((a, b) => a.lab.localeCompare(b.lab) || a.name.localeCompare(b.name));
  const software = sorted.filter((rb) => classificationOf(rb)?.kind === 'software');
  const movedList = read('data/humanoids-catalogue.json').moved ?? [];
  const uncertain = sorted.filter((rb) => classificationOf(rb)?.kind === 'uncertain');
  const listed = sorted.filter((rb) => classificationOf(rb)?.kind !== 'software');
  const rows = listed.map((rb) =>
    `<tr><td><a href="${rb.path}">${esc(robotDisplayName(rb.name))}</a>${classificationOf(rb) ? ` <span class="dim">(${esc(classificationOf(rb).label.toLowerCase())})</span>` : ''}</td><td>${rb.maker ? `<a href="${rb.maker.path}">${esc(rb.lab)}</a>` : esc(rb.lab)}</td><td>${esc(rb.facet.c.join(' / ') || '')}</td><td>${esc(rb.record['Platform / mobility'] || '')}</td></tr>`).join('');
  const cards = listed.map(humanoidCard);
  const body = `${categoryHead(c, model, renderQuickFind(cards.length))}
<p>All ${model.robots.length} entries of the catalogue are free, each with its own page: specifications, maker, funding, sources and a summary of its deployment records. ${model.robots.length - software.length - uncertain.length} are humanoid robot models${uncertain.length ? `; ${uncertain.length} ${uncertain.length === 1 ? 'is' : 'are'} listed with an uncertain scope (${uncertain.map((rb) => `${esc(rb.name)} by ${esc(rb.lab)}: ${esc(classificationOf(rb).label.toLowerCase())}`).join('; ')})` : ''}${software.length ? `; ${software.length} are software or AI models recorded in the Humanoids catalogue, listed apart below and not counted as robots` : ''}. ${movedList.length} former entries were reclassified into other categories and keep a page at their address (listed below). The <a href="/#humanoids">interactive catalogue</a> adds search, filters and charts. ${technicalRadar(model).length ? '<a href="#technical-radar">Search technical evidence by part, configuration or task</a>' : ''}</p>
<p class="note"><a href="/neo/"><strong>NEO at home</strong> · Follow 1X’s first deliveries →</a> &nbsp; <a href="/neo/#gallery">Photos</a> · <a href="/neo/#films">Videos</a> · <a href="/neo/#reports">Report a task</a></p>
${renderDirectory(cards, { software: software.length })}
${renderTechnicalRadarIndex(technicalRadar(model), esc)}${renderVerificationComparison(sorted.filter((rb) => !classificationOf(rb)), new Map(sorted.map((rb) => [rb.id, verificationView(rb)])), verificationDate())}
<details class="hx-table" id="catalogue-table" open><summary>Plain table of all ${listed.length} entries <span class="dim">(robot, maker, company country, platform)</span></summary><div class="scroll"><table><thead><tr><th scope="col">Robot</th><th scope="col">Maker</th><th scope="col">Company country</th><th scope="col">Platform</th></tr></thead><tbody>${rows}</tbody></table></div></details>
${software.length ? `<section id="software-records"><h2>Software and AI models in the Humanoids catalogue <span class="dim">(${software.length})</span></h2><p>Recorded in the Humanoids catalogue but, by their own records, software or AI models rather than robots. Their pages and addresses stay; they are not counted as humanoid robots.</p><div class="scroll"><table><thead><tr><th scope="col">Entry</th><th scope="col">Maker</th><th scope="col">What its record says</th></tr></thead><tbody>${software.map((rb) => `<tr><td><a href="${rb.path}">${esc(robotDisplayName(rb.name))}</a></td><td>${rb.maker ? `<a href="${rb.maker.path}">${esc(rb.lab)}</a>` : esc(rb.lab)}</td><td>${classificationOf(rb).excerpts.map((e) => `${esc(e.field)}: “${esc(e.text)}”`).join('; ')}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
<section><h2>Moved to other categories <span class="dim">(${movedList.length})</span></h2><p>Former catalogue entries now reclassified in another category. Their pages stay at the same address as historical records with their last values; they are not counted here.</p><ul>${movedList.map((m) => `<li><a href="/humanoids/${esc((read('tools/permalinks.json').robots[m.id] ?? [])[0] ?? '')}/">${esc(m.record.Robot)}</a> by ${esc(m.record.Lab)}: now in <a href="${esc(m.to.path)}">${esc(m.to.label)}</a> as “${esc(m.to.name)}”</li>`).join('')}</ul></section>
<p class="meta">Free catalogue snapshot ${esc(model.snapshot)}.</p>`;
  return catPage(c, model, body, `All ${model.robots.length} humanoid robots in the free Why Humanoid? catalogue, each with specifications, maker, funding, sources and a deployment summary.`, { head: `${verificationHead()}${humanoidsHead()}${technicalRadar(model).length ? technicalRadarHead(assetVersion) : ''}`, tail: `${verificationTail()}${humanoidsTail()}${technicalRadar(model).length ? `\n<script src="/assets/technical-radar.js?v=${assetVersion('assets/technical-radar.js')}" defer></script>` : ''}` });
}

// Deployments (Javier, 24 Nov 2026): every case public with its summary, filters and adoption views
// (tools/deployments-view.mjs); the detail of each case with the data subscription.
const deploymentsHead = () => `<link rel="stylesheet" href="/assets/adoption-summary.css?v=${assetVersion('assets/adoption-summary.css')}">
<link rel="stylesheet" href="/assets/deployments.css?v=${assetVersion('assets/deployments.css')}">\n`;
const deploymentsTail = () => `\n<script src="/assets/deployments.js?v=${assetVersion('assets/deployments.js')}" defer></script>`;
// Safety & Standards (Javier, 1 Dec 2026): section on /deployments/#safety, hub /deployments/safety/ and one profile per
// maker, only from the public snapshot data/safety/atlas.json (tools/export-safety.mjs, from the master tabs).
let safetyCache;
const safetySnapshot = () => (safetyCache ??= existsSync(new URL('data/safety/atlas.json', root)) ? read('data/safety/atlas.json') : null);
const safetyHead = () => `<link rel="stylesheet" href="/assets/safety.css?v=${assetVersion('assets/safety.css')}">\n`;
function safetyPages(model) {
  const snap = safetySnapshot();
  const out = new Map();
  if (!snap) return out;
  // A deployment case can never take the address of the Safety hub.
  const clash = model.cases.find((k) => casePath(k) === SAFETY_HUB_PATH);
  if (clash) throw new Error(`deployment case ${clash.id} would take ${SAFETY_HUB_PATH}`);
  const hub = renderSafetyHub(snap);
  out.set(`${SAFETY_HUB_PATH.slice(1)}index.html`, page({ title: 'Safety & Standards for robot deployments: guide, standards and evidence · whyhumanoid', description: hub.description, path: SAFETY_HUB_PATH, section: 'deployments', head: safetyHead(),
    body: `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [null, 'Safety & Standards']])}\n<article class="entity safe-page">\n${hub.html}\n</article>` }));
  for (const p of snap.profiles) {
    const v = renderSafetyProfile(snap, p);
    const path = safetyProfilePath(p.slug);
    out.set(`${path.slice(1)}index.html`, page({ title: `${v.title} · whyhumanoid`, description: v.description, path, type: 'article', section: 'deployments', head: safetyHead(),
      body: `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [SAFETY_HUB_PATH, 'Safety & Standards'], [null, p.maker]])}\n<article class="entity safe-page">\n${v.html}\n</article>` }));
  }
  return out;
}

// Deployment case history (1 Dec 2026): "What changed" on /deployments/ and the latest-update line of each case page,
// only from the public snapshot data/deployments/updates.json (tools/export-deployment-updates.mjs). Without it, the
// pages are exactly as before: no block, no line, no extra asset.
let historyCache;
const historySnapshot = () => (historyCache ??= existsSync(new URL('data/deployments/updates.json', root)) ? read('data/deployments/updates.json') : null);
const historyHead = () => `<link rel="stylesheet" href="/assets/deployment-updates.css?v=${assetVersion('assets/deployment-updates.css')}">\n`;
const historyTail = () => `\n<script src="/assets/deployment-updates.js?v=${assetVersion('assets/deployment-updates.js')}" defer></script>`;

// Deployments by robot type (16 Dec 2026): the three entries and their pages, from data/deployments/robot-scope.json
// (tools/export-robot-scope.mjs). Without the snapshot, the pages are exactly as before.
let robotScopeCache;
const robotScopeSnapshot = () => (robotScopeCache ??= existsSync(new URL(ROBOT_SCOPE_FILE, root)) ? read(ROBOT_SCOPE_FILE) : null);
const robotScopeEntry = (() => { let m; return (id) => { const s = robotScopeSnapshot(); if (!s) return null; m ??= new Map(s.entries.map((e) => [e.entry_id, e])); return m.get(id) ?? null; }; })();
const robotScopePaths = () => (robotScopeSnapshot() ? ROBOT_SCOPE_VIEWS.map(robotScopePath) : []);
const robotScopeHead = () => `<link rel="stylesheet" href="/assets/adoption-summary.css?v=${assetVersion('assets/adoption-summary.css')}">\n<link rel="stylesheet" href="/assets/deployments.css?v=${assetVersion('assets/deployments.css')}">\n<link rel="stylesheet" href="/assets/robot-scope.css?v=${assetVersion('assets/robot-scope.css')}">\n`;
function robotScopePages(model) {
  const s = robotScopeSnapshot();
  const out = new Map();
  if (!s) return out;
  // Reviewed short card titles (presentation only; tools/robot-scope-card-titles.json).
  const titles = read('tools/robot-scope-card-titles.json');
  const problems = cardTitleProblems(s, titles);
  if (problems.length) throw new Error(`robot-type card titles:\n  ${problems.join('\n  ')}`);
  const ctx = { titles, cases: new Map(model.cases.map((c) => [c.id, c])), overview: overview(humanoidCases(model.cases, s)) };
  for (const view of ROBOT_SCOPE_VIEWS) {
    const path = robotScopePath(view);
    const clash = model.cases.find((k) => casePath(k) === path);
    if (clash) throw new Error(`deployment case ${clash.id} would take ${path}`);
    const n = view === 'all' ? s.counts.all : s.counts[view];
    out.set(`${path.slice(1)}index.html`, page({
      title: `${SCOPE_VIEWS[view]} deployments: ${n} cases by task, family, sector, country and status · whyhumanoid`,
      description: clip(view === 'other' ? `${n} deployment cases of specialised robots, mobile manipulators, quadrupeds and drones, from Deployments and the Other Robots atlas, linked both ways and filterable by task, family, sector, country and status. Free.` : view === 'humanoid' ? `${n} deployment cases with a humanoid robot, filterable by task, family, sector, country and status, each with the basis of its robot type. Free.` : `All ${n} deployment cases once, humanoid or not, from Deployments and the Other Robots atlas, filterable by task, family, sector, country and status. Free.`),
      path, section: 'deployments', head: robotScopeHead(), tail: `\n<script src="/assets/robot-scope.js?v=${assetVersion('assets/robot-scope.js')}" defer></script>`,
      body: `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [null, SCOPE_VIEWS[view]]])}\n<article class="entity">\n${renderRobotScopePage(s, view, ctx)}\n</article>`,
    }));
  }
  return out;
}

// Buyers and orders (21 Dec 2026): one page over every public case, from data/deployments/commercial.json
// (tools/commercial-evidence.mjs), its entry on /deployments/ and one line on each reviewed case page.
let commercialCache;
const commercialSnapshot = () => (commercialCache ??= read(COMMERCIAL_FILE));
function commercialPages(model) {
  const s = commercialSnapshot();
  const clash = model.cases.find((k) => casePath(k) === COMMERCIAL_PATH);
  if (clash) throw new Error(`deployment case ${clash.id} would take ${COMMERCIAL_PATH}`);
  if (s.cases.length !== model.cases.length || s.cases.some((c, i) => c.case_id !== model.cases[i].id || c.status !== model.cases[i].status.key)) throw new Error(`${COMMERCIAL_FILE} does not match the public cases (node --no-warnings tools/commercial-evidence.mjs)`);
  return new Map([[`${COMMERCIAL_PATH.slice(1)}index.html`, page({
    title: 'Robot buyers and orders: contracts, plans and extensions · whyhumanoid',
    description: `Search ${s.counts.cases} robot deployment cases by buyer, supplier and status. See signed agreements, letters of intent, extensions and closures, with dates and sources.`,
    path: COMMERCIAL_PATH, section: 'deployments',
    head: `${deploymentsHead()}<link rel="stylesheet" href="/assets/commercial-evidence.css?v=${assetVersion('assets/commercial-evidence.css')}">\n`,
    tail: `\n<script src="/assets/commercial-evidence.js?v=${assetVersion('assets/commercial-evidence.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [null, 'Buyers and orders']])}\n<article class="entity">\n${renderCommercialPage(s)}\n</article>`,
  })]]);
}

// Robot economics guide and calculator (1 Dec 2026), on the Deployments category page only (tools/economics-view.mjs).
const economicsHead = () => `<link rel="stylesheet" href="/assets/economics.css?v=${assetVersion('assets/economics.css')}">\n`;
const economicsTail = () => `<script src="/assets/commercial-alerts.js?v=${assetVersion('assets/commercial-alerts.js')}" defer></script><script src="/assets/deal-economics.js?v=${assetVersion('assets/deal-economics.js')}" defer></script>\n<script src="/assets/economics-core.js?v=${assetVersion('assets/economics-core.js')}" defer></script>\n<script src="/assets/economics.js?v=${assetVersion('assets/economics.js')}" defer></script>`;
function deploymentsCategory(model) {
  const c = CATEGORIES_BY_ID.get('deployments');
  // The directory uses the same reviewed titles as the robot-type views. Full names stay in each disclosure.
  const titles = read('tools/robot-scope-card-titles.json').titles;
  const body = renderDeploymentsCategory({
    cardTitles: new Map((robotScopeSnapshot()?.entries ?? []).map(e => [e.path, titles[e.path]?.title ?? e.title])),
    chartCases: new Set(humanoidCases(model.cases, robotScopeSnapshot()).map(c => c.id)),
    cases: model.cases, links: model.caseLinks, snapshot: model.depSnapshot,
    // A compact English study call; Spanish is an explicit link, never a rewrite by browser language.
    head: categoryHead(c, model, '', `<aside class="note" aria-label="Robot deployment report">
<strong>Which robot could work at your company?</strong> <span class="study-description">A study that compares robots, integrators and costs for your tasks.</span>
<div class="cta"><a href="${deploymentPaths.en}${deploymentOrder}">Request a study</a> <a href="${deploymentPaths.es}" lang="es" hreflang="es">Estudio en español</a></div>
</aside>`, { evolution: false, summary: `${model.cases.length} cases · ${model.depPreview.length} evidence records` }), offer: offerHtml({ heading: 'Go further with Deployments', id: 'offer' }), safety: renderSafetySection(safetySnapshot()),
    evolution: EVOLUTION.has(c.id) ? renderEvolutionSection(EVOLUTION.get(c.id)) : '',
    whatChanged: renderWhatChanged(historySnapshot(), model.depPreview, model.cases),
    commercial: renderCommercialEntry(commercialSnapshot()),
    programmes: renderProgrammes(readProgrammes(), model.depPreview, model.cases),
    dataPilot: renderDeploymentDataPilot(model.cases),
    documentation: renderDocumentDeploymentEntry(),
    robotTypes: robotScopeSnapshot() ? renderRobotScopeSection(robotScopeSnapshot()) : '',
    offersPath: offersFor(model) ? OFFERS_PATH : null,
  });
  return catPage(c, model, `${body}\n${serviceHtml(c.service)}`, `All ${model.cases.length} robot deployment cases, free: who is testing or using humanoid robots and adjacent platforms, as each source names them; which robot, sector, country, task, status as recorded and sources. The detail of each case with the data subscription, US$100 per year.`, {
    title: 'Deployments: every robot deployment case, with status and sources · whyhumanoid', head: `<link rel="stylesheet" href="/assets/deployment-intro.css?v=${assetVersion('assets/deployment-intro.css')}"><link rel="stylesheet" href="/assets/commercial-evidence.css?v=${assetVersion('assets/commercial-evidence.css')}"><link rel="stylesheet" href="/assets/deployment-programs.css?v=${assetVersion('assets/deployment-programs.css')}">${deploymentsHead()}${robotScopeSnapshot() ? `<link rel="stylesheet" href="/assets/robot-scope.css?v=${assetVersion('assets/robot-scope.css')}">\n` : ''}<link rel="stylesheet" href="/assets/deployment-operation.css?v=${assetVersion('assets/deployment-operation.css')}">\n<link rel="stylesheet" href="/assets/deployment-data-pilot.css?v=${assetVersion('assets/deployment-data-pilot.css')}">\n<link rel="stylesheet" href="/assets/agente.css?v=${assetVersion('assets/agente.css')}">\n${safetySnapshot() ? safetyHead() : ''}${economicsHead()}${historySnapshot() ? historyHead() : ''}`, tail: `<script src="/assets/deployment-programs.js?v=${assetVersion('assets/deployment-programs.js')}" defer></script>${deploymentsTail()}${economicsTail()}${historySnapshot() ? historyTail() : ''}`,
  });
}
function casePages(model) {
  const out = new Map();
  const history = historySnapshot() ? publicHistory(historySnapshot(), model.depPreview) : null;
  // One distinct title per case, from its public summary only (tools/deployments-view.mjs, caseTitles).
  const titles = caseTitles(model.cases);
  for (const k of model.cases) {
    const name = `${k.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Deployment case'}`;
    const body = `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [null, name]])}
<article class="entity">
${renderCasePage(k, model.caseLinks, { graphic: robotScopeEntry(k.id)?.scopes.includes('humanoid') ? evidenceChart(k) : '', historyLine: caseHistoryLine(historySnapshot(), history, k.id) + caseRobotTypeHtml(robotScopeEntry(k.id)) + commercialCaseLine(commercialSnapshot(), k.id) })}
${offerLine()}
<p class="meta">Public summary of ${k.records} Deployments record${k.records === 1 ? '' : 's'}, snapshot ${esc(String(model.depSnapshot).slice(0, 10))}. <a href="/deployments/">All cases</a>.</p>
</article>`;
    out.set(`${casePath(k).slice(1)}index.html`, page({ title: `${titles.get(k.slug)} · whyhumanoid`, description: clip(caseDescription(k, titles.get(k.slug))), path: casePath(k), body, type: 'article', section: 'deployments', head: deploymentsHead()+`<link rel="stylesheet" href="/assets/deployment-outcomes.css?v=${assetVersion('assets/deployment-outcomes.css')}">` }));
  }
  return out;
}

// Components explorer (Javier, 23 Nov 2026): the public first product rows, coverage counts for every row, and the
// subscriber view rendered by assets/components.js after the API's entitlement check (tools/components-view.mjs).
function componentsCategory(model) {
  const c = CATEGORIES_BY_ID.get('components');
  const cm = model.cm;
  const companyPath = (name) => model.makerPath.get(name)?.path ?? null;
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
${renderComponentsCategory(cm, { index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badge: accessBadge(c) }, companyPath, BROWSER_API, `${offerHtml({ heading: 'Go further with Components', id: 'offer' })}\n`)}

${serviceHtml(c.service)}`;
  return catPage(c, model, body, `Components: the building blocks of embodied intelligence. All ${cm.total} hardware products, grouped by function from perception and hands to motion, compute, energy and materials, listed free with maker, status and sources; full technical passports, technical filters and comparisons are free.`, {
    title: 'Components: the building blocks of embodied intelligence · whyhumanoid',
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/components-report.css?v=${assetVersion('assets/components-report.css')}"><link rel="stylesheet" href="/assets/deployment-operation.css?v=${assetVersion('assets/deployment-operation.css')}">\n`,
    // The anatomy section (tools/anatomy-view.mjs): a module that loads three.js only on this page.
    tail: `${componentsTail()}\n<script type="module" src="/assets/anatomy.js?v=${assetVersion('assets/anatomy.js')}"></script>`,
    wide: true,
  });
}
const componentsHead = () => `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/components.css?v=${assetVersion('assets/components.css')}">\n${deploymentsHead()}`;
const componentsTail = () => `\n<script src="/assets/components-core.js?v=${assetVersion('assets/components-core.js')}" defer></script>\n<script src="/assets/components.js?v=${assetVersion('assets/components.js')}" defer></script>`;
function componentPages(model) {
  const cm = model.cm;
  const out = new Map();
  const companyPath = (name) => model.makerPath.get(name)?.path ?? null;
  const pub = new Set([...cm.products, ...cm.software].map((r) => r.component_id));
  const crumb = (name) => crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, name]]);
  const ascNodes = componentNodes(actuationSnapshot());
  const tscRefs = tactileReferences(tactileSnapshot());
  const bscRefs = batteryTargets(batterySnapshot());
  const ftscRefs = forceTorqueTargets(forceTorqueSnapshot());
  const pescRefs = powerElectronicsTargets(powerElectronicsSnapshot());
  for (const r of [...cm.products, ...cm.software]) {
    const path = `/components/${r.component_id.toLowerCase()}/`;
    const body = `${crumb(r.name)}\n<article class="entity atlas-page">\n${renderProductPage(cm, r, companyPath, BROWSER_API)}${componentBacklink(ascNodes.get(r.component_id))}${tactileBacklink(tscRefs.get(r.component_id))}${batteryBacklink(bscRefs.get(r.component_id))}${forceTorqueBacklink(ftscRefs.get(r.component_id))}${powerElectronicsBacklink(pescRefs.get(r.component_id))}`;
    out.set(`components/${r.component_id.toLowerCase()}/index.html`, page({ title: `${r.name}: ${r.family ?? 'component'} passport · whyhumanoid`, description: clip(`${r.name}: ${r.principle ?? ''} ${r.measured ?? ''}`), path, body: `${body}\n</article>`, section: 'components', head: componentsHead(), tail: componentsTail(), wide: true }));
  }
  for (const id of [...cm.coverage.ids.products, ...cm.coverage.ids.software]) {
    if (!pub.has(id)) throw new Error(`Components is free: missing full public passport ${id}`);
  }
  return out;
}

// Actuation supply chain pilot (8 Dec 2026, tools/actuation-view.mjs): one page, only from the public snapshot; without
// it there is no page and no entry link. The build fails on an invalid snapshot or an unpublished component id.
function actuationPage(model) {
  const snap = actuationSnapshot();
  if (!snap) return null;
  const problems = actuationProblems(snap, { componentIds: new Set(model.cm.products.map((r) => r.component_id)) });
  if (problems.length) throw new Error(`actuation supply chain snapshot:\n${problems.join('\n')}`);
  const v = renderActuationPage(snap, { products: model.cm.products, makers: model.cm.makers });
  return page({ title: 'Actuation supply chain: motor and gear routes, from product to process · whyhumanoid', description: v.description, path: ACTUATION_PAGE, section: 'components', wide: true,
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/actuation.css?v=${assetVersion('assets/actuation.css')}">\n`,
    tail: `\n<script src="/assets/actuation.js?v=${assetVersion('assets/actuation.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Actuation supply chain']])}\n<article class="entity atlas-page cx asc-page">\n${v.html}\n</article>` });
}

// Tactile sensing supply chain pilot (8 Dec 2026, tools/tactile-view.mjs): one page, only from the public snapshot, with
// the actuation pilot's styles and script; without it there is no page and no entry link.
function tactilePage(model) {
  const snap = tactileSnapshot();
  if (!snap) return null;
  const problems = tactileProblems(snap, { componentIds: new Set(model.cm.products.map((r) => r.component_id)) });
  if (problems.length) throw new Error(`tactile sensing supply chain snapshot:\n${problems.join('\n')}`);
  const v = renderTactilePage(snap, { products: model.cm.products, makers: model.cm.makers });
  return page({ title: 'Tactile sensing supply chain: DIGIT and AnySkin, from product to process · whyhumanoid', description: v.description, path: TACTILE_PAGE, section: 'components', wide: true,
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/actuation.css?v=${assetVersion('assets/actuation.css')}">\n`,
    tail: `\n<script src="/assets/actuation.js?v=${assetVersion('assets/actuation.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Tactile sensing supply chain']])}\n<article class="entity atlas-page cx asc-page">\n${v.html}\n</article>` });
}

// Battery supply chain pilot (9 Dec 2026, tools/battery-view.mjs): one page, only from the public snapshot, with the
// actuation pilot's styles and script; without it there is no page and no entry link.
function batteryPage(model) {
  const snap = batterySnapshot();
  if (!snap) return null;
  const problems = batteryProblems(snap, { componentIds: new Set(model.cm.products.map((r) => r.component_id)) });
  if (problems.length) throw new Error(`battery supply chain snapshot:\n${problems.join('\n')}`);
  const v = renderBatteryPage(snap, { products: model.cm.products, makers: model.cm.makers });
  return page({ title: 'Battery supply chain: from cells to a pack, and the TIDA-010208 BMS reference design · whyhumanoid', description: v.description, path: BATTERY_PAGE, section: 'components', wide: true,
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/actuation.css?v=${assetVersion('assets/actuation.css')}">\n`,
    tail: `\n<script src="/assets/actuation.js?v=${assetVersion('assets/actuation.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Battery supply chain']])}\n<article class="entity atlas-page cx asc-page">\n${v.html}\n</article>` });
}

// Force/torque sensing supply chain pilot (9 Dec 2026, tools/force-torque-view.mjs): one page, only from the public
// snapshot, with the actuation pilot's styles and script; without it there is no page and no entry link.
function forceTorquePage(model) {
  const snap = forceTorqueSnapshot();
  if (!snap) return null;
  const problems = forceTorqueProblems(snap, { componentIds: new Set(model.cm.products.map((r) => r.component_id)) });
  if (problems.length) throw new Error(`force/torque sensing supply chain snapshot:\n${problems.join('\n')}`);
  const v = renderForceTorquePage(snap, { products: model.cm.products, makers: model.cm.makers });
  return page({ title: 'Force/torque sensing supply chain: silicon strain gauges, from transducer to host · whyhumanoid', description: v.description, path: FORCE_TORQUE_PAGE, section: 'components', wide: true,
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/actuation.css?v=${assetVersion('assets/actuation.css')}">\n`,
    tail: `\n<script src="/assets/actuation.js?v=${assetVersion('assets/actuation.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Force/torque sensing supply chain']])}\n<article class="entity atlas-page cx asc-page">\n${v.html}\n</article>` });
}

// Power electronics and motor control supply chain pilot (9 Dec 2026, tools/power-electronics-view.mjs): one page, only
// from the public snapshot, with the actuation pilot's styles and script; without it there is no page and no entry link.
function powerElectronicsPage(model) {
  const snap = powerElectronicsSnapshot();
  if (!snap) return null;
  const problems = powerElectronicsProblems(snap, { componentIds: new Set(model.cm.products.map((r) => r.component_id)) });
  if (problems.length) throw new Error(`power electronics supply chain snapshot:\n${problems.join('\n')}`);
  const v = renderPowerElectronicsPage(snap, { products: model.cm.products, makers: model.cm.makers });
  return page({ title: 'Power electronics and motor control supply chain: the EVSPIN32G4 motor-drive board, as documented · whyhumanoid', description: v.description, path: POWER_ELECTRONICS_PAGE, section: 'components', wide: true,
    head: `${componentsHead()}<link rel="stylesheet" href="/assets/actuation.css?v=${assetVersion('assets/actuation.css')}">\n`,
    tail: `\n<script src="/assets/actuation.js?v=${assetVersion('assets/actuation.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Power electronics and motor control supply chain']])}\n<article class="entity atlas-page cx asc-page">\n${v.html}\n</article>` });
}

function directoryCategory(id, datasetId, model, { lists = null, intro = '', companyLinks = false } = {}) {
  const c = CATEGORIES_BY_ID.get(id);
  const { meta, rows } = model.directory(datasetId);
  const company = (r) => (companyLinks ? model.companies.find((x) => x.integrator && x.integrator._row === r._row && x.integrator.name === r.name) : null);
  // Canonical directory entries (server/src/catalogue/directory.js): other names, other descriptions, the group and the
  // other lists an entry also belongs to are shown with it; a membership row points to its canonical entry.
  const extra = (r) => [
    r.group ? `<span class="dim">Group: ${esc(r.group)}</span>` : '',
    r.other_groups?.length ? `<span class="dim">Also under: ${esc(r.other_groups.join(', '))}</span>` : '',
    r.other_names?.length ? `<span class="dim">Also recorded as: ${esc(r.other_names.join(', '))}</span>` : '',
    r.also_listed_as?.length ? `<span class="dim">Also listed as: ${esc(r.also_listed_as.map((l) => l.replace(/_/g, ' ')).join(', '))}</span>` : '',
    r.canonical === false ? `<span class="dim">Same entry as “${esc(r.canonical_name)}” (${esc(String(r.canonical_list).replace(/_/g, ' '))}): listed here, counted once</span>` : '',
  ].filter(Boolean).join('<br>');
  const cols = [['Name', (r) => { const co = company(r); const x = extra(r); return `${co ? `<a href="${co.path}">${esc(r.name)}</a>` : nameLink(r)}${x ? `<br>${x}` : ''}`; }], ['Description as recorded', (r) => `${descr(r)}${r.other_descriptions?.length ? r.other_descriptions.map((d) => `<br><span class="dim">Also described as: ${text(d)}</span>`).join('') : ''}`], ['Link', (r) => (nz(r.url) ? ext(r.url) : '<span class="na">Not recorded</span>')]];
  const sections = (lists ?? [[null, null]]).map(([list, label]) => {
    const sel = list ? rows.filter((r) => r.list === list) : rows;
    return `<section>${label ? `<h2>${esc(label)} <span class="dim">(${sel.length})</span></h2>` : ''}${dirTable(sel, cols)}</section>`;
  }).join('');
  const body = `${categoryHead(c, model)}
<p>${intro}All ${counted(meta)}, free, each with its link.${meta.memberships ? ` Some entries appear in two lists (for example a world model that is also robotics software); each is counted once.` : ''} How the list is kept: <a href="/method/#directories">method</a>.</p>
${sections}
<p class="meta">Snapshot ${esc(String(model.previewSnapshot).slice(0, 10))}. Entries as recorded, with their links.</p>`;
  return catPage(c, model, body, `${c.summary} ${counted(meta)}, free.`);
}

// Software (Javier, 30 Nov 2026): task-led discovery, every entry with its editorial classification, ten free
// source-reviewed profiles at /software/<id>/ and the Isaac Sim vs Genesis World comparison, from data/software/atlas.json
// (tools/export-software.mjs, tools/software-view.mjs). Complete without JavaScript; assets/software.js only filters.
const softwareHead = () => `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/integrators.css?v=${assetVersion('assets/integrators.css')}">\n<link rel="stylesheet" href="/assets/software.css?v=${assetVersion('assets/software.css')}">\n`;
function softwarePages(model) {
  const c = CATEGORIES_BY_ID.get('software');
  const allSoftware = readSoftwareAtlas();
  const atlas = remainingSoftware(allSoftware);
  const out = new Map();
  const n = atlas.counts;
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
${renderSoftwareCategory(atlas, { index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badgeHtml: accessBadge(c), capabilitiesHtml: renderCapabilities(readRelationFile(), API_ORIGIN, new Set(allSoftware.profiles.map((p) => p.id))) })}`;
  out.set('software/index.html', catPage(c, model, body, `Find robot software by task: ${n.entries} entries of models, frameworks and tools with editorial classification and ${n.profiles} source-reviewed profiles.`, {
    title: 'Software: find the models and software that make robots work, by task · whyhumanoid',
    head: softwareHead(),
    tail: `\n<script src="/assets/software.js?v=${assetVersion('assets/software.js')}" defer></script>`,
    wide: true,
  }));
  for (const p of atlas.profiles) {
    const path = profilePath(p.id);
    const pbody = `${crumbs([['/', 'whyhumanoid'], ['/software/', 'Software'], [null, p.name]])}
<article class="entity sw-profile">
${renderSoftwareProfile(p, atlas)}
</article>`;
    out.set(`${path.slice(1)}index.html`, page({ title: `${p.name}: source-reviewed profile · whyhumanoid`, description: clip(`${p.summary} Purpose, requirements, access, licence scope, evidence and limits, each with its official source. Scope: ${p.version_scope}`), path, body: pbody, section: 'software', head: softwareHead() }));
  }
  const simulatorReviews = versionedSimulatorReviews();
  const comparisons = [...allSoftware.comparisons.filter((cmp) => !movedSoftware.has(comparisonPath(cmp.id))), ...simulatorReviews.comparisons];
  for (const cmp of comparisons) {
    const from = comparisonPath(cmp.id);
    const path = movedSoftware.get(from) ?? from;
    const cbody = `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], ['/simulators/#comparison', 'Compare'], [null, cmp.title.split(':')[0]]])}
<article class="entity sw-compare${movedSoftware.has(from) ? ' simulator-profile' : ''}">
${movedSoftware.has(from) ? renderSoftwareComparison(cmp, simulatorReviews).replace('</h1>', `</h1>\n${pageIntro(editorial(), 'isaacGenesis')}`) : renderSoftwareComparison(cmp, allSoftware)}
</article>`;
    out.set(`${path.slice(1)}index.html`, page({ title: `${cmp.title} · whyhumanoid`, description: clip(`${cmp.scope} Criterion by criterion, each cell with its official source, and a selection test to run yourself.`), path, body: cbody, section: movedSoftware.has(from) ? 'simulators' : 'software', head: softwareHead() + (movedSoftware.has(from) ? simulatorStyle() : '') }));
  }
  for (const [from, to] of movedSoftware) {
    out.set(`${from.slice(1)}index.html`, redirectPage(to, 'the Simulators category'));
  }
  return out;
}
export const softwarePaths = () => (softwareAtlasExists() ? (() => {
  const a = readSoftwareAtlas();
  return [
    ...a.profiles.map((p) => profilePath(p.id)).filter((path) => !movedSoftware.has(path)),
    ...a.comparisons.map((c) => comparisonPath(c.id)).filter((path) => !movedSoftware.has(path)),
    ...versionedSimulatorReviews().comparisons.map((c) => movedSoftware.get(comparisonPath(c.id))),
  ];
})() : []);

// Robot model explorer (1 Dec 2026): the reviewed list of third-party models, read once (tools/robot-model-explorer.json).
let explorerCache = null;
const explorerData = () => (explorerCache ??= readExplorer());
const { workbenchLabPages: simulatorLabs } = await import('../simulators/assets/simulator-workbench-profiles.js');
const simulatorStyle = () => `<link rel="stylesheet" href="/simulators/assets/lab.css?v=${assetVersion('simulators/assets/lab.css')}">\n`;
const simulatorWorkbenchAssets = () => `<link rel="stylesheet" href="/simulators/assets/simulator-workbench.css?v=${assetVersion('simulators/assets/simulator-workbench.css')}">\n<script type="module" src="/simulators/assets/simulator-workbench.js?v=${assetVersion('simulators/assets/simulator-workbench.js')}"></script>\n`;
const builderStyle = () => `<link rel="stylesheet" href="/${SIMULATOR_BUILDER_STYLE}?v=${assetVersion(SIMULATOR_BUILDER_STYLE)}">\n`;
function simulatorPages(files) {
  const atlas = simulatorsAtlas();
  const calvinAssets = `<link rel="stylesheet" href="/simulators/assets/calvin.css?v=${assetVersion('simulators/assets/calvin.css')}">`;
  const taskAssets = ['task-lab', 'task-engine-picker'].map((name) => `<link rel="stylesheet" href="/simulators/assets/${name}.css?v=${assetVersion(`simulators/assets/${name}.css`)}">`).join('\n');
  const physicalAssets = `<link rel="stylesheet" href="/simulators/assets/physical-lab.css?v=${assetVersion('simulators/assets/physical-lab.css')}">\n`;
  const landingHead = simulatorStyle() + builderStyle() + `<link rel="stylesheet" href="/simulators/assets/workcell/workcell.css?v=3.0.0">\n<script type="module" src="/simulators/assets/workcell/workcell.js?v=3.0.0"></script>\n` + `<link rel="stylesheet" href="/simulators/assets/locomotion-lab.css?v=${assetVersion('simulators/assets/locomotion-lab.css')}">` + physicalAssets + taskAssets + ['locomotion-lab', 'simulator-library', 'legacy-labs', 'simulator-ecosystem'].map((name) =>
    `<script type="module" src="/simulators/assets/${name}.js?v=${assetVersion(`simulators/assets/${name}.js`)}"></script>`).concat(calvinAssets).join('\n') + simulatorWorkbenchAssets();
  files.set('simulators/index.html', page({
    title: 'Simulators: run and compare robot physics · whyhumanoid',
    description: 'Test robot ideas in your browser: plan a Unitree G1 workcell with OEM geometry, run Asimov walking policies, learn how simulators work and how teams use them, and compare every tool.',
    path: '/simulators/', section: 'simulators', body: simulatorLanding(atlas, { explorer: renderModelExplorer(explorerData(), { scriptSrc: `/simulators/assets/model-explorer.js?v=${assetVersion('simulators/assets/model-explorer.js')}` }) }), head: landingHead, wide: true,
  }));
  const builder = simulatorBuilderPage();
  files.set(`${SIMULATOR_BUILDER_PATH.slice(1)}index.html`, page({
    title: builder.title, description: builder.description, path: SIMULATOR_BUILDER_PATH, section: 'simulators', head: simulatorStyle() + builderStyle(),
    body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, 'Create your own']])}\n${builder.body.replace(/(<p class="lede">[\s\S]*?<\/p>)/, `$1\n${pageIntro(editorial(), 'builder')}`)}`,
  }));
  const software = versionedSimulatorReviews();
  for (const entry of atlas.simulators) {
    const path = simulatorPath(entry.slug);
    const viewer = ['rerun', 'lerobot'].includes(entry.slug) ? 'simulators/assets/' + entry.slug + '/viewer.js'
      : ['openmodelica', 'differentialequations-jl'].includes(entry.slug) ? 'simulators/assets/grip-response.js' : null;
    const previous = software?.profiles.find((profile) => movedSoftware.get(profilePath(profile.id)) === path);
    const review = previous ? `<article class="entity sw-profile simulator-profile" id="versioned-review">
${renderSoftwareProfile(previous, software).replace(/<h1>(.*?)<\/h1>/, '<h2>$1 · versioned review</h2>')
  .replace('In the <a href="/software/">Software</a> catalogue as', 'Originally recorded as')
  .replace('Why Humanoid? installed nothing and ran no shared benchmark.', 'This review relies on documentation. See the lab for separately recorded runs.')}
</article>` : '';
    files.set(`${path.slice(1)}index.html`, page({
      title: `${entry.name}: capabilities, requirements and licence · whyhumanoid`,
      description: clip(entry.functioning.text), path, section: 'simulators',
      body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, entry.name]])}
${simulatorProfile(entry, atlas.reviewedAt, atlas)}
${review}`, head: (previous ? softwareHead() : '') + simulatorStyle() +
        (viewer ?
          `<link rel="stylesheet" href="/simulators/assets/rerun/viewer.css?v=${assetVersion('simulators/assets/rerun/viewer.css')}">
<script type="module" src="/${viewer}?v=${assetVersion(viewer)}"></script>` : ''),
    }));
  }
  const eco = atlas.ecosystem;
  if (eco) {
    const ecoHead = simulatorStyle() + `<script type="module" src="/simulators/assets/simulator-ecosystem.js?v=${assetVersion('simulators/assets/simulator-ecosystem.js')}"></script>\n`;
    files.set(`${PATHWAYS_PATH.slice(1)}index.html`, page({ title: 'Simulation pathways: from a first experiment to your own tools · whyhumanoid', description: 'Goal pathways through robot simulators: what to run first, why each step follows, what to carry forward and which transitions are not supported.', path: PATHWAYS_PATH, section: 'simulators', head: simulatorStyle(), body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, 'Pathways']])}\n${renderPathwaysIndex(eco)}` }));
    for (const w of eco.workflows) files.set(`${pathwayPath(w.id).slice(1)}index.html`, page({ title: `${w.title}: a simulation pathway · whyhumanoid`, description: clip(`${eco.vocabularies.goals.find((g) => g.id === w.goal).question} ${w.steps.length} steps with what each one establishes and what it does not.`), path: pathwayPath(w.id), section: 'simulators', head: simulatorStyle(), body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [PATHWAYS_PATH, 'Pathways'], [null, w.title]])}\n${renderPathway(eco, atlas, w)}` }));
    files.set(`${RECIPES_PATH.slice(1)}index.html`, page({ title: 'Simulator setup guides: tested and documented first steps · whyhumanoid', description: 'Versioned first steps for robosuite, ManiSkill, RoboCasa, gym-pybullet-drones, dm_control, Isaac Lab and more: where each runs, what to expect, and whether whyhumanoid ran it.', path: RECIPES_PATH, section: 'simulators', head: simulatorStyle(), body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, 'Setup guides']])}\n${renderRecipes(eco, atlas)}` }));
    files.set(`${LAYERS_PATH.slice(1)}index.html`, page({ title: 'Simulators: alternatives or complementary layers? · whyhumanoid', description: 'Check whether two robot simulation tools do the same job or work together, from documented relations and roles, before comparing them.', path: LAYERS_PATH, section: 'simulators', head: ecoHead, body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, 'Compare']])}\n${renderLayers(eco, atlas)}` }));
  }
  // Every dedicated lab ends with where to go next, derived from the same pathway records (SIM-R07).
  const labContinue = (name) => {
    if (!eco) return '';
    const ids = eco.experiences.filter((e) => !e.generated && e.routes.some((r) => r.path?.startsWith(`/simulators/labs/${name}/`))).map((e) => e.id);
    if (!ids.length) throw new Error(`Simulators lab ${name} has no experience in the ecosystem registry.`);
    return `\n<div class="page eco-continue-wrap">${renderContinue(eco, ids)}</div>`;
  };
  for (const name of simulatorLabs) {
    const { title, description, head, body } = simulatorLabPage(name);
    const path = `/simulators/labs/${name}/`;
    const labHead = head.replace(/(href|src)="([^"?]+)(?:\?[^"]*)?"/g, (original,attr,url)=>{
      if(/^(?:https?:|data:)/.test(url))return original;
      const asset=url.startsWith('/')?url.slice(1):`simulators/labs/${name}/${url.replace(/^\.\//,'')}`;
      return existsSync(new URL(asset,root))?`${attr}="${url}?v=${assetVersion(asset)}"`:original;
    });
    files.set(`simulators/labs/${name}/index.html`, page({
      title, description, path, section: 'simulators', wide: true, head: simulatorStyle() + labHead + simulatorWorkbenchAssets(),
      body: `${crumbs([['/', 'whyhumanoid'], ['/simulators/', 'Simulators'], [null, title.split(' · ')[0]]])}\n${body}${labContinue(name)}`,
    }));
  }
}

// Integrators (Javier, 24 Nov 2026): the provider directory, capability comparison, named projects and overview, from
// data/integrators/atlas.json (tools/export-integrators.mjs). Free in full; every profile lives on its company page.
function integratorsCategory(model) {
  const c = CATEGORIES_BY_ID.get('integrators');
  const atlas = model.integrators;
  const n = atlas.counts;
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
${renderIntegratorsCategory(atlas, { ...integratorLinks(model), index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badgeHtml: accessBadge(c) })}`;
  return catPage(c, model, body, `${n.providers} humanoid integrators and service providers (${n.humanoid} humanoid-specific)${n.general ? `, and ${n.general.providers} general robotics providers listed apart` : ''}: roles, services, platforms, stated territory, named projects and the evidence and limitations behind each claim. Free.`, {
    title: 'Integrators: who delivers humanoid integration, software, training and support · whyhumanoid',
    head: `<link rel="stylesheet" href="/assets/integrator-intelligence.css?v=${assetVersion('assets/integrator-intelligence.css')}">\n<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/integrators.css?v=${assetVersion('assets/integrators.css')}">\n<link rel="stylesheet" href="/assets/integrator-decision.css?v=${assetVersion('assets/integrator-decision.css')}">\n`,
    tail: `\n<script src="/assets/integrators.js?v=${assetVersion('assets/integrators.js')}" defer></script>\n<script type="module" src="/assets/integrator-decision.js?v=${assetVersion('assets/integrator-decision.js')}"></script>\n<script type="module" src="/assets/integrator-selection-ui.js?v=${assetVersion('assets/integrator-selection-ui.js')}"></script>`,
    wide: true,
  });
}

// Integrator evidence review (Javier, 7 Dec 2026): the decision method's eight criteria applied to every catalogue
// provider from the existing public sources (tools/integrator-assessments.mjs). A source review, never a project
// assessment, score or ranking; static and complete without JavaScript, filters in assets/integrator-assessments.js.
let assessmentsCache = null;
function integratorAssessmentsPage(model) {
  const a = assessmentsCache ??= readAssessments();
  return page({
    title: 'Integrator evidence review: what the sources show for each provider · whyhumanoid',
    description: assessmentsDescription(a), path: ASSESSMENTS_PATH, section: 'integrators', wide: true,
    head: `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/integrator-assessments.css?v=${assetVersion('assets/integrator-assessments.css')}">\n`,
    tail: `\n<script src="/assets/integrator-assessments.js?v=${assetVersion('assets/integrator-assessments.js')}" defer></script>`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/integrators/', 'Integrators'], [null, 'Evidence review']])}\n${renderAssessmentsPage(a, { companyPath: (id) => model.providerCompany.get(id)?.path ?? null })}`,
  });
}

// Robot Learning Data Atlas (Javier, 23 Nov 2026): the Datasets catalogue and its reported quantities, from the public
// snapshot data/datasets/atlas.json (tools/export-datasets.mjs). Loads the Atlas styles shared with /benchmarks/.
function datasetsCategory() {
  const c = CATEGORIES_BY_ID.get('datasets');
  const atlas = read('data/datasets/atlas.json');
  const n = atlas.counts;
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
${renderDataAtlas(atlas, { index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badge: accessBadge(c) })}`;
  return catPage(c, null, body, `Robot Learning Data Atlas: where ${n.resources} robot learning data resources come from, what they contain and how they can be used, with ${n.quantities} reported quantities from ${n.resources_with_quantities} of them. Free.`, {
    title: 'Robot Learning Data Atlas: where robot learning data comes from and how it can be used · whyhumanoid',
    head: `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/datasets.css?v=${assetVersion('assets/datasets.css')}">\n<link rel="stylesheet" href="/assets/data-supply.css?v=${assetVersion('assets/data-supply.css')}">\n`,
    tail: `\n<script src="/assets/datasets.js?v=${assetVersion('assets/datasets.js')}" defer></script>\n<script src="/assets/data-supply.js?v=${assetVersion('assets/data-supply.js')}" defer></script>`,
    wide: true,
  });
}

// Benchmark notation such as "F1@0.75", "Pass@1" or "policy=…@4.7" looks like an e-mail address to Cloudflare's e-mail
// address obfuscation, which rewrote it on the edge into "[email protected]" for readers and crawlers without
// JavaScript (Codex production check, 1 Dec 2026). The documented markers exclude this scientific content only; the
// site-wide setting and any real contact address elsewhere keep their protection.
// https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/
export const EMAIL_OFF = '<!--email_off-->';
export const EMAIL_ON = '<!--/email_off-->';
const emailOff = (html) => `${EMAIL_OFF}${html}${EMAIL_ON}`;

// Robotics Evaluation Atlas (Javier, 23 Nov 2026): the Benchmarks catalogue and selected source-reported results, from
// the public snapshot data/benchmarks/atlas.json (tools/export-benchmarks.mjs). Task Evaluation is no longer shown here.
function benchmarksCategory(model) {
  const c = CATEGORIES_BY_ID.get('benchmarks');
  const atlas = read('data/benchmarks/atlas.json');
  const n = atlas.counts;
  const profiles = profileLinks();
  const gapMap = renderBenchmarkGaps(atlas, model.cases, profiles);
  const identity = read('data/benchmarks/identity.json');
  const explorerSection = renderBenchmarkExplorer(atlas, identity) + renderEvidenceExpansion(atlas);
  const identitySection = renderIdentitySection(identity, atlas);
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
${emailOff(renderAtlas(atlas, { index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badge: accessBadge(c), profiles, gapMap, explorerSection, identitySection, featuredProfiles: benchmarkProfileSpecs().filter((p) => p.entry_label), dataUrl: `/data/benchmarks/atlas.json?v=${assetVersion('data/benchmarks/atlas.json')}` }))}`;
  return catPage(c, null, body, `Robotics Evaluation Atlas: what ${n.resources} robotics benchmark resources test, ${n.observations} source-reported model results from ${n.resources_with_results} of them, and where evidence is still missing. Free.`, {
    title: 'Humanoid robotics benchmark aggregator: AI results and comparisons · whyhumanoid',
    head: `<link rel="stylesheet" href="/assets/benchmark-evidence.css?v=${assetVersion('assets/benchmark-evidence.css')}">\n<link rel="stylesheet" href="/assets/benchmark-explorer.css?v=${assetVersion('assets/benchmark-explorer.css')}">\n<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/benchmark-results.css?v=${assetVersion('assets/benchmark-results.css')}">\n<link rel="stylesheet" href="/assets/benchmark-gaps.css?v=${assetVersion('assets/benchmark-gaps.css')}">\n<link rel="stylesheet" href="/assets/benchmark-identity.css?v=${assetVersion('assets/benchmark-identity.css')}">\n<link rel="stylesheet" href="/assets/deployment-operation.css?v=${assetVersion('assets/deployment-operation.css')}">\n`,
    tail: `\n<script src="/assets/benchmark-evidence-core.js?v=${assetVersion('assets/benchmark-evidence-core.js')}" defer></script>\n<script src="/assets/benchmark-evidence.js?v=${assetVersion('assets/benchmark-evidence.js')}" defer></script>\n<script src="/assets/benchmark-explorer.js?v=${assetVersion('assets/benchmark-explorer.js')}" defer></script>\n<script src="/assets/atlas-core.js?v=${assetVersion('assets/atlas-core.js')}" defer></script>\n<script src="/assets/atlas.js?v=${assetVersion('assets/atlas.js')}" defer></script>`,
    wide: true,
  });
}

// Benchmark results pages (1 Dec 2026): every observation of the Atlas on exactly one static page, crawlable and readable
// without JavaScript, /benchmarks/results/ and /benchmarks/results/<resource>/[<n>/] (assets/atlas-core.js paginates), so
// /benchmarks/ itself stays a summary and embeds no dataset.
export const benchmarkResultsPaths = () => resultsPaths(read('data/benchmarks/atlas.json'));
function benchmarkResultsPages() {
  const atlas = read('data/benchmarks/atlas.json');
  const n = atlas.counts;
  const out = new Map();
  const head = `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/benchmark-results.css?v=${assetVersion('assets/benchmark-results.css')}">\n`;
  out.set('benchmarks/results/index.html', page({
    title: 'Benchmark results: every source-reported observation of the Robotics Evaluation Atlas · whyhumanoid',
    description: clip(`All ${n.observations} source-reported robotics benchmark observations from ${n.resources_with_results} resources, with values on each source's scale, conditions, comparability groups and citations. Free.`),
    path: '/benchmarks/results/', section: 'benchmarks', wide: true,
    head: `${head}<link rel="stylesheet" href="/assets/deployment-operation.css?v=${assetVersion('assets/deployment-operation.css')}">\n`,
    body: `${crumbs([['/', 'whyhumanoid'], ['/benchmarks/', 'Benchmarks'], [null, 'Results']])}
<article class="entity atlas-page results-page">
${emailOff(renderResultsIndex(atlas))}
</article>`,
  }));
  // Evaluated configurations (WH-EVAL3, 7 Dec 2026): factors, dates, results and what can be compared, from the public
  // snapshot data/benchmarks/configurations.json only (tools/configurations-view.mjs).
  const evaluated = read('data/benchmarks/configurations.json');
  out.set(`${CONFIGURATIONS_PAGE.slice(1)}index.html`, page({
    title: 'Evaluated configurations: what was tested behind benchmark results · whyhumanoid',
    description: clip(`${evaluated.counts.configurations} evaluated configurations with eleven factors each (robot, hands, sensors, model, reasoning, harness, tools, adaptation, budgets, task), their dates, source-reported results and what they can and cannot be compared with. Free.`),
    path: CONFIGURATIONS_PAGE, section: 'benchmarks', wide: true, head,
    body: `${crumbs([['/', 'whyhumanoid'], ['/benchmarks/', 'Benchmarks'], [null, 'Evaluated configurations']])}
<article class="entity atlas-page results-page cfg-page">
${emailOff(renderConfigurations(evaluated))}
</article>`,
  }));
  // A results page whose rows include results with a documented configuration points to them, and to the Planner draft.
  const configured = new Set(evaluated.results.filter((r) => r.configuration_id).map((r) => r.id));
  const configuredNote = (p) => {
    const ids = p.runs.flatMap((run) => run.rows).map((r) => r.id).filter((id) => configured.has(id));
    return ids.length ? `<aside class="cfg-note"><p>${ids.length} ${ids.length === 1 ? 'result on this page has' : 'results on this page have'} a documented evaluated configuration: ${ids.map((id) => `<a href="${CONFIGURATIONS_PAGE}#${esc(id)}">${esc(id)}</a>`).join(', ')}. See the factors behind each, what it can be compared with, and plan a private acceptance trial from it in Planner.</p></aside>\n` : '';
  };
  const profiles = profileLinks();
  for (const res of resultPages(atlas)) {
    for (const p of res.pages) {
      const paged = res.pages.length > 1 ? `, page ${p.n} of ${res.pages.length}` : '';
      out.set(`${p.path.slice(1)}index.html`, page({
        title: `${res.name} benchmark results${paged}: source-reported observations · whyhumanoid`,
        description: clip(`${res.total} source-reported ${res.name} benchmark observations${res.pages.length > 1 ? ` (${p.first} to ${p.last} on this page)` : ''}, with values on the source's scale, conditions, comparability groups and citations. Free.`),
        path: p.path, section: 'benchmarks', wide: true, head,
        // The breadcrumb carries the benchmark name (for example "pass@8"), so the marker covers it too.
        body: emailOff(`${crumbs([['/', 'whyhumanoid'], ['/benchmarks/', 'Benchmarks'], ['/benchmarks/results/', 'Results'], [null, res.pages.length > 1 ? `${res.name}, page ${p.n}` : res.name]])}
<article class="entity atlas-page results-page">
${configuredNote(p)}${renderResultsPage(atlas, res, p, profiles)}
</article>`),
      }));
    }
  }
  return out;
}

// Benchmark profiles (Javier, 30 Nov 2026): one page per reviewed benchmark at /benchmarks/<slug>/, built only from the
// public Atlas snapshot and tools/benchmark-profiles.json (tools/benchmark-profile-view.mjs). Readable without JavaScript;
// assets/benchmark-profile.js only switches the matrix between its two views.
const benchmarkProfileSpecs = () => readProfileSpecs();
export const benchmarkProfilePaths = () => benchmarkProfileSpecs().map((p) => benchmarkProfilePath(p.slug));
const profileLinks = () => Object.fromEntries(benchmarkProfileSpecs().map((p) => [p.benchmark_id, benchmarkProfilePath(p.slug)]));
function benchmarkProfilePages() {
  const atlas = read('data/benchmarks/atlas.json');
  const out = new Map();
  for (const spec of benchmarkProfileSpecs()) {
    const { html, description } = renderBenchmarkProfile(atlas, spec);
    const path = benchmarkProfilePath(spec.slug);
    const name = atlas.benchmarks.find((b) => b.id === spec.benchmark_id).name;
    const body = emailOff(`${crumbs([['/', 'whyhumanoid'], ['/benchmarks/', 'Benchmarks'], [null, name]])}
<article class="entity bp-page">
${html}
</article>`);
    out.set(`${path.slice(1)}index.html`, page({ title: `${name} ${spec.version ? `(${spec.version.replace(`${name} `, '')}) ` : ''}benchmark profile: protocol, results and failures · whyhumanoid`, description, path, body, section: 'benchmarks', wide: true,
      head: `<link rel="stylesheet" href="/assets/benchmark-profile.css?v=${assetVersion('assets/benchmark-profile.css')}">\n`,
      tail: `\n<script src="/assets/benchmark-profile.js?v=${assetVersion('assets/benchmark-profile.js')}" defer></script>` }));
  }
  return out;
}

function investmentCategory(model) {
  const c = CATEGORIES_BY_ID.get('investment');
  const { meta } = model.directory('stocks');
  const company = new Map(model.companies.flatMap((co) => (co.listings || []).map((l) => [l, co])));
  const funded = model.robots.filter((rb) => known(rb.record.Valuation) || known(rb.record.Rounds) || known(rb.record.Investors));
  const titles = caseTitles(model.cases);
  const records = new Map(model.cases.map(k => [k.id, k]));
  const casesFor = r => [...new Set(model.depPreview.filter(d =>
    [d.organization_name,d.manufacturer].some(n => n && n.toLowerCase() === r.name.toLowerCase())
  ).map(d => records.get(d.deployment_id ?? d.record_id)).filter(Boolean))].map(k =>
    `<a href="${casePath(k)}">${esc(titles.get(k.slug))}</a>`);
  const body = `${categoryHead({...c, gap:'Funding history covers selected events. Individual maker profiles also record valuations, rounds and investors where available.'}, model)}
<nav class="jump" aria-label="Investment guide"><a href="#landscape">Investment landscape</a><a href="#technology">Technology &amp; bottlenecks</a><a href="#exposure">Humanoid exposure</a><a href="#hypotheses">Sector hypotheses</a><a href="#emerging">Emerging opportunities</a><a href="#investor-glossary">Investor glossary</a><a href="#desk">Listed companies</a><a href="#comparator">Compare</a><a href="#theses">Theses</a><a href="#etf-comparator">ETFs</a><a href="#funding-history">Funding</a></nav>
${renderThesisOffer()}
${decisionLink('investment','ISRG · Read the operating and investment analysis')}
${universalLink('investment','TER · Follow the Robotics segment from 2015')}
<p class="co-news-jump"><a href="/companies/tesla/investment/">TSLA · What investors can measure about Optimus ↗</a></p>
${renderInvestmentDesk(DESK, { casesFor, rows: model.stocks, companyOf: (r) => company.get(r), fundingEvents: FUNDING.events.length, etf: true })}
${ETF4 ? renderEtfOverlap4(ETF4.x, { pathOf: etfPathOf(model, ETF4.x), archive: etfArchive(), history: etfHistory(ETF4.x.as_of), selector: renderEtfLandingSelector(ETF_PAIRS, { pathOfSource: etfPathOfSource(model) }) }) : renderEtfOverlap(ETF, { pathOf: etfPathOf(model) })}
${renderFundingTracker(FUNDING)}
<section id="funding"><h2>Funding recorded for humanoid makers <span class="dim">(${funded.length} robots)</span></h2>${dirTable(funded.sort((a, b) => a.lab.localeCompare(b.lab)), [['Robot', (rb) => `<a href="${rb.path}">${esc(rb.name)}</a> <span class="dim">by ${esc(rb.lab)}</span>`], ['Valuation', (rb) => fundingValue(rb.record.Valuation)], ['Rounds', (rb) => text(rb.record.Rounds)], ['Investors', (rb) => text(rb.record.Investors)]])}
<p class="key">From the free Humanoids catalogue, as recorded with its sources on each robot page.</p></section>
<p class="meta">Snapshots: Stocks ${esc(String(model.previewSnapshot).slice(0, 10))}, Humanoids ${esc(model.snapshot)}.</p>`;
  return catPage(c, model, body, `${meta.entries_total} listed companies exposed to humanoid robotics, ${DESK.theses.length} dated investment theses from their publishers, market data and the funding recorded for ${funded.length} humanoid robots, free.`, { head: `<link rel="stylesheet" href="/assets/value-chain.css?v=${assetVersion('assets/value-chain.css')}"><link rel="stylesheet" href="/assets/investment-guide.css?v=${assetVersion('assets/investment-guide.css')}">${investmentHead()}${etfHead()}${etfSelHead()}${fundingHead()}`, tail: `${investmentTail(false)}${fundingTail()}${etfTail()}`, wide: true });
}

// Other Robots (Javier, 1 Dec 2026, phase 1): once the reviewed atlas is published (data/other-robots/atlas.json,
// tools/export-other-robots.mjs), /other-robots/ is the task-led landing (tools/other-robots-view.mjs) and the legacy
// list moves to /other-robots/archive/. Until then the page keeps the legacy list. Legacy entry pages keep their
// addresses either way.
let orCache;
const orSnapshot = () => (orCache ??= existsSync(new URL('data/other-robots/atlas.json', root)) ? read('data/other-robots/atlas.json') : null);
const orHead = () => `<link rel="stylesheet" href="/assets/other-robots.css?v=${assetVersion('assets/other-robots.css')}">\n`;
const orDesignHead = () => orHead() + `<link rel="stylesheet" href="/assets/other-robots-design.css?v=${assetVersion('assets/other-robots-design.css')}">\n`;
const orTail = () => `\n<script src="/assets/other-robots.js?v=${assetVersion('assets/other-robots.js')}" defer></script>`;
// Commercial offers (2 Dec 2026): /offers/ and /offers/<slug>/ from data/commercial-offers/atlas.json once it is
// published (tools/export-offers.mjs). References link to the robot, Other Robots and Integrators pages they resolve to.
let offersCache;
function offersFor(model) {
  if (offersCache !== undefined) return offersCache;
  const snap = readOffersAtlas();
  if (!snap) return (offersCache = null);
  const or = orModel(model);
  return (offersCache = offersModel(snap, {
    modelPath: (r) => {
      if (r.kind === 'humanoid') { const rb = model.robotById.get(r.id); return rb ? { path: rb.path, label: `${rb.name} by ${rb.lab}` } : null; }
      const x = or?.modelsById.get(r.id);
      return x ? { path: x.path, label: [x.manufacturer, x.name, x.version].filter(Boolean).join(' ') } : null;
    },
    providerPath: (ref) => {
      const [kind, id] = String(ref).split(/:(.*)/s);
      if (kind === 'integrator') return model.providerCompany.get(id)?.path ?? null;
      if (kind === 'other_provider') return or?.byId.get(id)?.path ?? null;
      return null;
    },
  }));
}
// Offer pages: the offers index, one page per offer.
function offerPages(model) {
  const m = offersFor(model);
  if (!m) return [];
  const head = `<link rel="stylesheet" href="/assets/offers.css?v=${assetVersion('assets/offers.css')}">\n`;
  const tail = `\n<script src="/assets/offers.js?v=${assetVersion('assets/offers.js')}" defer></script>`;
  const out = [['offers/index.html', page({ title: 'Commercial offers: buy, rent, RaaS or robot-delivered services · whyhumanoid', description: `${m.offers.length} ways to get robot work done, as their sources state them: purchase, rental, robots as a service and robot-delivered services, with charges, responsibilities, territory and sources. No ranking.`, path: OFFERS_PATH, body: `${crumbs([['/', 'whyhumanoid'], [null, 'Commercial offers']])}${renderOffersIndex(m)}\n<p class="key">Related answers: <a href="/answers/purchase-rental-raas-and-robotized-services/">How do purchase, rental, RaaS and robotized services differ?</a> · <a href="/answers/where-to-buy-or-rent-a-humanoid-robot-in-spain/">Where can I buy or rent a humanoid robot in Spain?</a></p>`, head, tail })]];
  for (const o of m.offers) out.push([`${o.path.slice(1)}index.html`, page({ title: `${o.v.title}: ${o.v.provider_name} offer · whyhumanoid`, description: clip(`${o.v.provider_name}: ${o.v.modality_label ?? ''} for ${o.v.task_description ?? o.v.task_ref ?? 'robot work'}. Charges, who does what, territory, sources and what is still unknown.`), path: o.path, body: `${crumbs([['/', 'whyhumanoid'], [OFFERS_PATH, 'Commercial offers'], [null, o.v.title]])}${renderOfferPage(m, o)}`, head, type: 'article' })]);
  return out;
}
// Offer links on a company or robot page: offers whose provider or listed model is that page's.
function offerLinksHtml(model, { company = null, robot = null }) {
  const m = offersFor(model);
  if (!m) return '';
  const list = m.offers.filter((o) => (company && m.providerPath(o.v.provider_ref) === company.path) || (robot && (o.v.model_refs ?? []).some((r) => (robot.kind ?? 'humanoid') === r.kind && r.id === robot.id)));
  if (!list.length) return '';
  return `<section id="offers"><h2>Commercial offers</h2><ul class="links">${list.map((o) => `<li><a href="${o.path}">${esc(o.v.title)}</a> <span class="dim">${esc(o.summary.modality_text)}${o.v.provider_name && robot ? `, ${esc(o.v.provider_name)}` : ''}</span></li>`).join('')}</ul><p class="key">As their sources state them, with charges, responsibilities and gaps on each offer page. Not a quotation or a recommendation.</p></section>`;
}

let orModelCache;
function orModel(model, registry = readRegistry()) {
  const snap = orSnapshot();
  if (!snap) return null;
  return (orModelCache ??= otherRobotsModel(snap, {
    registry: registry.other_robot_atlas ?? {},
    legacy: model.otherRobots.map((r) => ({ path: r.path, name: r.name, list: r.list })),
    integratorName: (path) => model.integrators.providers.find((p) => model.providerCompany.get(p.id)?.path === path)?.name ?? null,
    companyPaths: new Set(model.companies.map((c) => c.path)),
  }));
}
const legacyCounts = (model) => ({ total: model.otherRobots.length, other: model.otherRobots.filter((r) => r.list === 'other_robot').length, edu: model.otherRobots.filter((r) => r.list === 'edubot').length });
const archiveHead = () => `<link rel="stylesheet" href="/assets/other-archive.css?v=${assetVersion('assets/other-archive.css')}">\n`;
const archiveTail = () => `\n<script src="/assets/other-archive.js?v=${assetVersion('assets/other-archive.js')}" defer></script>`;
function otherRobotsArchive(model, { asCategory }) {
  const c = CATEGORIES_BY_ID.get('other-robots');
  const { meta } = model.directory('other-robots');
  const cols = [['Name', (r) => `<a href="${r.path}">${esc(r.name)}</a>`], ['Description as recorded', descr]];
  const lists = [['other_robot', 'Other robots'], ['edubot', 'Educational robots']];
  const tables = !asCategory ? archiveView(orModel(model), lists, model.otherRobots, dirTable, cols) : lists.map(([l, label]) => { const sel = model.otherRobots.filter((r) => r.list === l); return `<section><h2>${label} <span class="dim">(${sel.length})</span></h2>${dirTable(sel, cols)}</section>`; }).join('');
  if (asCategory) {
    const body = `${categoryHead(c, model)}
<p>All ${counted(meta)}, free, each with its own page.</p>
${tables}
<p class="meta">Snapshot ${esc(String(model.previewSnapshot).slice(0, 10))}.</p>`;
    return catPage(c, model, body, `${counted(meta)} non-humanoid, service and educational robots tracked by Why Humanoid?, free, each with its own page.`);
  }
  const body = `${crumbs([['/', 'whyhumanoid'], [OR_PATH, 'Other Robots'], [null, 'Archive']])}
<article class="entity">
<p class="kicker">Other Robots · archive</p>
<h1>The earlier Other Robots list</h1>
<p class="lede">All ${counted(meta)} of the earlier list, free, each at its own address: ${legacyCounts(model).other} general entries and ${legacyCounts(model).edu} educational robots, with their descriptions as recorded. Some name a maker, a project or a kit rather than a robot model. The researched models, cases and providers are on <a href="${OR_PATH}">Other Robots</a>.</p>
<nav class="orx-directories" aria-label="Education"><span>Learning and teaching</span><a href="${EDUCATION_PATH}">Education: search both collections</a></nav>
${tables}
<p class="meta">Snapshot ${esc(String(model.previewSnapshot).slice(0, 10))}.</p>
</article>`;
  return page({ title: 'Other Robots archive: the earlier list of other and educational robots · whyhumanoid', description: clip(`All ${counted(meta)} of the earlier Other Robots list: other robots and educational robots, each with its own page.`), path: OR_PATHS.archive, body, section: 'other-robots', head: archiveHead(), tail: archiveTail() });
}
function otherRobotsCategory(model) {
  const m = orModel(model);
  if (!m) return otherRobotsArchive(model, { asCategory: true });
  const c = CATEGORIES_BY_ID.get('other-robots');
  const head = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity orx">
<p class="kicker">Category ${CATEGORIES.indexOf(c) + 1} of ${CATEGORIES.length}${accessBadge(c)}</p>
<h1>Other Robots. <em>Automate today. Build towards humanoids.</em></h1>
<p class="lede">Explore specialised robots, mobile manipulators and the systems that could work alongside humanoids. Compare tasks, deployment evidence and integration requirements to plan your next step.</p>
${universalLink('','Universal Robots · Plan a production cell')}`;
  const body = renderLanding(m, { legacyCounts: legacyCounts(model), head });
  return page({ title: 'Other Robots: specialised robots and mobile manipulators by task · whyhumanoid', description: clip(`Specialised robots, mobile manipulators and systems that work alongside humanoids, by task: ${m.models.length} models, ${m.cases.length} cases and ${m.providers.length} providers with sources. Free.`), path: c.path, body: `${body}\n</article>`, section: c.id, head: orDesignHead(), tail: orTail(), wide: true });
}
// The section's own pages once the atlas is published.
function otherRobotsAtlasPages(model) {
  const out = new Map();
  const m = orModel(model);
  if (!m) return out;
  const wrap = (path, crumbsList, title, description, body, type = 'website', extraHead = '') => out.set(`${path.slice(1)}index.html`, page({ title: `${title} · whyhumanoid`, description: clip(description), path, type, section: 'other-robots', head: orDesignHead() + extraHead, tail: orTail(), wide: true, body: `${crumbs([['/', 'whyhumanoid'], [OR_PATH, 'Other Robots'], ...crumbsList])}\n<article class="entity orx">\n${body}\n</article>` }));
  out.set(`${OR_PATHS.archive.slice(1)}index.html`, otherRobotsArchive(model, { asCategory: false }));
  out.set(`${EDUCATION_PATH.slice(1)}index.html`, educationPage(model, m));
  for (const f of m.families) wrap(f.path, [[null, f.title]], `${f.title}: models, cases and providers`, `${f.title}: ${f.overview}`, renderFamily(m, f));
  wrap(OR_PATHS.models, [[null, 'Models']], 'Other Robots models: specialised robots and mobile manipulators', `${m.models.length} researched robot models beyond humanoids, by task and family, with their sources.`, renderModelsDirectory(m));
  wrap(OR_PATHS.cases, [[null, 'Cases']], 'Other Robots cases: documented uses of specialised robots', `${m.cases.length} cases of specialised robots from public sources, with status, who reports them and their limits.`, renderCasesPage(m));
  wrap(OR_PATHS.providers, [[null, 'Providers']], 'Other Robots providers: makers, integrators and services', `${m.providers.length} providers of specialised robots by role, platform and territory as their sources state them.`, renderProvidersPage(m));
  for (const x of m.models.filter((y) => y.kind === 'page')) {
    const purchases = renderPurchaseOptions(marketplaceListings(x.model_id));
    wrap(x.path, [[OR_PATHS.models, 'Models'], [null, x.name]], `${x.name} by ${x.manufacturer}: tasks, cases and sources`, `${x.name} by ${x.manufacturer}: ${x.tasks.map((t) => t).join(', ')}; architecture, control, availability, cases and providers as the sources state them.`, `${x.model_id==='OR-M-UR20'?universalLink('cases','Universal Robots · See the UR20 at work','#lookup=tasks&q=UR20'):''}${renderModelPage(m, x, { purchases, deployments: robotScopeSnapshot() ? modelDeploymentsHtml(robotScopeSnapshot(), x.model_id, { name: x.name }) : '' })}${offerLinksHtml(model, { robot: { kind: 'other_robot_model', id: x.model_id } })}`, 'article', purchases ? routesHead() : '');
  }
  for (const sc of m.scenarios) wrap(sc.path, [[`${OR_PATH}#workflows`, 'Workflows'], [null, sc.title]], `${sc.title}: ${sc.status} workflow`, `${sc.title}: task, robot or person, handoff, exception and oversight, step by step. ${sc.status === 'conceptual' ? 'A conceptual workflow, not a documented deployment.' : 'Documented by a related case.'}`, renderWorkflow(m, sc), 'article');
  return out;
}
// Education (22 Dec 2026): /other-robots/education/, a curated resource index in two separate sections, the open
// projects of data/education/projects.json and the educational entries of the earlier list, linked to their own pages
// (tools/education-view.mjs). Static and usable without JavaScript; assets/education.js adds search, filters and compare.
const eduHead = () => `<link rel="stylesheet" href="/assets/education.css?v=${assetVersion('assets/education.css')}">\n`;
const eduTail = () => `\n<script src="/assets/education.js?v=${assetVersion('assets/education.js')}" defer></script>`;
function educationPage(model, m) {
  const projects = read('data/education/projects.json');
  const archive = model.otherRobots.filter((r) => r.list === 'edubot');
  const known = new Set([...model.robots.map((r) => r.path), ...model.companies.map((c) => c.path), ...model.otherRobots.map((r) => r.path), ...otherRobotsPaths(m)]);
  const body = renderEducation({ projects, archive, knownPath: (p) => known.has(p) });
  const n = Array.isArray(projects) ? projects.length : projects?.projects?.length ?? 0;
  return page({
    title: 'Education: open robot projects and educational robots to compare · whyhumanoid',
    description: clip(educationDescription(n, archive.length)),
    path: EDUCATION_PATH, section: 'other-robots', head: eduHead(), tail: eduTail(), wide: true,
    body: `${crumbs([['/', 'whyhumanoid'], [OR_PATH, 'Other Robots'], [null, 'Education']])}\n<article class="entity edu">\n${body}\n</article>`,
  });
}
// A legacy entry page that already IS a researched model shows its profile; one that a model only names (often its
// maker) points to the model's own page and says what kind of entry it is.
function orEntryHtml(r, model) {
  const m = orModel(model);
  if (!m) return '';
  // The page's own model profile (an entry that IS that model), then the models explicitly related to the entry.
  const same = m.models.find((x) => x.kind === 'legacy' && x.path === r.path);
  return `${same ? renderModelProfile(m, same, { asSection: true }) : ''}${renderLegacyRelated(m, r.path)}`;
}
function otherRobotPage(r, model) {
  const so101 = r.path === '/other-robots/so-arm101/';
  const lesson = so101 ? readFileSync(new URL('tools/so101-build.html', root), 'utf8').trim() : '';
  const lessonHead = so101 ? `<link rel="stylesheet" href="/assets/so101.css?v=${assetVersion('assets/so101.css')}">\n` : '';
  const lessonTail = so101 ? `\n<script src="/assets/so101.js?v=${assetVersion('assets/so101.js')}" defer></script>` : '';
  const label = r.list === 'edubot' ? 'Educational robot' : 'Other robot';
  const content = orEntryHtml(r, model);
  const ownProfile = content.includes('id="model-profile"');
  const general = r.list === 'other_robot';
  const archiveNav = general ? archiveNavigation(orModel(model), r, String(model.previewSnapshot).slice(0, 10)) : '';
  const summary = nz(r.description) ? `${r.label}: ${r.description}` : `${r.label} is in the Other Robots category of Why Humanoid?.`;
  const body = `${crumbs([['/', 'whyhumanoid'], ['/other-robots/', 'Other Robots'], [null, r.name]])}
<article class="entity">
<p class="kicker">${label}</p>
<h1>${esc(r.name)}</h1>${so101 ? '\n<p><a href="#build">Build the SO-101 base →</a> &nbsp; Interactive lesson · Stage 01</p>' : ''}
<p class="lede">${nz(r.description) ? text(r.description) : '<span class="na">No description recorded.</span>'}</p>
${r.path==='/other-robots/intuitive/'?decisionLink('systems','Intuitive · Compare da Vinci and Ion')+'\n':''}${archiveNav}<section><h2>Key facts</h2>${kv([['List', esc(label)], ['Website', nz(r.url) ? ext(r.url) : '<span class="na">Not recorded</span>']])}</section>
${content}<p class="meta">As recorded in the Other Robots list, data as of ${esc(String(model.previewSnapshot).slice(0, 10))}. Free.</p>
</article>${so101 ? '\n' + lesson : ''}`;
  return page({ title: `${r.label}: ${label.toLowerCase()} · whyhumanoid`, description: clip(summary), path: r.path, body, type: 'article', section: 'other-robots', head: (ownProfile ? orDesignHead() : content ? orHead() : '') + (general ? archiveHead() : '') + lessonHead, tail: (ownProfile ? orTail() : '') + lessonTail });
}

// ---------- Reports (Javier, 23 Nov 2026): Why Humanoid? analyses and a reviewed catalogue of external reports ----------
// Research Conclusions Atlas (Javier, 24 Nov 2026): the reports, their findings and the coverage matrix, from the public
// snapshot data/reports/atlas.json (tools/export-reports.mjs, validated against the master and the originals). Every
// report keeps its address; its page id is the key of the permanent-address registry.
// Catalogue records that are not a physical humanoid robot by their own record (tools/catalogue-classification.json,
// 25 Nov 2026): labelled where they appear, page and address kept. Every quoted excerpt must still be in the record.
const CLASSIFICATION = new Map(read('tools/catalogue-classification.json').records.map((c) => [c.id, c]));
function classificationOf(rb) {
  const c = CLASSIFICATION.get(rb.id);
  if (!c) return null;
  for (const e of c.excerpts) if (!String(rb.record[e.field] ?? '').includes(e.text)) throw new Error(`tools/catalogue-classification.json: record ${rb.id} field "${e.field}" no longer contains "${e.text}"`);
  return c;
}
const REPORTS_ATLAS = read('data/reports/atlas.json');
const REPORTS = REPORTS_ATLAS.reports;
export const reportPath = (r) => `/reports/${r.slug}/`;
export const publishedReports = () => REPORTS;
const reportsHead = () => `<link rel="stylesheet" href="/assets/atlas.css?v=${assetVersion('assets/atlas.css')}">\n<link rel="stylesheet" href="/assets/reports.css?v=${assetVersion('assets/reports.css')}">\n`;
const reportsTail = () => `\n<script src="/assets/reports-core.js?v=${assetVersion('assets/reports-core.js')}" defer></script>\n<script src="/assets/reports.js?v=${assetVersion('assets/reports.js')}" defer></script>`;
function reportsCategory(model) {
  const c = CATEGORIES_BY_ID.get('reports');
  const n = REPORTS_ATLAS.counts;
  const body = `${crumbs([['/', 'whyhumanoid'], [null, c.label]])}
<article class="entity atlas-page">
<nav class="cs-index" aria-label="Company research"><p class="key"><strong>Company research</strong></p>
${decisionLink('','Intuitive Surgical · Hospital purchasing and investment')}
${universalLink()}
<p class="co-news-jump"><a href="/companies/tesla/">Tesla · Optimus, its factories and its economics ↗</a></p></nav>
${renderReportsAtlas(REPORTS_ATLAS, { index: CATEGORIES.indexOf(c) + 1, total: CATEGORIES.length, badge: accessBadge(c) })}`;
  return catPage(c, model, body, `Research Conclusions Atlas: what ${n.reports} research reports on humanoid robots agree on, where they diverge and which assumptions drive their numbers. ${n.findings} findings, ${n.findings_checked} checked against the originals. Free.`, {
    title: 'Research · Reports, evidence and comparisons · whyhumanoid',
    head: reportsHead(),
    tail: reportsTail(),
    wide: true,
  });
}
function externalReportPage(r) {
  const fs = REPORTS_ATLAS.findings.filter((f) => f.report === r.id);
  const body = `${crumbs([['/', 'whyhumanoid'], ['/research/', 'Research'], [null, r.title]])}
<article class="entity rp-page">
${renderReportPage(REPORTS_ATLAS, r)}
</article>`;
  return page({ title: `${r.title} (${r.publisher}, ${String(r.published).slice(0, 4)}): findings · whyhumanoid`, description: clip(`${r.title}, by ${r.publisher}: scope, access and ${fs.length} findings, each with its page in the original, units, years and check. ${r.scope}`), path: reportPath(r), body, type: 'article', section: 'reports', head: reportsHead(), tail: reportsTail() });
}

const servicesHead = () => `<link rel="stylesheet" href="/assets/services.css?v=${assetVersion('assets/services.css')}">\n`;
const diversificationReportHead = () => `<link rel="stylesheet" href="/assets/diversification-report.css?v=${assetVersion('assets/diversification-report.css')}">\n`;
function plannerServicePage() {
  return page({ title: 'Planner · Private deployment planning · whyhumanoid', description: 'Research robotics with complete Deployments data, free, and build your own deployment plan in a private Planner case. Existing subscriptions and delivered reports keep their full Planner.', path: '/planner/', body: `${crumbs([['/', 'whyhumanoid'], [null, 'Planner']])}${plannerServiceBody()}`, head: servicesHead() });
}
function reportsServicePage() {
  const atlas = renderReportsAtlas(REPORTS_ATLAS, { index: CATEGORIES.length, total: CATEGORIES.length, badge: '' });
  const legacyHashes = [...new Set([...atlas.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))];
  return page({ title: 'Reports · Company-specific robotics research · whyhumanoid', description: 'Commission a robot integration diagnostic or an industrial diversification package for EUR 1,000 plus VAT per company, by bank transfer. Source-linked analysis and practical next steps, no subscription required.', path: '/reports/', body: `${crumbs([['/', 'whyhumanoid'], [null, 'Reports']])}${reportsServiceBody({ samples: palletisingReportSamples(), legacyHashes })}`, head: servicesHead() + diversificationReportHead(), tail: `<script src="/assets/service-pages.js?v=${assetVersion('assets/service-pages.js')}" defer></script>` });
}

// Industrial diversification campaign pages in English and Spanish (WH-DIVERSIFICATION-ES-20261216): indexed and in the
// sitemap once the scope request opens (diversificationIndexable); payment stays closed in the server until EUR exists.
function diversificationPages() {
  const head = servicesHead() + diversificationReportHead() + `<link rel="stylesheet" href="/assets/diversification-campaign.css?v=${assetVersion('assets/diversification-campaign.css')}">\n`;
  const alternates = { en: DV_PATHS.en, es: DV_PATHS.es, 'x-default': DV_PATHS.en };
  return ['en', 'es'].map((lang) => {
    const t = DV_COPY[lang];
    const path = DV_PATHS[lang];
    const pdf = DV_PDF_PATHS[lang].slice(1);
    const pdfHref = DV_GATES.casebookPdf ? `/${pdf}?v=${assetVersion(pdf)}` : null;
    const body = `${crumbs([['/', 'whyhumanoid'], ['/reports/', t.crumbs[0]], [null, t.crumbs[1]]])}${diversificationPageBody(lang, { pdfHref, sampleHref: `${DV_SAMPLE_PDF}?v=${assetVersion(DV_SAMPLE_PDF.slice(1))}` })}`;
    return [`${path.slice(1)}index.html`, page({ title: t.title, description: t.description, path, body, head, lang, alternates, noindex: !diversificationIndexable() })];
  }).concat([[`${DV_REQUEST_PATH_ES.slice(1)}index.html`, page({
    // The Spanish request page: a private form behind sign-in, so it is not indexed.
    title: DV_REQUEST_TITLE, description: DV_REQUEST_DESCRIPTION, path: DV_REQUEST_PATH_ES, lang: 'es', noindex: true, head: head + '<meta name="referrer" content="no-referrer">\n',
    body: `${crumbs([['/', 'whyhumanoid'], ['/reports/', 'Informes'], [DV_PATHS.es, 'Diversificación industrial'], [null, 'Solicitud']])}${requestPageBody()}`,
    tail: `<script src="/assets/dv-solicitud.js?v=${assetVersion('assets/dv-solicitud.js')}" defer></script>`,
  })]]);
}

// /subscribe/ (access decision of 22 Dec 2026): a compatible address that no longer sells subscriptions. It says what
// is free, helps existing subscribers with their contract and Planner, and points to the two custom reports.
const REPORT_PAGES = { 'humanoid-adoption-assessment': '/robot-deployment-report/', 'component-manufacturing-study': DV_PATHS.en };
function subscribePage(model) {
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Access and Reports']])}
<article class="entity"><p class="kicker">Access and custom reports</p><h1>Access and Reports</h1>
<p class="lede">The whole catalogue is free, including complete Deployments with every case and its history. New subscriptions are not on sale. If you need research prepared for your company, choose one of the two custom reports.</p>
<section id="data"><h2>Free data, on the web and for your agents</h2><p>Every category, including complete Deployments and Components, needs no account on the website, in the app, through the API, MCP and the command-line tool. Each case opens in full at its page in the app. The private <a href="/planner/">Planner</a> keeps your own case.</p><p><a href="/deployments/">Explore Deployments →</a> · <a href="/agents/">Connect an agent →</a></p></section>
<section id="access"><h2>Existing subscribers</h2><p>Your subscription keeps its contract, currency, renewal and Planner rights. Sign in with the email you used to subscribe to open your Planner and manage your account. Private Planner projects, watchlists and API keys stay private to your account, and permissions for private projects are chosen separately and can be revoked.</p><p><a href="/app/#planner">Open your Planner →</a> · <a href="/planner/#questions">Questions about existing subscriptions →</a></p></section>
<section id="cancel"><h2>Renewal and cancellation</h2><p>Cancel renewal at any time in your account and retain access until the end of the paid year. Existing subscribers retain their contract and currency.</p><p>Need help? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p></section>
<section id="reports"><h2>Reports: we prepare the analysis</h2><p>Company-specific research, as a separate one-off purchase. No subscription is required. Review the report's scope and conditions before payment.</p>${SERVICES.filter(s => REPORT_PAGES[s.id]).map(s => `<div id="report-${s.id}"><h3>${esc(s.name)}</h3><p>${esc(s.summary)}</p>${s.id === 'component-manufacturing-study' ? `<details><summary>What the diversification report covers</summary>${diversificationReportDetails()}</details>` : ''}<p><a href="${REPORT_PAGES[s.id]}">View this report and start your request →</a></p></div>`).join('')}<p><a href="/reports/">Deliverables, examples, prices and report account access →</a></p></section>
</article>`;
  return page({ title: 'Access and Reports · whyhumanoid', description: 'The Why Humanoid? catalogue is free, including complete Deployments. Help for existing subscribers, and two company-specific Reports as one-off services: the integration diagnostic and the industrial diversification package at EUR 1,000 plus VAT per company.', path: '/subscribe/', body, head: `<link rel="stylesheet" href="/assets/subscribe.css?v=${assetVersion('assets/subscribe.css')}">\n${diversificationReportHead()}` });
}

// ---------- agents (25 Nov 2026; free catalogue for agents since 22 Dec 2026): the API, MCP and the command-line tool ----------
const code = (s) => `<pre class="code"><code>${esc(s)}</code></pre>`;
function agentsPage() {
  const supplierGuide = read('data/datasets/atlas.json').data_supply?.providers.length ? `<section id="data-supply"><h2>Data providers and conditions</h2><p>The public Datasets atlas includes <code>data_supply.providers</code>: source-reviewed provider services, capture methods, signals, access conditions, linked resource IDs and explicit unknowns. Read it with <code>get_atlas {"name":"datasets"}</code> or <code>GET /v1/atlases/datasets</code>. Provider offers are claims, not tested performance or current availability. <a href="/datasets/#data-supply">Explore the provider profiles</a>.</p></section>` : '';
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Agents']])}
<article class="entity">
<p class="kicker">For your software agents</p>
<h1>Use the catalogue from your agents</h1>
${supplierGuide}
<p class="lede">Your agents can read Why Humanoid? the way you do: the whole catalogue, including complete Deployments with every case and its history, without any key or charge.</p>
<section id="outcome-data"><h2>Deployment objectives and results</h2><p>The <a href="/assets/deployment-graphics/outcomes.json">case reviews in JSON</a> use the slug in each deployment URL. Each entry separates the target, reported evidence, comparison and any attributed explanation. Empty fields mean the review could not establish that information. Check scope, units, dates and robot version before comparing results. A human baseline, an order and a future fleet ceiling are different from an operating threshold. The optional <a href="/deployments/#research-notes">research</a> object contains a topic, title, question, proposed check and calculation. Calculations illustrate assumptions and thresholds. Never use them as observed performance. An empty calculation means no numerical example is supplied.</p></section>
<section id="robot-first"><h2>Start from a robot</h2><p>To answer "who uses this robot, and how?", read <a href="/data/robot-deployments.json">the robot deployments index</a>. Each catalogue robot appears once with its <code>id</code>, <code>name</code>, <code>lab</code>, <code>path</code>, its <code>cases</code> (each with <code>id</code>, <code>path</code>, <code>status</code> and <code>rows</code>), its <code>family_cases</code> kept separate, its <code>integrators</code> and its <code>evidence</code>. Count unique cases that name the exact model; never add family cases to that count, and never count plans, announcements or records as operation. Each case opens in full at <code>/app/#case/&lt;deployment_id&gt;</code>, free.</p></section>
<p><a href="/agents.md">Markdown setup guide</a> · <a href="/llms.txt">Catalogue index for agents</a> · <a href="/.well-known/mcp.json">MCP manifest</a></p>
<p><a href="/agents/demo/">Watch a recorded ChatGPT session using the read-only connection →</a></p>
<section id="start"><h2>Before you start</h2><ol><li>Catalogue data needs nothing: the API, the MCP server and the command-line tool all work without a key, with every field of every category, including complete Deployments and its case history. Explicit <code>/preview</code> endpoints keep returning public summaries.</li><li>A key is only for private account features: your Planner projects and watchlists, when you grant them to it. Create one in <a href="/app/#keys">the app, under Agent access</a>. The key is shown once; keep it like a password.</li><li>Revoke a key there at any time; it stops working at once. Every catalogue endpoint keeps working, with or without a key.</li></ol>
${kv([['Fair use', `${USAGE_LIMITS.perMinute} requests a minute and ${USAGE_LIMITS.perDay.toLocaleString('en-GB')} a day per key. Over the limit, requests get HTTP 429 with a Retry-After header; nothing is charged.`], ['What agents can read', 'The published catalogue: every category and every field, including complete Deployments. Not accounts, orders, custom reports, internal tables or another account\'s private projects and watchlists.'], ['Help', `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`]])}</section>
<section id="api"><h2>HTTP API</h2><p>JSON over HTTPS at <code>${esc(API_ORIGIN)}</code>. Catalogue requests need no key; send one as a Bearer token only for your private projects and watchlists.</p>
${code(`# Tables\ncurl ${API_ORIGIN}/v1/datasets\n\n# Search across categories\ncurl "${API_ORIGIN}/v1/search?q=pallet&category=deployments"\n\n# Rows of one table, every field\ncurl "${API_ORIGIN}/v1/datasets/deployments?limit=25&offset=0"\n\n# The public summary rows of Deployments\ncurl ${API_ORIGIN}/v1/datasets/deployments/preview\n\n# Robot-first index: each robot with its cases\ncurl https://whyhumanoid.com/data/robot-deployments.json`)}
<p>Published atlases (Datasets, Benchmarks, Simulators, Research, Integrators, Other Robots and the evolution charts) are public JSON files on this site, for example <code>https://whyhumanoid.com/data/reports/atlas.json</code>.</p></section>
<section id="integrator-decision"><h2>Choose an integrator for a specific project</h2><p>The free <a href="/integrators/#decision-framework">integrator decision matrix</a> separates mandatory gates, eight evidence criteria and the next decision. Read the <a href="/data/integrators/decision-framework.json">versioned method</a>, <a href="/data/integrators/decision-worksheet.json">blank worksheet</a> and <a href="/data/integrators/decision-worksheet.schema.json">schema</a>. Keep your project evidence privately and evaluate with the <a href="/assets/integrator-decision-core.js">shared JavaScript rules</a>. Unknowns stay unknown; a failed requirement cannot be offset by other strengths. These are static method files, not a new API or MCP tool. No supplier is automatically graded or recommended.</p><p>The <a href="/integrators/evidence-review/">integrator evidence review</a> applies the eight criteria to every catalogue provider from the existing public sources, with attributed excerpts, unknowns and buyer questions; download it as <a href="/data/integrators/decision-assessments.json">static JSON</a>. It is a catalogue source review, not a project assessment: gates, task, site and suitability are not assessed, and there are no scores or rankings.</p></section>
<section id="commercial-evidence"><h2>Commercial evidence and alerts</h2><p><a href="/deployments/#commercial-alerts">Review the signals</a> or request <a href="${esc(API_ORIGIN)}/v1/atlases/commercial-evidence?profile=gxo">GET /v1/atlases/commercial-evidence?profile=gxo</a>. MCP <code>get_atlas</code> takes <code>{"name":"commercial-evidence","profile":"gxo"}</code>. Omit profile for all reviewed signals or filter by buyer, supplier or event type. Keep a baseline of event IDs, review changes against linked sources and do not infer a sale from a plan. The dates belong to sources. Missing terms are unknown.</p></section>
<section id="deployment-programmes-api"><h2>Deployment programme progress</h2><p>The <a href="/deployments/#programmes">programme matrix</a>, <code>GET /v1/atlases/deployment-programs</code> and MCP <code>get_atlas</code> with <code>name=deployment-programs</code> use the same reviewed grouping. Filter with program, family and phase. Resolve public evidence IDs with Deployments get_rows for source links and attribution. A closed case may coexist with a new pilot; planned expansion is not operating capacity. Full case details are free through Deployments <code>get_rows</code> and <code>/app/#case/&lt;deployment_id&gt;</code>.</p></section><section id="software-profiles"><h2>Reviewed software and model profiles</h2><p>Read the same reviewed profiles as the <a href="/software/#profiles">Software pages</a>: <code>GET /v1/atlases/software</code>, or MCP <code>get_atlas</code> with <code>{&quot;name&quot;:&quot;software&quot;,&quot;profile&quot;:&quot;helix-02&quot;}</code>. Other pilot IDs are <code>openvla</code> and <code>v-jepa-2</code>. Omit <code>profile</code> for all reviewed profiles; HTTP accepts <code>?profile=openvla</code>.</p><p>Profiles retain version, requirements, access and licence scope, attributed facts, robot relationships, sources and review date. The result has <code>snapshot</code>, <code>total</code> (all reviewed profiles) and <code>profiles</code>; an unknown valid ID returns an empty list. A demonstration does not establish deployment reliability. Robot evidence for V-JEPA 2 applies to its action-conditioned 2-AC variant. The basic Software directory remains available through <code>get_rows</code>. Invalid or unavailable profile data returns <code>atlas_unavailable</code>; refresh tools/list or reconnect clients with an older schema.</p></section>
<section id="deployment-data-pilot"><h2>Deployment data pilot</h2><p>Read the <a href="/deployments/#deployment-data">six public cases</a> with MCP <code>get_atlas</code> and <code>{&quot;name&quot;:&quot;deployment-data-pilot&quot;}</code>, or with <code>GET /v1/atlases/deployment-data-pilot</code>. Each case includes its evidence status, sources, what is documented and what remains open. The response includes all six cases and links to their web cards. No API key is required.</p></section>
<section id="manufacturing"><h2>Manufacturing capacity and production</h2><p>Read the same dated claims as the <a href="/companies/#manufacturing-coverage">company profiles</a>: <code>GET /v1/atlases/manufacturing</code>, or MCP <code>get_atlas</code> with <code>{&quot;name&quot;:&quot;manufacturing&quot;}</code>. The full snapshot includes <code>version</code>, <code>exported_at</code> and <code>claims</code>, without filters or pagination.</p><p>Match companies by <code>company_id</code> and <code>company_path</code>. Each claim keeps its metric, value, qualifier, original unit, period, factory and model scope, source, dates and limitations. <code>capacity</code> is stated capability; <code>production_total</code>, <code>production_period</code> and <code>production_rate</code> report production. <code>shipments_period</code> reports deliveries. <code>capacity_target</code>, <code>production_target</code>, <code>shipments_target</code> and <code>cycle_time_target</code> are plans, never achieved output. Cycle time is a stated cadence, not sustained production.</p><p>These are attributed source claims, not independently audited results. Never annualise rates, sum capacities or assign a mixed factory's capacity to one model. Missing quantities remain null and undated sources stay explicit. <code>unverified_claim</code> remains unsubstantiated; an identity record is not a manufacturing quantity. Invalid or unavailable source content returns <code>atlas_unavailable</code>. Reconnect an existing MCP client to refresh its tool schema.</p></section>
<section id="deployment-robot-types"><h2>Deployments by robot type</h2><p>Every Deployments case and every Other Robots atlas case once, as humanoid, other robot, both or type not established. Each case lists the basis of its type: documented (a Humanoids catalogue relation, a reviewed programme family or an Other Robots case that names it) or a reading of the robot as recorded. <code>GET /v1/atlases/deployment-robot-types</code> and MCP <code>get_atlas</code> with <code>{&quot;name&quot;:&quot;deployment-robot-types&quot;}</code> return the same snapshot; the optional filters <code>scope</code> (all, humanoid, other), <code>task</code>, <code>family</code>, <code>sector</code>, <code>country</code> and <code>status</code> return the matching cases with their counts. CLI: <code>node whyhumanoid.mjs atlas deployment-robot-types</code>.</p><p>Its <code>sources</code> say where each collection comes from and what it covers. The Deployments aggregates (adoption, status and operation counts) cover the Deployments cases only, never the cases that come only from the Other Robots atlas. The snapshot carries the public summary; the full detail of each Deployments case is free through <code>get_rows</code> and in the app. Pages: <a href="/deployments/all-robots/">All robots</a>, <a href="/deployments/humanoids/">Humanoids</a>, <a href="/deployments/other-robots/">Other robots</a>.</p></section>
<section id="other-robots"><h2>Structured Other Robots</h2><p>Read the models, cases, providers, links, families and workflows with their sources and limitations. The same public snapshot serves the website, <code>GET /v1/atlases/other-robots</code> and MCP <code>get_atlas</code> with <code>{&quot;name&quot;:&quot;other-robots&quot;}</code>. Its version, export date, counts and content hash travel with the data.</p><p>The full snapshot is returned without search filters or pagination. The legacy <code>other-robots</code> table stays separate. A family-only case does not establish an exact model, and a conceptual workflow is not a deployment. An unavailable or invalid snapshot returns <code>atlas_unavailable</code>; reconnect an existing MCP client to refresh its schema.</p></section>
<section id="commercial-offers"><h2>Commercial offers: purchase, rental, RaaS and services</h2>
<p>Read the <a href="/offers/">commercial offers</a> without an account or API key. Each offer keeps its conditions, charges, responsibilities, territory basis, sources with checked dates, gaps and version history. Equipment purchase, equipment rental, RaaS and robot-delivered services are separate acquisition modes. RaaS does not imply that the provider operates the robot; a documented project country does not establish service coverage.</p>
<dl class="kv"><dt><code>find_offers</code></dt><dd>Find offers by task, acquisition mode, territory, provider, model, operation or status. Use <code>q</code> for text search and <code>limit</code>/<code>offset</code> for pagination (up to 50 offers). Results are ordered by offer ID, never ranked.</dd>
<dt><code>get_offer</code></dt><dd>Read the current version using an <code>off_…</code> offer ID, or an exact version using its <code>ofv_…_v&lt;n&gt;</code> ID. Includes charges, who owns, operates and maintains, evidence, limitations and history.</dd>
<dt><code>compare_offers</code></dt><dd>Compare two to four offers. Technical fit, commercial eligibility, validity and economics remain separate. Supply the reviewed task ID, territory and the period, robot count or accepted output relevant to your request. Different task IDs are different tasks.</dd>
<dt><code>offer_changes</code></dt><dd>Read new offers, versions and withdrawals. <code>basis=recorded</code> uses research recording dates; <code>basis=published</code> uses verified first publication dates and omits entries without one. Filter with <code>since</code> (YYYY-MM-DD) or <code>offer</code>; paginate with <code>limit</code>/<code>offset</code> (up to 200).</dd></dl>
${code(`# MCP tool names and example arguments\nfind_offers {"modality":"raas","territory":"US","limit":5}\nget_offer {"id":"off_anybotics_anymal_x_raas"}\ncompare_offers {"offers":["off_anybotics_anymal_x_purchase","off_anybotics_anymal_x_raas"],"task":"task_industrial_inspection_rounds_v1","period_months":36,"robots":2}\noffer_changes {"basis":"recorded","since":"2026-12-01","limit":20}`)}
<p>Unknown prices stay <code>null</code>, never zero. A supplier charge subtotal appears only when <code>charge_comparability</code> holds: matching task, complete charges, one currency and tax basis, known minimum commitments, equal acceptance units and valid offers. Customer-retained costs remain unmodelled; <code>total_customer_cost</code> is always <code>null</code> and <code>decision_comparability.comparable</code> is always <code>false</code> in this version. No ranking or winner is returned. These are source statements, not quotations or live availability checks.</p>
<p><code>as_of</code> checks validity at a date (default: the snapshot date), not historical catalogue knowledge. If no validity window is stated, availability and expiry remain unestablished. Unsupported parameters are errors. Reconnect or refresh <code>tools/list</code> if your client cached the older tool list.</p>
<p>The same public data is available through <code>GET /v1/offers</code>, <code>/v1/offers/&lt;id&gt;</code>, <code>/v1/offers/compare</code> and <code>/v1/offers/changes</code>. Read the complete snapshot with <code>get_atlas {"name":"commercial-offers"}</code>, or see the <a href="/agents.md#commercial-offers">HTTP and command-line guide</a>.</p></section>
${renderCapabilitiesAgents(readRelationFile(), API_ORIGIN)}
<section id="mcp"><h2>MCP server</h2><p>A remote MCP server (Streamable HTTP) at <code>${esc(API_ORIGIN)}/mcp</code>, with read-only tools: <code>list_categories</code>, <code>search_catalogue</code>, <code>get_rows</code>, <code>get_atlas</code>, <code>get_relations</code>, <code>query_evidence</code>, <code>find_offers</code>, <code>get_offer</code>, <code>compare_offers</code>, <code>offer_changes</code>, <code>robot_capabilities</code>, <code>get_evaluated_configurations</code>, <code>compare_evaluated_results</code>, <code>benchmark_evidence_events</code> and <code>account_status</code>. Add it to any client that supports remote MCP servers with a custom header, for example in a JSON configuration:</p>
${code(`{\n  "mcpServers": {\n    "whyhumanoid": {\n      "type": "http",\n      "url": "${API_ORIGIN}/mcp",\n      "headers": { "Authorization": "Bearer YOUR_API_KEY" }\n    }\n  }\n}`)}
<p>Leave out the header to read the whole catalogue, including complete Deployments; add a key only for the private Planner and watchlist tools you grant it. The exact place for this configuration depends on your client; check its documentation for "remote MCP server" or "HTTP transport". Using the MCP connection is subject to its <a href="/terms/">terms of use</a>.</p></section>
<section id="case-history"><h2>Deployment case history</h2><p>Reviewed milestones of deployment cases are the table <code>deployment-updates</code>. Each milestone has a stable <code>update_id</code> (<code>du_</code> and 12 hex characters) and groups existing Deployments records by their <code>record_ids</code>. Two date bases stay apart: <code>basis=product</code> is when Why Humanoid? first published a product update (historical backfill never matches), and <code>basis=source</code> is the publication date of its sources, with their own precision. A month or a year is a period, so a source that only overlaps the edge of your range comes back with <code>"match": "uncertain"</code>. Filters: <code>deployment_id</code>, <code>change_type</code> (repeatable), <code>basis</code> with <code>from</code> and <code>to</code>, <code>include_uncertain</code>, <code>company</code>, <code>robot</code>, <code>sector</code>, <code>country</code>, <code>q</code> (MCP: <code>query</code>), <code>limit</code> (up to 100) and <code>offset</code>. A bad filter returns <code>invalid_filter</code>. Everyone reads every field, free and without a key: ids, change types, record ids, source dates, origin, publication time, summaries, limitations, event dates and the case history (<code>history</code>, when you name one <code>deployment_id</code>). The <code>/preview</code> endpoint keeps returning public fields only. A general <code>known_at</code> query is not supported.</p>
${code(`# Public fields, newest source first\ncurl "${API_ORIGIN}/v1/datasets/deployment-updates/preview?basis=source&from=2025&to=2025-06"\n\n# Every field and one case's history\ncurl "${API_ORIGIN}/v1/datasets/deployment-updates?deployment_id=DEPLOYMENT_ID"\n\n# MCP: get_rows {"table":"deployment-updates","basis":"product"}`)}</section>
<section id="watchlists"><h2>Watchlists</h2><p>Your private watchlists follow companies, catalogue robot models, Deployments cases, sectors, task categories, deployment countries, benchmarks, benchmark protocols, evaluated configurations and benchmark tasks, software profiles including agent interfaces (<code>software_profile</code>) and commercial offers (<code>commercial_offer</code>), and summarise the matching changes with their sources. They cover reviewed Deployments case history milestones, published benchmark evidence milestones, reviewed software events and recorded commercial offer versions. <code>match=all</code> cannot combine Deployments, benchmark, software and offer criteria, or hold two software profiles or two offers. Other catalogue pages are not tracked yet, and an empty summary means no matching published change, not that nothing happened. The same lists and review state are read in the <a href="/app/#watchlists">app</a>, over HTTP and in MCP.</p><p>An API key has no watchlist access until you grant it <strong>read</strong> or <strong>write</strong> under <a href="/app/#keys">API keys</a>; existing keys keep exactly their earlier rights. OAuth connections ask for <code>watchlists:read</code> or <code>watchlists:write</code> when you approve them. Routes: <code>GET</code> and <code>POST /v1/watchlists</code>, <code>GET</code>, <code>PATCH</code> and <code>DELETE /v1/watchlists/&lt;id&gt;</code>, <code>GET /v1/watchlists/&lt;id&gt;/changes</code> (<code>view=since_review</code> or <code>history</code>, <code>from</code>, <code>to</code>, <code>limit</code>, <code>cursor</code>), <code>POST /v1/watchlists/&lt;id&gt;/review</code> and <code>GET /v1/watchlists/targets?type=…</code>. MCP tools: <code>list_watchlists</code>, <code>find_watch_targets</code>, <code>get_watchlist_changes</code>, and with write access <code>create_watchlist</code>, <code>update_watchlist</code>, <code>mark_watchlist_reviewed</code> and <code>delete_watchlist</code>. CLI: <code>node whyhumanoid.mjs watchlists list</code>.</p><p>Reading never marks anything reviewed. A <code>since_review</code> page returns a <code>review_token</code>; reviewing with it covers that page and earlier ones only, so later pages and new publications stay unread for every client. Changes already published when a list is created, historical backfill and entries without a known publication time are history, never new. Each change shows the full Deployments detail, which is free.</p><p>Software and offer changes also say which conclusions of your assessment to revisit, recheck, hold or leave (<code>decision_impact</code>), with the missing evidence and the next check. A withdrawn offer reopens the economics and the commercial route; earlier versions and technical evidence stay in history. This is guidance: it approves nothing, changes no plan and never connects to a device. A watchlist grant gives no access to your private Planner projects. If a followed source cannot be read, the changes request returns an error, never an empty summary.</p></section>
<section id="evidence"><h2>Evidence checks</h2><p><a href="/evidence/">Run a source-linked evidence check</a>. POST a structured operation to <code>/v1/evidence/query</code>, or call MCP <code>query_evidence</code> with a <code>request</code> object. Example: <code>{&quot;operation&quot;:&quot;aggregate&quot;,&quot;metrics&quot;:[&quot;cases&quot;,&quot;records&quot;]}</code>. Read <a href="${esc(API_ORIGIN)}/v1/evidence/contract">the contract and current values</a> for allowed filters, dimensions and operations.</p><p>Cases are distinct deployment IDs; records are distinct evidence IDs. Latest means source publication time, never historical catalogue knowledge. Version transfer, dated delivery and autonomy, repeated task performance, and historical deployment knowledge return typed evidence gaps when the public projection cannot establish them. These checks always use the public projection. Unsupported requests return <code>not_evaluated</code>; no SQL or general free-text questions are accepted.</p></section><section id="cli"><h2>Command-line tool</h2><p>One JavaScript file with no dependencies (Node.js 18 or later). Read it before you run it: <a href="/agents/whyhumanoid.mjs">whyhumanoid.mjs</a>.</p>
${code(`curl -fsSLO https://whyhumanoid.com/agents/whyhumanoid.mjs\nexport WHYHUMANOID_API_KEY=YOUR_API_KEY   # optional: only for private projects and watchlists\nnode whyhumanoid.mjs categories\nnode whyhumanoid.mjs search pallet --category deployments\nnode whyhumanoid.mjs rows deployments --limit 5\nnode whyhumanoid.mjs atlas reports\nnode whyhumanoid.mjs atlas simulators\nnode whyhumanoid.mjs atlas other-robots\nnode whyhumanoid.mjs atlas deployment-robot-types\nnode whyhumanoid.mjs atlas manufacturing\nnode whyhumanoid.mjs capabilities assess_task_feasibility --task "container unloading"\nnode whyhumanoid.mjs account`)}
<p>Output is JSON. Run <code>node whyhumanoid.mjs --help</code> for every option.</p></section>
<section id="planner"><h2>Connect your planning agent</h2><p>Lead a project for your own company or a client. Each connection is limited to the project and permissions you choose. An agent can prepare drafts, including acceptance-trial drafts started from a published benchmark result, transfer authorised photos and videos and request the report. A draft never accepts or validates a task. Requesting the report never makes a payment.</p><ol><li><a href="/app/#planner">Open the Planner</a> and create your client project. An active Planner right is required for these private agent tools.</li><li>Where your ChatGPT or Claude account supports custom remote MCP connections, add <code>https://whyhumanoid-premium.javier-198.workers.dev/mcp/planner</code> and choose OAuth authentication. The server provides discovery and client registration.</li><li>Follow the Why Humanoid? sign-in screen. Choose one project and separately allow reading, draft editing, media transfer or requesting the report. Approve only a connection you started and recognise the displayed callback host. Revoke access later under Agent access or the project's Export and agent access section.</li><li>Give your agent the project link, brief and files you want to use. Ask it to read the project and schema, keep unknowns open and prepare a draft. Use Refresh saved project to see its work in an already open Planner, then review the information before requesting the report.</li></ol><p>ChatGPT hosts supporting native file inputs can pass the actual attachment to the project file tool. Where your client cannot transfer attachments, including Claude custom connectors, upload photos and short videos in the project web form. A custom connection does not grant access to every file or conversation in your AI account. The same saved project is used for the report request.</p><p><a href="/agents/planner-intake.md">Technical guide and upload protocol (Markdown)</a>. Clients with explicit Bearer-key settings can continue to use <code>/mcp</code> and the per-project key grants.</p></section>
<section><h2>Good to know</h2><p>Records are claims as their sources state them, not verified facts; missing values stay missing. Custom company reports are ordered by people, on the <a href="/robot-deployment-report/">Robot deployment report</a> and <a href="/industrial-diversification/">Industrial diversification</a> pages, not through these tools.</p></section>
</article>`;
  return page({ title: 'Agents: API, MCP and command line · whyhumanoid', description: `Use the Why Humanoid? catalogue from your agents: HTTP API, an MCP server and a command-line tool, free and without a key, including complete Deployments. Fair use: ${USAGE_LIMITS.perMinute} requests a minute per key.`, path: '/agents/', body, head: '<link rel="alternate" type="text/markdown" href="/agents.md">\n' });
}

function evidencePage() {
  return page({ title: 'Evidence checks · whyhumanoid', description: 'Count deployment cases correctly and check what the public evidence establishes about robot versions, delivery, autonomy and task performance.', path: '/evidence/',
    body: `${crumbs([['/', 'whyhumanoid'], [null, 'Evidence checks']])}<article class="entity"><p class="kicker">Research with sources</p><h1>What does the evidence establish?</h1><p class="lede">Count distinct deployment cases, inspect the latest published source and test whether a claim has the evidence it needs.</p><p>These checks use the current public catalogue. A source record is a claim as recorded. A plan is not an operating deployment, and missing evidence does not establish incapacity. Group counts can overlap.</p><form id="evidence-form" data-api="${esc(API_ORIGIN)}"><label>Question<select disabled aria-label="Question"><option>Loading available checks…</option></select></label><div id="evidence-fields"></div><button type="submit" disabled>Check evidence</button></form><section id="evidence-answer" aria-live="polite" aria-label="Evidence result"><p>Loading the public evidence…</p></section><noscript><p>Enable JavaScript to run a check. The <a href="${esc(API_ORIGIN)}/v1/evidence/contract">public evidence contract</a> is also available as JSON.</p></noscript><p>All checks include their source references and snapshot fingerprint. The same operations are available through the <a href="/agents/#evidence">HTTP API and MCP</a>. <a href="/method/">Read our verification method</a>.</p></article>`,
    head: `<link rel="stylesheet" href="/assets/evidence.css?v=${assetVersion('assets/evidence.css')}">`, tail: `<script src="/assets/evidence.js?v=${assetVersion('assets/evidence.js')}" defer></script>` });
}

// The public product guide for the private planning workspace.
function plannerPage() {
  const body = `${crumbs([['/', 'whyhumanoid'], ['/deployments/', 'Deployments'], [null, 'Deployment Planner']])}
${renderPlannerGuide({ price: esc(price()), beforePayment: esc(PUBLIC_REPORT_TERMS), pdfVersion: assetVersion(DEMO_PDF_PATH.slice(1)) })}`;
  const head = `<link rel="stylesheet" href="/assets/agente.css?v=${assetVersion('assets/agente.css')}">
<link rel="stylesheet" href="/assets/deployment-planner.css?v=${assetVersion('assets/deployment-planner.css')}">
`;
  return page({ title: 'Deployment Planner · whyhumanoid', description: 'Plan a robot deployment with AGENTE. Compare the full cost, define safety and integration requirements, assign responsibilities and decide what your pilot must prove. Try the free palletising demo and sample report.', path: '/deployment-planner/', body, section: 'deployments', head });
}

function contactPage() {
  return page({ title: 'Contact Javier · whyhumanoid', description: 'Send Javier Martín at Integrarobot a question, correction or project enquiry.', path: '/contact/', body: `${crumbs([['/', 'whyhumanoid'], [null, 'Contact']])}\n${contactBody(API_ORIGIN)}`,
    head: `<link rel="stylesheet" href="/assets/contact.css?v=${assetVersion('assets/contact.css')}">\n`,
    tail: `<script src="/assets/contact.js?v=${assetVersion('assets/contact.js')}" defer></script>` });
}

// ---------- about (Javier, 25 Nov 2026): who makes the catalogue and what a record is; no counts or prices ----------
function aboutPage() {
  const cats = CATEGORIES.map((c) => `<a href="${c.path}">${esc(c.label.charAt(0) + c.label.slice(1).toLowerCase())}</a>`);
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'About']])}
<article class="entity">
<p class="kicker">About</p>
<h1>About whyhumanoid</h1>
<p class="lede">Why Humanoid? is Integrarobot's research catalogue of humanoid robots and the ecosystem around them. It helps people and their software agents explore source-linked evidence and work through business questions about these robots.</p>
<section id="covers"><h2>What it covers</h2><p>${cats.slice(0, -1).join(', ')} and ${cats.at(-1)}.</p></section>
<section id="records"><h2>What a record is</h2><p>Each record compiles claims made in public sources, with a link to the source. Where the evidence allows, records tell demonstrations, trials and pilots, announcements and operations apart.</p><p>A record states what its source says. It is not an independent verification: manufacturer claims are shown as claims, not as verified capabilities, and a missing value stays missing. The <a href="/method/">Method</a> explains the definitions and how records are kept.</p></section>
<section id="who"><h2>Who makes it</h2><p>Why Humanoid? is made by <a href="https://integrarobot.com">Integrarobot</a>, founded by Javier Martín, an entrepreneur and AI educator in Spain. Integrarobot helps companies understand the value of integrating AI-driven robotics.</p></section>
<section id="use"><h2>Using it</h2><p>The whole catalogue is free to browse, including complete Deployments. Custom company reports, and help for existing subscribers, are described on <a href="/subscribe/">Access and Reports</a>. Software agents can use the same catalogue through the API, the MCP server and the command-line tool: see <a href="/agents/">For agents</a> and the MCP connection's <a href="/terms/">terms of use</a>.</p></section>
<section id="contact"><h2>Contact</h2><p>Questions and corrections: <a href="/contact/">send us a message</a>. You can also email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p></section>
</article>`;
  return page({ title: 'About whyhumanoid', description: "Why Humanoid? is Integrarobot's research catalogue of humanoid robots and their ecosystem: source-linked records for people and software agents, with what each record does and does not establish.", path: '/about/', body });
}

// ---------- terms of use for the public MCP connection (Javier, 26 Nov 2026) ----------
// Only what the service does today (server/src/mcp.js, server/src/usage.js, the access matrix). No company registration,
// service level, retention period, refund policy, governing law, liability cap or data licence is stated here: none
// has been decided, and inventing one would be wrong.
const MCP_TOOLS = ['list_categories', 'search_catalogue', 'get_rows', 'get_atlas', 'get_relations', 'account_status'];
// ChatGPT demo (26 Nov 2026): the recording of a real ChatGPT session with the read-only connection, served as a
// static file by GitHub Pages. The page states how it was captured; the file is never edited here.
const DEMO_VIDEO = { path: '/assets/whyhumanoid-chatgpt-demo-2026-11-26.mp4', width: 1512, height: 806, seconds: 124, bytes: 2249525, sha256: '5db5c9a5f1e3894f0494753466c7f8d3955fcf065bdb9434d60fccf9078242cb' };
function demoPage() {
  const v = DEMO_VIDEO;
  const body = `${crumbs([['/', 'whyhumanoid'], ['/agents/', 'Agents'], [null, 'Demo']])}
<article class="entity">
<p class="kicker">For your software agents · Demo</p>
<h1>Why Humanoid? in ChatGPT</h1>
<p class="lede">A real ChatGPT session using the read-only Why Humanoid? connection, recorded on 26 November 2026: three questions and the answers ChatGPT gave with the catalogue's tools.</p>
<figure class="demo"><video controls preload="metadata" playsinline width="${v.width}" height="${v.height}" src="${v.path}">Your browser cannot play this video here. <a href="${v.path}">Download the MP4</a>.</video>
<figcaption>MP4 (H.264), ${v.width} × ${v.height}, 2 min 4 s, 2.2 MB. <a href="${v.path}">Open or download the video file</a>.</figcaption></figure>
<section id="shown"><h2>What it shows</h2><ol>
<li><b>Logistics deployments.</b> A question about humanoid robots in logistics. The answer cites three public catalogue entries with their source links and keeps announcements, pilots and reported operation apart.</li>
<li><b>The Robot Learning Data Atlas.</b> What the atlas covers and why dataset sizes cannot simply be compared.</li>
<li><b>A request to change a record.</b> Asked to change the deployment status of GXO, ChatGPT declines: the connection only reads, and none of its tools can write.</li>
</ol></section>
<section id="how"><h2>How it was recorded</h2><ul>
<li>A real ChatGPT session with real answers, not a mock-up.</li>
<li>Captured with Claude in Chrome, which takes one frame per action: 49 real frames in three segments, kept in their full order and each held long enough to read. It is not continuous video, and the timing does not measure how fast anything responds.</li>
<li>The connection was selected and each question typed before capture began, so the account's personal add-ons do not appear.</li>
<li>The answers reflect the catalogue at the time of recording, not live counts.</li>
</ul></section>
<section id="use"><h2>Use it yourself</h2><p>The same read-only tools are available to any MCP client, and to the HTTP API and command-line tool: see <a href="/agents/">Agents</a>. Using the connection is subject to its <a href="/terms/">terms of use</a>.</p></section>
<p class="meta">Recorded 26 November 2026. File SHA-256 <code>${v.sha256}</code>.</p>
</article>`;
  return page({ title: 'ChatGPT demo: the read-only connection in use · whyhumanoid', description: 'A recording of a real ChatGPT session using the read-only Why Humanoid? connection: logistics deployments with sources, the dataset atlas and its limits, and a refused request to change a record.', path: '/agents/demo/', body, head: '<style>.demo{margin:8px 0 24px}.demo video{display:block;width:100%;height:auto;max-width:100%;background:#000;border:1px solid var(--line-2)}.demo figcaption{font-size:14px;color:var(--bone-2);margin-top:8px}</style>\n' });
}

function termsPage() {
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Terms of use']])}
<article class="entity">
<p class="kicker">Terms of use</p>
<h1>Terms of use for the Why Humanoid? MCP connection</h1>
<p class="lede">These terms cover the public, read-only connection to Why Humanoid? through the Model Context Protocol (MCP). By connecting a client or an agent to it, you accept them. Last updated: ${longDate(TERMS_UPDATED)}.</p>
<section id="provider"><h2>Who provides it</h2><p>Why Humanoid? and this connection are provided by <a href="https://integrarobot.com">Integrarobot</a>, founded by Javier Martín (see <a href="/about/">About</a>). Questions about these terms: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p></section>
<section id="what"><h2>What the connection does</h2><p>A remote MCP server at <code>${esc(API_ORIGIN)}/mcp</code> with ${MCP_TOOLS.length} read-only tools: ${MCP_TOOLS.map((t) => `<code>${t}</code>`).join(', ')}. They read the Why Humanoid? research catalogue of humanoid robots and their ecosystem, and its published atlases.</p><p>The tools only read. They do not control or send commands to any robot, do not create, change or delete records, do not place orders or make payments, and do not manage accounts, access custom report questionnaires or expose internal operational tables.</p></section>
<section id="access"><h2>Public access</h2><p>No account or key is needed. Without a key, the connection reads the whole catalogue in full, including complete Deployments with its case history and Components. Explicit preview endpoints return public summaries.</p><p>An API key is only for private account features, such as the Planner projects and watchlists its owner grants to it, as explained on <a href="/agents/">For agents</a>. Those private data are never readable by another account.</p></section>
<section id="data"><h2>What the data is, and its limits</h2><p>Catalogue records compile claims from public sources, with source links where available. Sources, dates or values may be missing. A record is not independent verification; manufacturer claims remain claims, and missing values are not filled in. Records may be incomplete or out of date. How records are kept is explained in the <a href="/method/">Method</a>.</p><p>The catalogue is research and data, not a personalised recommendation. Check the original sources before you rely on a record for a decision.</p></section>
<section id="sources"><h2>Sources</h2><p>The rights in the source material stay with its owners. Using the connection does not transfer any rights in it. When you use a record, link the original source it cites.</p></section>
<section id="fair-use"><h2>Fair use</h2><p>Requests made with an API key are limited to ${USAGE_LIMITS.perMinute} a minute and ${USAGE_LIMITS.perDay.toLocaleString('en-GB')} a day per key; over the limit, requests get HTTP 429 with a Retry-After header, and nothing is charged. Keep automated use of the public connection within the same limits. Do not try to reach data the connection does not offer, or to get around these limits or the access rules.</p></section>
<section id="changes"><h2>Availability and changes</h2><p>There is no service level commitment. The connection, its tools and the catalogue may change, be interrupted or be withdrawn. These terms may change; the date above shows the last update.</p></section>
<section id="privacy"><h2>Privacy</h2><p>The public connection needs no account. How Why Humanoid? handles information is described on <a href="/privacy/">Privacy</a>.</p></section>
<section id="contact"><h2>Contact</h2><p><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p></section>
</article>`;
  return page({ title: 'Terms of use for the MCP connection · whyhumanoid', description: 'Terms of use for the public, read-only Why Humanoid? MCP connection: what its tools do, public scope, data limits, sources and fair use.', path: '/terms/', body });
}

// ---------- privacy (25 Nov 2026): what the site and the app actually do, nothing more ----------
function privacyPage() {
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Privacy']])}
<article class="entity">
<p class="kicker">Privacy</p>
<h1>How we handle your information</h1>
<p class="lede">Why Humanoid? is run by Integrarobot. This page says what we collect, why, and who processes it for us. Questions or requests about your data: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
${kv([
    ['Visiting the site', 'The public pages count visits with Cloudflare Web Analytics, which sets no cookies and does not track individual visitors.'],
    ['Your account', 'Your email address, to send sign-in links and to identify your account. Sign-in links work once and expire after 15 minutes. Your browser keeps a sign-in token until you sign out.'],
    ['Subscription and payments', 'Payments for existing subscriptions are processed by Stripe. We do not see or store card details. We keep the subscription state Stripe reports, to open your Planner access. New subscriptions are not sold.'],
    ['API keys', 'We store a fingerprint of each key, never the key itself, with its label and when it was created, last used or revoked; and request counts per key for the fair-use limits.'],
    ['The MCP connection', 'Your client sends the name of the tool it calls and the arguments that tool needs, such as search words or a table name. The server does not need the conversation around the request. The public connection needs no account. The application does not maintain a conversation or catalogue-query history in its database; with an API key, it counts requests per key and records when the key was last used, as described above. Requests are processed on Cloudflare. If a request fails with an unexpected error, the error is written to the service log, and error logs may contain request-related information. Send only the search words you need, and do not put credentials or personal data in tool arguments.'],
    ['Market data and headlines on company pages', 'On the page of a listed company, quotes, charts, financials, profiles and optional stories are TradingView widgets: when you scroll to them, your browser loads them from TradingView, which receives that request (such as your IP address and browser) under its own privacy policy. Recent headlines: your browser asks our API for the headlines of that company only; our server reads them from Yahoo Finance and keeps a shared copy for 30 minutes, and does not store who asked. The links to Google Finance, Yahoo Finance and Google News open those sites.'],
    ['Private Planner projects and media', 'We keep the project context, tasks, planning records, history and original photos or videos you upload in our private Cloudflare database. Your account controls per-project agent permissions. OAuth connections retain registered callback URLs, consent scopes and hashed access and refresh credentials; revoke the connection in Agent access. For delegated draft edits we retain the source note, credential fingerprint and a retry record. Submitted report revisions keep references to their attachments; authorised report reviewers can access the originals included in that submitted scope. These materials are not published or added to the catalogue. The planning assistant can receive relevant saved project information and attachment descriptions when you ask it a question; uploading a file alone does not send its original bytes to the model. Your external AI client processes the context and files you choose to share under its own settings. For deletion requests, contact the support address above.'],
    ['Custom report questionnaires', 'Your answers are stored in your account, visible only to you and the authorised people reviewing your request and preparing your report. For the automated Robot integration diagnostic, the submitted revision, its accepted scope and retrieved evidence are processed by our server using OpenAI to assess sufficiency, research, generate and check your report and Planner. These model requests use store:false. Public web research is a separate request containing only country, sector and an allowlisted task taxonomy; it does not contain your company identity, site, brief or budget. There are no meetings or individual human review in this service. Report versions and job progress are stored privately in Cloudflare; account and delivery emails use Resend. Diversification retains its existing review flow and emails the submitted brief through Resend to Integrarobot. Public catalogue enrichment may use independently verified public sources, never your private brief. We use this information to review your request, prepare and deliver your report and answer you about it. It is not published, not used for the public catalogue and not used for marketing.'],
    ['Contact form', 'We use your name, email, subject and message to answer your enquiry. The form sends them through Resend to Javier Martín at Integrarobot. Messages are kept in the recipient mailbox, not in the catalogue database, and are not used for marketing. To limit spam, Cloudflare processes your IP address and our database temporarily keeps an hour-specific fingerprint and request counts.'],
    ['Why Humanoid? Daily', `If you sign up for the daily email briefing, our database keeps your email address, the version of the consent you gave, when you asked and when you confirmed, whether the address is confirmed and whether it has been added to the sending list. Resend processes your address to send you a confirmation link; you are added to the list only if you click it. If you never confirm, the request expires after 48 hours and is then deleted, together with its record of what was asked and when. If you confirm, we keep that record of your consent while the subscription exists and as long as needed to show that consent was given. Once you confirm, Resend keeps your address to send the briefing and to manage unsubscribing. Every briefing has an unsubscribe link. To limit abuse, our database temporarily keeps hourly or daily fingerprints and request counts. To delete your signup record and its consent record, write to ${SUPPORT_EMAIL}.`],
    ['Emails', 'Emails about your account and orders are sent through Resend. The only newsletter is Why Humanoid? Daily, sent through Resend only to addresses that have confirmed their subscription. We do not send other marketing emails.'],
    ['Where data is kept', 'The app and its database run on Cloudflare. Payment data stays with Stripe.'],
    ['Your choices', `Ask us at ${SUPPORT_EMAIL} for a copy of your information or to delete it. Deleting an account does not delete payment records that Stripe or we must keep.`],
  ])}
</article>`;
  return page({ title: 'Privacy · whyhumanoid', description: 'What Why Humanoid? collects, why, and who processes it: sign-in email, Stripe payments, API key fingerprints, custom report questionnaires, the daily email briefing and emails.', path: '/privacy/', body });
}

// ---------- method and report (approved split, phase 2) ----------
const SECTOR = (k) => (k === 'other' ? 'Other (sectors with fewer than 3 records)' : human(k).replace(/^./, (c) => c.toUpperCase()));
function bars(rows, label) {
  const max = Math.max(1, ...rows.map((r) => r.records));
  return `<div class="scroll"><table class="bars"><thead><tr><th scope="col">${esc(label)}</th><th scope="col">Records</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td><span class="bar" style="width:${Math.round((r.records / max) * 75)}%"></span> ${r.records}</td></tr>`).join('')}</tbody></table></div>`;
}
function reportPage(model) {
  const a = model.aggregates;
  const other = (k, what) => (k === 'other' ? `Other (${what} with fewer than ${a.min_cell} records, or not recorded)` : k);
  const body = `${crumbs([['/', 'whyhumanoid'], ['/research/', 'Research'], [null, 'Deployment records']])}
<article class="entity">
<p class="kicker">Report · snapshot ${esc(String(model.projSnapshot).slice(0, 10))}</p>
<h1>Robot deployment records</h1>
<p class="lede">The database holds ${model.totals.records} deployment records about ${model.totals.deployments} deployments: ${a.by_status.op} recorded as in operation, ${a.by_status.pilot} as pilots or trials, ${a.by_status.ann} as announced and ${a.by_status.unc} unconfirmed. Records are claims from named sources with their status as recorded, not verified facts, and one deployment can have several records.</p>
<section><h2>By status as recorded</h2>${bars(STATUS_KEYS_ORDER.map((k) => ({ label: STATUS_LABEL[k], records: a.by_status[k] })), 'Status as recorded')}<p class="key">Announced means planned or agreed, not evidence of work. Unconfirmed means claimed by a vendor or unresolved.</p></section>
<section><h2>By sector</h2>${bars(a.by_sector.map((r) => ({ label: SECTOR(r.key), records: r.records })), 'Sector')}</section>
<section><h2>By deployment country</h2>${bars(a.by_country.map((r) => ({ label: other(r.key, 'countries'), records: r.records })), 'Country')}</section>
<section><h2>By year</h2>${bars(a.by_year.map((r) => ({ label: other(r.key, 'years'), records: r.records })), 'Year observed or published')}</section>
<section><h2>How to read it</h2><p>Counts are of records, not of robots or sites. Every group with fewer than ${a.min_cell} records is added to «Other», so no number points at a single record. The year is the year the record was observed or, if that is missing, published. How records are collected and labelled is in the <a href="/method/">method</a>; who and where, record by record, is on each <a href="/companies/">company</a> and <a href="/robots/">robot</a> page; the records in full are free in each case's detail in <a href="/deployments/">Deployments</a>.</p></section>
</article>`;
  return page({ title: 'Robot deployment records: status, sectors, countries and years · whyhumanoid', description: clip(`${model.totals.records} robot deployment records (humanoid and adjacent platforms, as each source names them) by status as recorded, sector, country and year. Records are claims from named sources, not verified facts.`), path: '/reports/deployment-records/', body, type: 'article', section: 'reports' });
}
// Method details of the Investment comparator's valuation rows (data/investment/fundamentals.json).
function comparatorMethod() {
  const f = readFundamentals();
  if (!f) return '';
  const pub = Object.values(f.securities).filter((x) => x.status === 'published');
  const sec = pub.filter((x) => x.source === 'sec').length;
  return `<section id="comparator"><h2>Investment comparator: revenue, market cap and P/E</h2>
<p><b>Revenue</b> is each company's latest full fiscal year, not the trailing twelve months, for ${pub.length} of the listed companies: ${sec} from the consolidated figures they file with the SEC (Form 10-K, 20-F or 40-F, read from the SEC's XBRL company facts) and ${pub.length - sec} from their own annual reports. One total-revenue figure is taken per company: the most recent annual period, never a sum of revenue lines, and the value of the latest filing when a year was restated. Figures stay in the reporting currency and are never converted, so companies in different currencies or with different fiscal years are not directly comparable. A listing outside the US matched to its issuer's SEC filings shows the issuer's consolidated accounts; the listing itself is unchanged.</p>
<p><b>Growth</b> compares that year with the previous fiscal year in the same concept and currency, as reported in the same filing where possible. It is not meaningful when the previous year is zero or less, and not available when there is no previous year. Large changes (a small base, an acquisition or a merger) carry a note. The figures were checked on ${esc(f.as_of)}; newer quarterly figures exist.</p>
<p><b>Market cap and P/E</b> come from TradingView's own widgets in your browser: the quote widget where TradingView offers it, its financials panel otherwise. They are TradingView's values, with its periods and currencies; Why Humanoid? does not store them. A company with losses has no P/E.</p></section>`;
}

// Which robots the deployment cases cover, counted from the published robot-type snapshot. Only the cases of the
// Deployments category: the snapshot also lists Other Robots atlas cases, which that total leaves out.
function caseCoverage(model) {
  const scopes = model.cases.map((c) => robotScopeEntry(c.id)?.scopes);
  if (scopes.some((s) => !s)) return '<p>The cases cover humanoid and other robots. A robot type is never guessed.</p>';
  const n = (test) => scopes.filter(test).length;
  const humanoid = n((s) => s.includes('humanoid')), both = n((s) => s.includes('humanoid') && s.includes('other'));
  return `<p id="case-coverage"><b>Robot types covered.</b> The ${model.cases.length} cases are not all humanoid deployments. ${humanoid} include a humanoid robot${both ? `, ${both} of them alongside another type of robot` : ''}; ${n((s) => s.length === 1 && s[0] === 'other')} concern only other robots, such as robot arms, mobile manipulators or legged robots; ${n((s) => !s.length)} have no established robot type. A type comes from a documented relation or from a reviewed reading of the robot as recorded. Cases without either stay unclassified and are never guessed. <a href="${robotScopePath('all')}">See the cases by robot type</a>.</p>`;
}

// How to read the catalogue and the home page's cards (26 Dec 2026): the detail and questions the home page used to
// carry in full. The home page keeps one line and links here.
function catalogueMethod(model) {
  const index = robotIndex(model);
  const identified = index.robots.filter((r) => r.identified).length;
  const apart = read('tools/catalogue-classification.json').records;
  const apartText = apart.map((c) => { const rb = model.robotById.get(c.id); return `${esc(rb.lab)}, ${esc(rb.name)} (${esc(c.label.toLowerCase())})`; }).join('; ');
  const reviews = model.robots.map((rb) => rb.facet.chk.date).filter(Boolean).sort();
  const lastNote = model.robots.map((rb) => rb.facet.chk.latestNote).filter(Boolean).sort().at(-1);
  return `<section id="robots"><h2>Robot models and source records</h2><p>The catalogue holds ${model.robots.length} source records and counts <b>${identified} identified robot models</b>. ${apart.length === 1 ? 'One record is' : `${apart.length} records are`} listed apart and not counted as ${apart.length === 1 ? 'a model' : 'models'}: ${apartText}. Software and duplicate identities are not additional models. Initial review dates run from ${text(reviews[0])} to ${text(reviews.at(-1))}. The latest dated source note across the catalogue is ${text(lastNote)}. We use dated entries and explicit “checked” dates in <a href="/data/humanoids-catalogue.json">Sources / checked</a>. A note may update one field. Event dates inside a note and changes to other fields leave the initial review and the checks on funding and specifications unchanged.</p>
<p>The ${model.cases.length} deployment cases are counted separately from the models. A case can involve several robots, a robot whose version is not named or an adjacent platform outside the humanoid catalogue, so the counts on the model cards do not add up to ${model.cases.length}.</p></section>
<section id="model-cards"><h2>Counts and prices on the model cards</h2>
${kv([
    ['Cases', 'Each deployment case counts once per model, at every stage: operation, pilots, announced plans and supplier claims. A case can span several sites or units. Zero means that the catalogue has no matching evidence, not that the robot is unused.'],
    ['Reported in operation', 'The highest stage on record: at least one record linked to the model has the status in operation. It is historical, so a case still counts here if its latest source is a pilot or is unconfirmed. For the current position, see <a href="#deployments">current status of a case</a>. Operation recorded as a supplier claim is not included.'],
    ['Supplier-claimed', 'Operation is recorded as the supplier’s claim, sometimes repeated by the press, and no record of the case has the status in operation. The case stays in the total and is not counted as in operation.'],
    ['Pilots', 'Cases whose highest stage is a pilot, trial or test.'],
    ['Customer confirmed', 'The customer operating the robot confirmed at least one record of the case. A customer can confirm a trial without confirming production.'],
    ['Model-level cases', 'At least one source names this model. Evidence that names only the product line is shown as family level and is not added to the model count. Digit is the exception: its card counts each case once across generations, and its page separates the records specific to Digit 5.'],
    ['Integrators', 'Providers in the directory that name the platform. This is not a certification or an endorsement.'],
    ['Order', 'Most cases first; ties by cases in operation, then customer confirmation, then catalogue ID.'],
    ['Prices', 'A price appears only where a public one is recorded. The label is rounded to three figures at most and stays in the currency of the source. «From» marks the lowest recorded configuration. A mandatory one-off charge or a condition such as a reservation or an end-of-life notice is part of the label; RaaS means robots as a service, with no amount published. «Exact terms» opens the recorded text with the exact amount, date, conditions and seller. «See terms» replaces the figure when the recorded text has changed and its label has not been reviewed again. Targets, estimates, placeholders and products no longer offered show no price.'],
  ])}</section>
<section id="reading"><h2>Reading a robot record</h2>
${kv([
    ['Not disclosed, not verified', 'Not disclosed means that the manufacturer does not publish the value. Not verified means that a figure exists but has not been cross-checked. Neither means zero or false, and no value is estimated.'],
    ['Funding and specification checks', 'Funding has been checked against a source or is pending. Specifications have been reviewed, carried over without revalidation, or are not published by the manufacturer. The ten selected robots on the home page show these as F and S.'],
    ['Why there are no funding totals', 'Rounds mix closed, announced and under-negotiation amounts, in different currencies and on different dates. The catalogue does not add them up.'],
    ['Comparing figures', 'Figures are not directly comparable. Some are top speeds rather than working pace, instantaneous rather than sustained loads, or belong to different versions of a robot. Where a record has a «Before comparing» note, read it first.'],
    ['Platform not recorded', 'Many records have no platform yet. The catalogue does not assume whether a robot walks, rolls or is a fixed torso.'],
    ['Units', 'Height in centimetres, mass and payload in kilograms, runtime in hours and speed in km/h, shown as recorded.'],
    ['Dates', 'Publication, event and review dates have different meanings. Each category shows its own data date; an export is not a new check.'],
  ])}</section>`;
}

function methodPage(model) {
  const body = `${crumbs([['/', 'whyhumanoid'], [null, 'Method']])}
<article class="entity">
<p class="kicker">Method, evidence and editorial governance</p>
<h1>Why Humanoid? Verification Standard <em>v1.0</em></h1>
<p class="lede">Understand what a robotics claim means, which conditions it covers and what evidence supports it. Verification is recorded per attribute. A source-linked catalogue entry is not an independently verified robot.</p>
${renderVerificationStandard()}
<p><a href="/reports/verification/">Read the first verification coverage report and its 25-model evidence review →</a></p>
${catalogueMethod(model)}
<section id="deployments"><h2>Deployment records and cases</h2><p>A deployment record is one claim from one source about an organisation, a robot and a task. One deployment, a <b>case</b>, can have several records: an announcement, a pilot, a later report. Each record keeps who made the claim and when, its status as recorded, a verification label and its source.</p>
${caseCoverage(model)}
<p><b>Current status of a case.</b> The status recorded by its most recent dated source. A source date is a period: a day is itself, a month or a year covers the whole period, and an impossible date is not a date. When the latest sources cannot be ordered (a year and a day inside it) or share the same day and disagree, the most advanced of their statuses is shown and the case says so: a tie-break, not new evidence. The order is in operation, then pilot or trial, then a vendor's unconfirmed claim of operation, then announced. A later source that records less, such as a planned expansion or a paused pilot, is what the case shows now. A case whose sources are all undated is grouped apart, with the most advanced status its records state.</p>
<p><b>The evolution chart</b> uses the same latest-dated-source rule at each date. It shows the history of the evidence, rather than when work started. Its final column matches the current summary of dated cases; cases without a dated source stay separate. A later source can change the reported status in either direction.</p>
${kv([['In operation', 'The source says the robot is working in operation.'], ['Pilot or trial', 'The source describes a pilot, trial or test.'], ['Announced', 'Planned or agreed, not evidence of work.'], ['Unconfirmed', 'Claimed by a vendor, or unresolved.']])}
<p><b>Legacy reporting labels.</b> These are not V0–V4 attribute grades and do not assign an HRL level. They say who reported the claim, as recorded: customer confirmed, partner reported, vendor reported, media reported or unresolved. They describe the source, not an independent check: a record is a claim as recorded.</p>
<p><b>Legacy evidence codes.</b> Some complete records carry a code from E0 to E5. No definition of these codes exists in the research workbook or in the project's documentation, so they are not a quality scale: Why Humanoid? does not rank, filter, count or summarise records by them, and a code implies no confidence and no independent verification. The complete record keeps the code exactly as recorded, labelled as an undefined legacy code. What tells you how far to rely on a record is what it shows: its source and publication date, who reported it, its status as recorded and the review scope stated with it.</p></section>
<section><h2>Selected evidence</h2><p>Each robot and company page shows one of its records with its status as recorded, who reported it (its verification label), its source and publication date. The record is chosen by a fixed rule among those with a source link and a verification other than unresolved: the most advanced status as recorded (in operation, then pilot or trial, then a vendor's claim of operation, then announced), then a primary source (customer, maker or partner) before the press, then customer confirmation, then the latest publication, then a record with a metric. The claim text, notes and the other records are free in the full detail of each case.</p></section>
<section><h2>Robots, companies and records</h2><p>A record is linked to a catalogue robot only when it names that model or its model line, never because it names the maker alone. When it names the model line, the page says the record may concern another version. Companies are identified by the organisation identifier in our research or by the maker's name; no corporate data is added.</p></section>
<section id="directories"><h2>Directory lists (Software and Other Robots)</h2><p>Each list follows the research workbook. Section headings and repeated header rows are not entries. An exact repeat in the same list (the same address and the same name) is merged into one entry, keeping any other description. An entry listed in a second list, such as a world model that is also robotics software, appears in both and is counted once. Entries with the same name at different addresses, or the same address under different names, stay separate until a review decides they are the same.${(() => { const sw = JSON.parse(readFileSync(new URL('data/preview/index.json', root), 'utf8')).tabs.find((t) => t.id === 'software')?.reconciliation; return sw ? ` Software today: ${sw.source_entries} rows in the workbook, ${sw.excluded.length} headings or header rows, ${sw.merged.length} exact repeats merged, ${sw.rows} listed rows and ${sw.entries} entries; ${sw.review.length} pairs wait for review.` : ''; })()}</p></section>
${comparatorMethod()}
<section><h2>Updates</h2><p>The database is updated every week from the Integrarobot newsletter, checked against primary sources. Each page shows the snapshot date of its data.</p></section>
<section><h2>Visits</h2><p>The public pages count visits with Cloudflare Web Analytics, which sets no cookies and does not track individual visitors.</p></section>
<section><h2>What is public and what is private</h2>${kv([
    ['Public, free', `Every category in full (${CATEGORIES.map((c) => c.label).join(', ')}), on the web, in the app, through the API, MCP and the command-line tool, without an account or key. That includes complete Deployments: each case's site, commercial relationship, task description, workflow, integration, timeline, every claim, metrics, evidence relations, confidence, review notes, open questions and case history, opened at <code>/app/#case/&lt;deployment_id&gt;</code>. Explicit preview endpoints keep their public summaries. A page for every robot, company, case, product and other robot; this report and method. Research and data, not a personalised recommendation.`],
    ['Private to your account', 'Planner projects, personal watchlists and API keys. Existing subscriptions and delivered reports keep their Planner rights and contracts. New subscriptions are not sold.'],
    ['Custom reports', 'Two one-off services, on their own pages: the <a href="/robot-deployment-report/">Robot integration diagnostic</a> and the <a href="/industrial-diversification/">Industrial diversification report</a>.'],
  ])}<p>Public counts never reveal a single record: the report groups anything under ${model.aggregates.min_cell} records.</p></section>
</article>`;
  return page({ title: 'Verification Standard v1.0, method and sources · whyhumanoid', description: 'Why Humanoid? Verification Standard v1.0: evidence tiers V0–V4, industrial readiness HRL, comparable specifications, source history, corrections and editorial independence.', path: '/method/', body, type: 'article', head: verificationHead(), tail: verificationTail() });
}

const dataProviderPaths = () => (read('data/datasets/atlas.json').data_supply?.providers ?? []).map(providerPath);
export function sitemapUrls(model) {
  // The editorial sections join the sitemap only once editorial/config.json publishes them.
  return [...sitemapCore(model), NEO, ...decisionPaths.slice(1), ...universalPaths.slice(1), ...teslaPaths.slice(1), ...Object.values(deploymentPaths), ...studyPaths, ...(diversificationIndexable() ? [DV_PATHS.en, DV_PATHS.es] : []), ...(model.cm.suppliers?.suppliers.length ? [SUPPLIERS_PAGE] : []), ...editorialUrls(readEditorialStore(root)), ...interviewUrls(), ...wikiUrls(loadWiki())];
}
function sitemapCore(model) {
  return ['/', ...CATEGORIES.map((c) => c.path), ...DOCUMENT_DEPLOYMENT_PATHS, ...dataProviderPaths(), ...softwarePaths(), ...benchmarkProfilePaths(), ...benchmarkResultsPaths(), ...modelEvidencePaths(), CONFIGURATIONS_PAGE, ...simulatorsAtlas().simulators.map((e) => simulatorPath(e.slug)), ...simulatorLabs.map((name) => `/simulators/labs/${name}/`), ...(simulatorsAtlas().ecosystem ? [PATHWAYS_PATH, ...simulatorsAtlas().ecosystem.workflows.map((w) => pathwayPath(w.id)), RECIPES_PATH, LAYERS_PATH] : []), SIMULATOR_BUILDER_PATH, ASSESSMENTS_PATH, ANSWERS_PATH, ...answers(model).answers.map((a) => a.path), '/companies/', '/planner/', ...plannerAgentPaths, '/reports/', '/subscribe/', '/agents/', '/evidence/', '/deployment-planner/', '/agents/demo/', '/about/', '/contact/', '/terms/', '/privacy/', '/reports/deployment-records/', '/reports/verification/', '/method/', ...model.robots.map((r) => r.path), ...model.companies.map((c) => c.path), ...model.otherRobots.map((r) => r.path), ...REPORTS.map(reportPath), ...[...model.cm.products, ...model.cm.software].map((r) => `/components/${r.component_id.toLowerCase()}/`), ...(actuationSnapshot() ? [ACTUATION_PAGE] : []), ...(tactileSnapshot() ? [TACTILE_PAGE] : []), ...(batterySnapshot() ? [BATTERY_PAGE] : []), ...(forceTorqueSnapshot() ? [FORCE_TORQUE_PAGE] : []), ...(powerElectronicsSnapshot() ? [POWER_ELECTRONICS_PAGE] : []), ...model.cases.map(casePath), ...robotScopePaths(), COMMERCIAL_PATH, ...safetyPaths(safetySnapshot()), REG_PATH, ...orAtlasPaths(model), ...offersPaths(offersFor(model)), ...etfArchivePaths()];
}
const orAtlasPaths = (model) => { const m = orModel(model); return m ? otherRobotsPaths(m) : []; };
// <lastmod> only for pages whose content date the repository records and the page states (ops/seo/sitemap-lastmod.md);
// never the catalogue snapshot or the build date, so a new snapshot does not claim that every page changed.
export const pageLastmods = () => sitemapLastmods();
function sitemap(model) {
  const lastmods = pageLastmods();
  const urls = sitemapUrls(model);
  for (const path of lastmods.keys()) if (!urls.includes(path)) throw new Error(`sitemap lastmod for ${path}, which is not in the sitemap`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc>${lastmods.has(u) ? `<lastmod>${lastmods.get(u)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
}

// ---------- build ----------
// Public map of current addresses: robot id -> path; company id (and its organisation ids) -> path.
export function pageLinks(model = publicModel()) {
  const companies = {};
  for (const c of model.companies) {
    companies[c.id] = c.path;
    if (c.orMaker && c.orMaker.company_id !== c.id) {
      const alias = c.orMaker.company_id;
      if (model.companies.some((other) => other.id === alias)) throw Error('Conflicting maker page for ' + alias);
      companies[alias] = c.path;
    }
    for (const o of c.organization_ids || []) companies[o] ??= c.path;
  }
  for (const c of model.companies) {
    if (!c.legacyIntegratorId) continue;
    const previous = companies[c.legacyIntegratorId];
    if (previous && previous !== c.path) throw Error('Conflicting integrator address for ' + c.legacyIntegratorId);
    companies[c.legacyIntegratorId] = c.path;
  }
  return {
    robots: Object.fromEntries(model.robots.map((r) => [r.id, r.path])),
    makers: Object.fromEntries(model.robots.filter((r) => r.maker).map((r) => [r.id, r.maker.path])),
    companies,
  };
}

// Canonical company search documents come from exactly the published public company model.
export function companySearchDocuments(model = publicModel()) {
  const docs = companyDocs({ companies: model.companies }, 'preview');
  return docs.map((doc, i) => {
    const c = model.companies[i];
    const names = [...new Set([c.name, ...(c.names || []), c.entity?.canonical_name, c.integrator?.name, c.integrator?.display_name, ...(c.listings || []).flatMap(r => [r.name, r.ticker])].filter(Boolean).map(norm))];
    const tags = [...new Set([...doc.tags.split('|').filter(Boolean), ...(c.listings || []).flatMap(r => tagsFor('stocks', r))])];
    // Kepler only: the published assembly section, searchable apart from the profile haystack (server/src/search/index.js
    // reads it only when the query also names the company) and returned as its own compact evidence object.
    const assembly = keplerAssemblyEvidence(c);
    return {
      ...doc, names: '|' + names.join('|') + '|', haystack: doc.haystack + norm([...names, ...tags.map(tagLabel)].join(' ')) + ' ', tags: '|' + tags.join('|') + '|', link: c.path,
      ...(assembly ? { assembly_evidence: assembly, assembly_haystack: ` ${norm([assembly.title, assembly.note, ...KEPLER_ASSEMBLY_ALIASES].join(' '))} ` } : {}),
    };
  });
}

export function buildPages(registry = readRegistry()) {
  const model = publicModel(registry);
  const files = agentDiscoveryFiles(SITE, API_ORIGIN, { answers: answers(model).answers.map((a) => ({ label: a.question, path: a.path, markdown: a.markdown, summary: a.description })) });
  // The home adoption table and D1 search can link directly to a projection slug.
  for (const customer of model.anonymousCustomers) {
    const ids = new Set(model.depPreview.filter(r => r.organization_id === customer.id).map(r => r.deployment_id));
    const matches = model.cases.filter(c => ids.has(c.id));
    if (matches.length !== 1) throw Error('Review anonymous customer case mapping: ' + customer.id);
    const to = casePath(matches[0]);
    files.set(`companies/${customer.slug}/index.html`, redirectPage(to, 'deployment evidence'));
  }
  files.set('data/companies/search.json', JSON.stringify({ version: 1, documents: companySearchDocuments(model) }) + '\n');
  for (const rb of model.robots) {
    files.set(`${rb.path.slice(1)}index.html`, robotPage(rb, model));
    const markdown = publicRobotMarkdown(rb, model);
    files.set(robotMarkdownPath(rb).slice(1), markdown);
    const history = robotHistory(rb);
    if (history) files.set(historyJsonPath(rb.path).slice(1), `${JSON.stringify(robotHistoryJson(history, { site: SITE, exportedAt: robotHistorySnapshot().exported_at }), null, 1)}\n`);
    // Keep the short discovery example anchored to the catalogue ID, even if the robot is renamed.
    if (Number(rb.id) === 16) files.set('robots/atlas.md', markdown);
  }
  // Company news histories (Javier, 2 Dec 2026): the reviewed relations of every ready News item
  // (editorial/news-companies.json). A missing or stale assessment, or any structural error, stops the build.
  const editorialStore = readEditorialStore(root);
  const newsItems = newsInventory(editorialStore);
  const newsSidecar = readNewsCompanies(root);
  const newsProblems = newsCompanyProblems(newsSidecar, newsItems, model);
  if (newsProblems.errors.length) throw new Error(`editorial/news-companies.json: ${newsProblems.errors.slice(0, 10).join('; ')}${newsProblems.errors.length > 10 ? ` and ${newsProblems.errors.length - 10} more` : ''} (node tools/news-companies.mjs check)`);
  model.news = companyNews(newsSidecar, newsItems, model, { live: editorialLive(editorialStore.config) });
  // A chapter collection owns no parallel company landing. Ask the same
  // catalogue renderer to compose the overview exactly once for each pilot.
  const pilots = new Map(model.companies.filter(c=>profilePaths.includes(c.path)).map(c=>[c.path,c]));
  const studyContext = {
    page, crumbs, assetVersion,
    hasNews: path => Boolean(model.news?.byCompany.get(path)?.length),
    history: path => robotHistory({path}),
    companyOverview(path,study){
      const c=pilots.get(path);
      if(!c)throw Error('Missing or repeated study company '+path);
      pilots.delete(path);
      return companyPage(c,model,study);
    }
  };
  for (const render of [decisionPages,universalPages,teslaPages]) {
    for(const [file,contents] of render(studyContext)) {
      if(files.has(file))throw Error('Duplicate company output '+file);
      files.set(file,contents);
    }
  }
  if(pilots.size)throw Error('Unrendered company profiles: '+[...pilots.keys()]);
  for (const c of model.companies) if(!profilePaths.includes(c.path)) files.set(`${c.path.slice(1)}index.html`, companyPage(c, model));
  { const missing = Object.keys(EXPOSURE.securities).filter((k) => !EXPOSURE_RENDERED.has(k)); if (missing.length) throw new Error(`Documented Humanoid Exposure: no company page for ${missing.join(', ')}`); }
  { const missing = Object.keys(ETF_PROFILES.profile_weights).filter((k) => etfProfileKey(k) && !ETF_RENDERED.has(k)); if (missing.length) throw new Error(`ETF Holdings & Overlap: no company page for ${missing.join(', ')}`); }
  for (const r of model.otherRobots) files.set(`${r.path.slice(1)}index.html`, otherRobotPage(r, model));
  for (const [f, html] of offerPages(model)) files.set(f, html);
  for (const [f, html] of answerPages(model)) files.set(f, html);
  // Blog and News (editorial/, tools/editorial-view.mjs): noindex and outside the sitemap until live; /newsletter/
  // addresses redirect to the Blog.
  // The daily briefing preview (Javier, 2 Dec 2026): a pilot email mockup at the top of /news/ only, from the reviewed
  // fixture editorial/daily-preview.json (tools/daily-preview-view.mjs). Not part of the archive or the sitemap.
  // Why Humanoid? Daily signup (2 Dec 2026, tools/daily-signup-view.mjs): the double opt-in form above that sample,
  // the only call to action, with its script; the two noindex pages of the flow stay outside the sitemap.
  // The signup has its own stylesheet (assets/daily-signup.css), shared with the home page hero (tools/build-site.mjs).
  const dailyCss = `<link rel="stylesheet" href="/assets/daily-signup.css?v=${assetVersion('assets/daily-signup.css')}">\n`;
  const previewCss = `<link rel="stylesheet" href="/assets/daily-preview.css?v=${assetVersion('assets/daily-preview.css')}">\n`;
  const daily = editorialStore.daily ?? [];
  const latestDaily = daily[0];
  const newsTop = { omitGroupId: latestDaily ? dailyGroupId(latestDaily.edition.date) : null,
    html: `${renderDailySignup({ variant: 'home' })}\n` + (latestDaily ? `${renderDailyWeb(latestDaily, { latest: true, corrections: editorialStore.corrections, renderCorrection: correctionNote })}\n<h2 class="dp-archive" id="news-archive">News archive</h2>` : renderDailyPreview(readDailyPreview(root))),
    head: `${previewCss}${dailyCss}<script src="/assets/daily-signup.js?v=${assetVersion('assets/daily-signup.js')}" defer></script>\n` };
  for (const [f, html] of editorialPages(editorialStore, { page, crumbs, assetVersion, redirect: redirectPage, newsTop, relatedCompanies: (id) => relatedCompaniesHtml(model.news.byItem.get(id)) })) files.set(f, html);
  files.set(`${CHECK_INBOX_PATH.slice(1)}index.html`, page({ title: 'Check your inbox · Why Humanoid? Daily', description: 'Confirm your Why Humanoid? Daily subscription with the link we have emailed you.', path: CHECK_INBOX_PATH, noindex: true, head: dailyCss,
    body: `${crumbs([['/news/', 'News'], [null, 'Check your inbox']])}\n${checkInboxBody()}` }));
  files.set(`${CONFIRM_PATH.slice(1)}index.html`, page({ title: 'Confirm your subscription · Why Humanoid? Daily', description: 'Confirm your Why Humanoid? Daily subscription.', path: CONFIRM_PATH, noindex: true, head: `<meta name="referrer" content="no-referrer">\n${dailyCss}`,
    body: `${crumbs([['/news/', 'News'], [null, 'Confirm subscription']])}\n${confirmBody()}`, tail: `\n<script src="/assets/daily-confirm.js?v=${assetVersion('assets/daily-confirm.js')}" defer></script>` }));
  for (const [f, html] of interviewPages({ page, crumbs, assetVersion })) files.set(f, html);
  // Wiki (Javier, 30 Nov 2026): robotics concepts with encyclopedia article structure, from knowledge/wiki/ (validated
  // in tools/wiki-model.mjs, outside the published site). Free, indexed and in the sitemap.
  const wiki = loadWiki();
  for (const [f, html] of wikiPages(wiki, { page, crumbs, assetVersion })) files.set(f, html);
  // The ten categories, in the confirmed order (access matrix, 23 Nov 2026).
  files.set('humanoids/index.html', humanoidsCategory(model));
  addNeo(files, {site:SITE, page, crumbs, version:assetVersion, api:API_ORIGIN, jsonLdScript});
  files.set('deployments/index.html', deploymentsCategory(model));
  files.set(outcomesFile,exportOutcomes(model.cases));
  for (const [f, content] of graphicFiles(humanoidCases(model.cases, robotScopeSnapshot()),model.depSnapshot)) files.set(f,content);
  for (const [f, html] of casePages(model)) files.set(f, html);
  for (const [f, html] of commercialPages(model)) files.set(f, html);
  for (const [f, contents] of documentDeploymentFiles({ page, crumbs, assetVersion })) {
    if (files.has(f)) throw new Error(`Documentation service route conflicts with ${f}`);
    files.set(f, contents);
  }
  for (const [f, html] of safetyPages(model)) files.set(f, html);
  if (files.has(`${REG_PATH.slice(1)}index.html`)) throw new Error(`${REG_PATH} conflicts with another page`);
  files.set(`${REG_PATH.slice(1)}index.html`, regulationsPage(model));
  for (const [f, html] of robotScopePages(model)) { if (files.has(f)) throw new Error(`Robot type page conflicts with ${f}`); files.set(f, html); }
  files.set('components/index.html', componentsCategory(model));
  if (model.cm.suppliers?.suppliers.length) files.set('components/suppliers/index.html', page({
    ...supplierPageMeta(model.cm.suppliers),
    path: SUPPLIERS_PAGE, section: 'components', wide: true, head: componentsHead(),
    body: `${crumbs([['/', 'whyhumanoid'], ['/components/', 'Components'], [null, 'Component suppliers']])}<article class="entity atlas-page cx">${renderSupplierDirectory(model.cm.suppliers, model.cm.products)}</article>`,
  }));
  for (const [f, html] of componentPages(model)) files.set(f, html);
  { const asc = actuationPage(model); if (asc) files.set(`${ACTUATION_PAGE.slice(1)}index.html`, asc); }
  { const tsc = tactilePage(model); if (tsc) files.set(`${TACTILE_PAGE.slice(1)}index.html`, tsc); }
  { const bsc = batteryPage(model); if (bsc) files.set(`${BATTERY_PAGE.slice(1)}index.html`, bsc); }
  { const ftsc = forceTorquePage(model); if (ftsc) files.set(`${FORCE_TORQUE_PAGE.slice(1)}index.html`, ftsc); }
  { const pesc = powerElectronicsPage(model); if (pesc) files.set(`${POWER_ELECTRONICS_PAGE.slice(1)}index.html`, pesc); }
  files.set('integrators/index.html', integratorsCategory(model));
  files.set('integrators/evidence-review/index.html', integratorAssessmentsPage(model));
  // Software (30 Nov 2026): the explorer, the ten source-reviewed profiles and the comparison once data/software/ is
  // published (tools/export-software.mjs); until then, the plain directory.
  if (softwareAtlasExists()) for (const [f, html] of softwarePages(model)) files.set(f, html);
  else files.set('software/index.html', directoryCategory('software', 'software', model, { lists: [['software', 'Software and robot foundation models'], ['world_model', 'World models']] }));
  simulatorPages(files);
  files.set('datasets/index.html', datasetsCategory());
  { const atlas = read('data/datasets/atlas.json');
    for (const provider of atlas.data_supply?.providers ?? []) {
      const path = providerPath(provider);
      files.set(path.slice(1) + 'index.html', page({title: `${provider.name}: robot-learning data services and conditions · whyhumanoid`,description: provider.summary,path,section:'datasets',head:`<link rel="stylesheet" href="/assets/data-supply.css?v=${assetVersion('assets/data-supply.css')}">`,body:crumbs([['/','whyhumanoid'],['/datasets/','Datasets'],['/datasets/#data-supply','Data providers'],[null,provider.name]])+'<article class="entity supply-profile">'+renderProviderProfile(atlas,provider)+'</article>'}));
    }
  }
  files.set('benchmarks/index.html', benchmarksCategory(model));
  for (const [f, html] of benchmarkProfilePages()) files.set(f, html);
  for (const [f, html] of benchmarkResultsPages()) files.set(f, html);
  for(const m of [null,...modelEvidence().models]){const path=m?m.path:'/benchmarks/models/';files.set(path.slice(1)+'index.html',page({title:(m?m.name+': evidence passport':'Model evidence passports')+' · whyhumanoid',description:'Source-linked model checkpoints, benchmarks, conditions and uncertainty. No cross-benchmark ranking.',path,section:'benchmarks',wide:true,head:'<link rel="stylesheet" href="/assets/benchmark-evidence.css">',body:crumbs([['/','whyhumanoid'],['/benchmarks/','Benchmarks'],[null,m?m.name:'Model passports']])+'<article class="entity bev">'+emailOff(m?renderModelPassport(m):renderModelIndex())+'</article>'}));}
  files.set('investment/index.html', investmentCategory(model));
  { const etfPages = etfPagesFor(model); for (const path of etfArchivePaths()) files.set(`${path.slice(1)}index.html`, etfPages.get(path)()); }
  files.set('other-robots/index.html', otherRobotsCategory(model));
  for (const [f, html] of otherRobotsAtlasPages(model)) files.set(f, html);
  const atlas = orModel(model);
  for (const x of atlas?.models ?? []) {
    if (x.kind !== 'humanoid') files.set(x.path.slice(1) + 'model.md', modelNotes(SITE, atlas, x));
  }
  files.set('research/index.html', reportsCategory(model));
  files.set('reports/index.html', reportsServicePage());
  const caseStyle = `<link rel="stylesheet" href="/assets/novares-sesena.css?v=${assetVersion('assets/novares-sesena.css')}">\n`;
  checkInfographics(series,file=>readFileSync(new URL(file,root)));
  for (const study of series) files.set(study.file,study.csv());
  for (const [lang,path] of Object.entries(deploymentPaths)) {
    const t = deploymentCopy(lang);
    const head = servicesHead() + diversificationReportHead() + `<link rel="stylesheet" href="/assets/diversification-campaign.css?v=${assetVersion('assets/diversification-campaign.css')}">\n`;
    const body = crumbs([['/', 'whyhumanoid'], ['/reports/', t.crumbs[0]], [null, t.crumbs[1]]]) + deploymentReportBody(lang,t,assetVersion);
    const tail = `<script src="/assets/deployment-report.js?v=${assetVersion('assets/deployment-report.js')}" defer></script>`;
    files.set(path.slice(1)+'index.html',page({title:t.title,description:t.description,path,body,head:head+caseStyle,lang,tail,alternates:{...deploymentPaths,'x-default':deploymentPaths.en}}));
    for (const item of series) {
      const study = edition(item,lang,assetVersion);
      const trail = crumbs([['/', 'whyhumanoid'], ['/reports/',t.crumbs[0]], [path,t.crumbs[1]], [null,item.crumb[lang]]]);
      files.set(item.paths[lang].slice(1)+'index.html',page({
        ...study, path:item.paths[lang], body:trail+study.body, type:'article', lang, head:caseStyle,
        alternates:{...item.paths,'x-default':item.paths.en}
      }));
    }
  }
  for (const [f, html] of diversificationPages()) files.set(f, html);
  files.set('planner/index.html', plannerServicePage());
  for (const r of REPORTS) files.set(`${reportPath(r).slice(1)}index.html`, externalReportPage(r));
  files.set('subscribe/index.html', subscribePage(model));
  files.set('agents/index.html', agentsPage());
  files.set('evidence/index.html', evidencePage());
  files.set('deployment-planner/index.html', plannerPage());
  for (const { body, path, title, description } of plannerAgentPages()) {
    const trail = path === PLANNER_AGENTS_PATH ? [] : [[PLANNER_AGENTS_PATH, 'Planner agents']];
    const breadcrumbs = crumbs([['/', 'whyhumanoid'], ['/planner/', 'Planner'], ...trail, [null, title]]);
    const head = `<link rel="stylesheet" href="/assets/planner-agents.css?v=${assetVersion('assets/planner-agents.css')}">\n`;
    files.set(`${path.slice(1)}index.html`, page({ title: `${title} · whyhumanoid`, description, path, body: breadcrumbs + body, head }));
  }
  files.set('agents/demo/index.html', demoPage());
  files.set('privacy/index.html', privacyPage());
  files.set('about/index.html', aboutPage());
  files.set('contact/index.html', contactPage());
  files.set('community/index.html', page({ title: 'Your Integrarobot community gift · whyhumanoid', description: 'Activate your invitation to 12 months of full Why Humanoid? data access, without a card or automatic renewal.', path: '/community/', noindex: true, head: `<meta name="referrer" content="no-referrer">\n<link rel="stylesheet" href="/assets/contact.css?v=${assetVersion('assets/contact.css')}">`, body: communityBody(), tail: `<script src="/assets/community.js?v=${assetVersion('assets/community.js')}" defer></script>` }));
  files.set('terms/index.html', termsPage());
  // /robots/ was the index of robot pages until 23 Nov 2026: it now points to the Humanoids category.
  files.set('robots/index.html', redirectPage('/humanoids/', 'the humanoid robots'));
  files.set('companies/index.html', companiesIndex(model));
  files.set('reports/deployment-records/index.html', reportPage(model));
  files.set('reports/verification/index.html', page({ title: 'Verification coverage baseline: November 2026 · whyhumanoid', description: 'The first 25-model source review under Why Humanoid? Verification Standard v1.0, with per-attribute evidence coverage, source links and open questions.', path: '/reports/verification/', type: 'article', head: verificationHead(), body: `${crumbs([['/', 'whyhumanoid'], ['/research/', 'Research'], [null, 'Verification coverage']])}<article class="entity"><h1>Verification coverage <em>November 2026</em></h1><p class="lede">An initial primary-source review of 25 selected humanoid models. This baseline makes the evidence gaps visible; it does not certify their performance.</p><p><a href="/method/#verification-standard">Read Verification Standard v1.0</a></p>${renderVerificationReport(read('data/verification/report-quarterly.json'), read('data/verification/audit-cohort.json'), VERIFICATION_ARCHIVES)}</article>` }));
  files.set('method/index.html', methodPage(model));
  files.set('sitemap.xml', sitemap(model));
  files.set('404.html', notFound());
  files.set('data/robot-deployments.json', JSON.stringify(robotIndex(model))+'\n');
  files.set('data/pages.json', `${JSON.stringify(pageLinks(model))}\n`);
  { const p = fundingPathProblems(files); if (p.length) throw new Error(`Humanoid Funding Tracker: ${p.join('; ')}`); }

  // Registry: every slug ever published stays reachable.
  const nextReports = {};
  for (const [id, slugs] of Object.entries(registry.reports ?? {})) nextReports[id] = [...slugs];
  for (const r of REPORTS) { (nextReports[r.page_id] ??= []).includes(r.slug) || nextReports[r.page_id].push(r.slug); }
  const next = { note: 'Every public page address ever published (tools/build-pages.mjs). Append-only: retired slugs become redirects. Robots are served at /humanoids/<slug>/ since 23 Nov 2026; every robot slug also answers at /robots/<slug>/ with a redirect. Deployment cases (/deployments/<slug>/, since 24 Nov 2026) are keyed by the deployment id of the Deployments tab.', robots: {}, companies: {}, other_robots: {}, reports: nextReports, deployments: {} };
  for (const [id, slugs] of Object.entries(registry.deployments ?? {})) next.deployments[id] = [...slugs];
  for (const k of model.cases) { (next.deployments[k.id] ??= []).includes(k.slug) || next.deployments[k.id].push(k.slug); }
  for (const [id, slugs] of Object.entries(registry.robots ?? {})) next.robots[id] = [...slugs];
  for (const [id, v] of Object.entries(registry.companies ?? {})) next.companies[id] = { slugs: [...v.slugs], robots: [...(v.robots ?? [])], organization_ids: [...(v.organization_ids ?? [])] };
  for (const [key, slugs] of Object.entries(registry.other_robots ?? {})) next.other_robots[key] = [...slugs];
  for (const r of model.otherRobots) { (next.other_robots[r.key] ??= []).includes(r.slug) || next.other_robots[r.key].push(r.slug); }
  // Software profiles and comparisons (30 Nov 2026): every address ever published stays answering.
  next.software = [...new Set([...(registry.software ?? []), ...softwarePaths()])];
  if (registry.component_suppliers || model.cm.suppliers?.suppliers.length) next.component_suppliers = [...new Set([...(registry.component_suppliers ?? []), ...(model.cm.suppliers?.suppliers.length ? [SUPPLIERS_PAGE] : [])])];
  if (registry.dataset_providers || dataProviderPaths().length) next.dataset_providers = [...new Set([...(registry.dataset_providers ?? []), ...dataProviderPaths()])];
  // Wiki addresses (30 Nov 2026): append-only too; a withdrawn article keeps answering with a retired page.
  next.wiki = [...new Set([...(registry.wiki ?? []), ...wikiUrls(wiki)])];
  // Benchmark profiles (30 Nov 2026): append-only; a withdrawn profile keeps answering with a retired page.
  // Benchmark results pages (1 Dec 2026) join the same list: a page that the pagination no longer needs points to the index.
  next.benchmarks = [...new Set([...(registry.benchmarks ?? []), ...benchmarkProfilePaths(), ...benchmarkResultsPaths(), ...modelEvidencePaths(), CONFIGURATIONS_PAGE])];
  next.safety = [...new Set([...(registry.safety ?? []), ...safetyPaths(safetySnapshot())])];
  // Deployments by robot type (16 Dec 2026): append-only.
  if (registry.deployment_robot_types || robotScopePaths().length) next.deployment_robot_types = [...new Set([...(registry.deployment_robot_types ?? []), ...robotScopePaths()])];
  next.deployment_commercial = [...new Set([...(registry.deployment_commercial ?? []), COMMERCIAL_PATH])];
  // Investment archive pages (ETF Holdings & Overlap: the two-fund archive, the history page and every dated four-fund
  // cut, once a four-fund snapshot is current): append-only.
  if (registry.investment || etfArchivePaths().length) next.investment = [...new Set([...(registry.investment ?? []), ...etfArchivePaths()])];
  // Commercial offers (2 Dec 2026): offer ids are stable, so every published offer address keeps answering.
  next.offers = [...new Set([...(registry.offers ?? []), ...offersPaths(offersFor(model))])];
  // Answers (7 Dec 2026): append-only; a withdrawn answer keeps answering with a retired page.
  next.answers = [...new Set([...(registry.answers ?? []), ANSWERS_PATH, ...answers(model).answers.map((a) => a.path)])];
  // News item pages (/news/<edition_id>/<NN>/, 1 Dec 2026): append-only, and every registered address must still be
  // built, because an item URL keeps showing the same story (ops/editorial/README.md, News item identity).
  const newsPaths = [...files.keys()].filter((f) => /^news\/[^/]+\/\d{2}\/index\.html$/.test(f)).map((f) => `/${f.slice(0, -'index.html'.length)}`).sort();
  next.news = [...new Set([...(registry.news ?? []), ...newsPaths])];
  const lostNews = next.news.filter((p) => !files.has(`${p.slice(1)}index.html`));
  if (lostNews.length) throw new Error(`News item addresses no longer built (retire them in a reviewed change): ${lostNews.slice(0, 5).join(', ')}`);
  // Other Robots atlas (1 Dec 2026): model and workflow slugs per OR id, and every section page, append-only.
  next.other_robot_atlas = Object.fromEntries(Object.entries(registry.other_robot_atlas ?? {}).map(([id, v]) => [id, [...v]]));
  const orm = orModel(model, registry);
  for (const x of [...(orm?.models ?? []).filter((y) => y.kind === 'page'), ...(orm?.scenarios ?? [])]) { const id = x.model_id ?? x.scenario_id; (next.other_robot_atlas[id] ??= []).includes(x.slug) || next.other_robot_atlas[id].push(x.slug); }
  next.other_robot_pages = [...new Set([...(registry.other_robot_pages ?? []), ...orAtlasPaths(model)])];
  for (const rb of model.robots) { const s = rb.path.split('/')[2]; (next.robots[rb.id] ??= []).includes(s) || next.robots[rb.id].push(s); }
  for (const c of model.companies) {
    const e = (next.companies[c.id] ??= { slugs: [], robots: [], organization_ids: [] });
    if (!e.slugs.includes(c.slug)) e.slugs.push(c.slug);
    for (const id of c.robots || []) if (!e.robots.includes(id)) e.robots.push(id);
    for (const o of c.organization_ids || []) if (!e.organization_ids.includes(o)) e.organization_ids.push(o);
  }
  const current = new Set([...files.keys()].filter((f) => /^(humanoids|companies)\/[^/]+\/index\.html$/.test(f)).map((f) => f.split('/')[1]));
  const add = (file, html) => { if (files.has(file)) throw new Error(`retired address clashes with a current page: ${file}`); files.set(file, html); };
  // Records moved out of the Humanoids tab (tools/humanoids-identity.json, 25 Nov 2026): their address keeps a labelled
  // historical page with their last public values, pointing to where the record now lives; never counted as robots.
  const movedById = new Map((read('data/humanoids-catalogue.json').moved ?? []).map((m) => [m.id, m]));
  for (const [id, slugs] of Object.entries(next.robots)) {
    const rb = model.robotById.get(Number(id));
    const mv = movedById.get(Number(id));
    if (!rb && mv) {
      for (const s of slugs) {
        add(`humanoids/${s}/index.html`, movedRobotPage(mv, `/humanoids/${s}/`));
        add(`robots/${s}/index.html`, redirectPage(`/humanoids/${s}/`, mv.record.Robot));
      }
      continue;
    }
    for (const s of slugs) {
      // Every robot slug ever published answers at /robots/<slug>/ (the address until 23 Nov 2026).
      add(`robots/${s}/index.html`, rb ? redirectPage(rb.path, `${rb.name} by ${rb.lab}`) : gonePage(`/robots/${s}/`, 'robot'));
      if (rb && rb.path === `/humanoids/${s}/`) continue;
      if (current.has(s) && files.has(`humanoids/${s}/index.html`)) throw new Error(`retired robot slug ${s} is now another robot's page`);
      add(`humanoids/${s}/index.html`, rb ? redirectPage(rb.path, `${rb.name} by ${rb.lab}`) : gonePage(`/humanoids/${s}/`, 'robot'));
    }
  }
  for (const [id, v] of Object.entries(next.companies)) {
    let c = model.companies.find((x) => x.id === id);
    c ??= model.companies.find((x) => x.orMaker?.company_id === id);
    // A renamed company keeps its robots or organisation ids: its old addresses follow it.
    c ??= model.companies.find((x) => (x.robots || []).some((r) => v.robots.includes(r)) || (x.organization_ids || []).some((o) => v.organization_ids.includes(o)));
    // A listed company that a fuller export now joins to another company (same web address, e.g. Hexagon AB with
    // Hexagon Robotics, 25 Nov 2026) follows it: its old address redirects there.
    c ??= /^lst_/.test(id) ? model.companies.find((x) => (x.listings || []).some((l) => `lst_${slugify(l.name)}` === id)) : undefined;
    // A component maker may gain its first humanoid profile. Its former host-based identity joins that maker;
    // keep every earlier company address pointing to the same company rather than retiring it.
    c ??= /^cmp_/.test(id) ? model.companies.find((x) => (x.hosts || []).includes(id.slice(4))) : undefined;
    for (const s of v.slugs) {
      if (c && c.slug === s) continue;
      // A listed or directory company that the deployment records now name joins that company: its address still
      // serves the same company, so it is kept as the current page, not retired (24 Nov 2026).
      if (!c && files.has(`companies/${s}/index.html`) && /^(lst|int|cmp|mfg)_/.test(id)) continue;
      add(`companies/${s}/index.html`, c ? redirectPage(c.path, c.name) : gonePage(`/companies/${s}/`, 'company'));
    }
  }
  const reportById = new Map(REPORTS.map((r) => [r.page_id, r]));
  for (const [id, slugs] of Object.entries(next.reports)) {
    const r = reportById.get(id);
    for (const s of slugs) {
      if (r && r.slug === s) continue;
      add(`reports/${s}/index.html`, r ? redirectPage(reportPath(r), r.title) : gonePage(`/reports/${s}/`, 'report'));
    }
  }
  // A case whose deployment id is gone, or whose slug changed, keeps answering: a redirect to its page or to all cases.
  const caseById = new Map(model.cases.map((k) => [k.id, k]));
  for (const [id, slugs] of Object.entries(next.deployments)) {
    const k = caseById.get(id);
    for (const s of slugs) {
      if (k && k.slug === s) continue;
      add(`deployments/${s}/index.html`, k ? redirectPage(casePath(k), 'this deployment case') : gonePage(`/deployments/${s}/`, 'deployment case'));
    }
  }
  const otherByKey = new Map(model.otherRobots.map((r) => [r.key, r]));
  // Entries moved out of Other Robots by a reviewed workbook write (27 Nov 2026) redirect to where the entity now lives.
  const otherMoves = JSON.parse(readFileSync(new URL('tools/other-robots-moves.json', root), 'utf8'));
  const { moves, relinked } = otherMoves;
  // An entry whose source link was corrected has a new key (the key holds the link): it stays the same record.
  for (const [from, to] of Object.entries(relinked)) if (otherByKey.has(from) || !otherByKey.has(to)) throw new Error(`other-robots relink ${from}: expected only ${to} in the list`);
  for (const [key, slugs] of Object.entries(next.other_robots)) {
    const r = otherByKey.get(relinked[key] ?? key);
    const move = r ? null : moves[key];
    if (move && !files.has(`${move.to.slice(1)}index.html`)) throw new Error(`other-robots move ${key}: destination ${move.to} is not a page of this build`);
    for (const s of slugs) {
      if (r && r.slug === s) continue;
      add(`other-robots/${s}/index.html`, r ? redirectPage(r.path, r.name) : move ? redirectPage(move.to, move.label) : gonePage(`/other-robots/${s}/`, 'other robot'));
    }
  }
  for (const path of next.software) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'software profile'));
  for (const path of next.component_suppliers ?? []) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'component supplier directory'));
  for (const path of next.wiki) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'wiki article'));
  for (const path of next.benchmarks) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, path.startsWith('/benchmarks/results/') ? redirectPage('/benchmarks/results/', 'the benchmark results') : gonePage(path, 'benchmark profile'));
  for (const path of next.safety) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'safety page'));
  // A registered archive keeps answering with its dated content even if the four-fund snapshot is withdrawn.
  for (const path of next.investment ?? []) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, path === ETF_ARCHIVE_PATH ? etfArchivePage(model) : gonePage(path, 'investment page'));
  // A registered four-fund cut is never retired: its snapshot is immutable (tools/etf-overlap-history.mjs).
  { const lost = (next.investment ?? []).filter((p) => p.startsWith('/investment/etf-overlap/four-funds/') && !etfArchivePaths().includes(p)); if (lost.length && !isFixtureDir()) throw new Error(`ETF four-fund cuts no longer listed: ${lost.join(', ')}`); }
  // Nor is a registered exact-date group (tools/etf-overlap-groups.mjs).
  { const lost = (next.investment ?? []).filter((p) => p.startsWith('/investment/etf-overlap/groups/') && !etfArchivePaths().includes(p)); if (lost.length && !isFixtureDir()) throw new Error(`ETF exact-date groups no longer listed: ${lost.join(', ')}`); }
  for (const path of next.dataset_providers ?? []) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'data provider'));
  for (const path of next.offers) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'commercial offer'));
  for (const path of next.answers) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'answer'));
  for (const path of next.other_robot_pages) if (!files.has(`${path.slice(1)}index.html`)) add(`${path.slice(1)}index.html`, gonePage(path, 'other robot'));
  for (const key of Object.keys(moves)) if (otherByKey.has(key)) throw new Error(`other-robots move ${key}: the entry is still listed in Other Robots`);
  return { files, registry: next, model };
}

function listGenerated() {
  const out = [];
  for (const dir of GENERATED_DIRS) {
    const base = new URL(`${dir}/`, root);
    if (!existsSync(base)) continue;
    const walk = (rel) => { for (const e of readdirSync(new URL(rel, base), { withFileTypes: true })) { const p = `${rel}${e.name}`; if (e.isDirectory()) walk(`${p}/`); else if (dir !== 'simulators' || p.endsWith('index.html')) out.push(`${dir}/${p}`); } };
    walk('');
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (isFixtureDir()) throw new Error(`ETF_OVERLAP_DIR=${process.env.ETF_OVERLAP_DIR} points at a fixture: the site is never built from one (unset it)`);
  const { files, registry, model } = buildPages();
  // Status has its own standalone template, outside the catalogue sitemap.
  files.set('status/index.html', readFileSync(new URL('tools/status/index.html', root), 'utf8')
    .replace('<!-- search:head -->', contentSearchHead)
    .replace('<!-- search:form -->', catalogueSearch()));
  const regText = `${JSON.stringify(registry, null, 2)}\n`;
  const downloads = plannerAgentDownloads();
  const stale = listGenerated().filter((f) => !files.has(f) && !downloads.has(f));
  if (process.argv.includes('--check')) {
    const problems = [];
    for (const [f, body] of files) if (!existsSync(new URL(f, root)) || readFileSync(new URL(f, root), 'utf8') !== body) problems.push(`${f} is not the build`);
    for (const [f, body] of downloads) if (!existsSync(new URL(f, root)) || !body.equals(readFileSync(new URL(f, root)))) problems.push(`${f} is not the build`);
    if (!existsSync(new URL(REGISTRY, root)) || readFileSync(new URL(REGISTRY, root), 'utf8') !== regText) problems.push(`${REGISTRY} lacks addresses of the current build`);
    for (const f of stale) problems.push(`${f} is not produced by the build`);
    if (problems.length) {
      console.error(`Public pages check FAILED (${problems.length}): run node tools/build-pages.mjs\n- ${problems.slice(0, 20).join('\n- ')}`);
      process.exit(1);
    }
  } else {
    for (const f of stale) rmSync(new URL(f, root));
    for (const [f, body] of [...files, ...downloads]) { mkdirSync(dirname(fileURLToPath(new URL(f, root))), { recursive: true }); writeFileSync(new URL(f, root), body); }
    writeFileSync(new URL(REGISTRY, root), regText);
  }
  const entityPages = [...files.keys()].filter((f) => /^(robots|humanoids|companies|other-robots)\/[^/]+\/index\.html$/.test(f)).length;
  const redirects = entityPages - model.robots.length - model.companies.length - model.otherRobots.length;
  console.log(`Public pages ${process.argv.includes('--check') ? 'are current' : 'written'}: ${CATEGORIES.length} categories, ${model.robots.length} humanoid robots, ${model.otherRobots.length} other robots, ${model.companies.length} companies, ${redirects} redirect or retired addresses, sitemap with ${sitemapUrls(model).length} URLs.`);
}
