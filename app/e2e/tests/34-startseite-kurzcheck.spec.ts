// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/pages/Home.tsx
import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

// Anforderung #34: Landingpage nach Home-Mock (.mock/home/) mit zwei Themen und KI-Readiness-Kurzcheck.
// Sollwerte aus content/topics/home v1_de.md, .mock/home/index.html und .mock/home/script.js (Variante 7).
// Anforderung #164: Die Themenzeilen stehen ohne Nummern in einer ungeordneten Liste, die neuere Erstveröffentlichung
// zuerst (Vibe Coding vom 17.11.2026 vor Softwareentwicklung vom 06.11.2026, Spezifikation im Ticket). Die Themenzeile
// über der Leitfrage ist das Artikel-Topic der Sprachfassung.

const DIMENSIONS = [
  ['Strategie und Wirtschaftlichkeit', 'Wissen wir, wofür wir KI einsetzen und ob es sich lohnt?'],
  ['Ressourcenplanung und Kompetenzen', 'Haben wir die Menschen, die Zeit und das Wissen, um mit KI zu arbeiten?'],
  ['Betrieb', 'Läuft unsere KI-Anwendung auch dann zuverlässig, wenn niemand danebensitzt?'],
  ['Governance und Compliance', 'Wissen wir, unter welchen rechtlichen und vertraglichen Bedingungen wir KI einsetzen dürfen?'],
  ['Agenten und Prozesse', 'Ist KI sinnvoll in unsere Arbeitsabläufe eingebunden?'],
  ['Technologie und Infrastruktur', 'Haben wir eine technische Grundlage, auf der wir weitere KI-Anwendungen aufbauen können?'],
  ['Daten und Wissen', 'Findet die KI die Informationen, die sie für ihre Aufgabe braucht, und sind diese verlässlich?'],
  ['Sicherheit und Zuverlässigkeit', 'Können wir nachweisen, dass unsere KI-Anwendung verlässlich und sicher arbeitet?'],
] as const;

/** Die beiden bestehenden Themeneinträge in der Reihenfolge ihrer Erstveröffentlichung, neueste zuerst. */
const TOPICS = [
  {
    title: 'Vibe Coding',
    titleEn: 'Vibe Coding',
    question: 'Du beschreibst, was du möchtest, und die KI schreibt den Code. Was kann da schon schiefgehen?',
    text: 'Warum „Mach es irgendwie moderner“ selten reicht – und wie aus Vibe Coding sinnvolle Ergebnisse werden.',
    path: 'themen/vibe-coding',
  },
  {
    title: 'Softwareentwicklung',
    titleEn: 'Software Development',
    question: 'Wenn KI uns die langweilige Arbeit abnimmt, wird Softwareentwicklung endlich kreativer?',
    text: 'Wie Agenten-Teams mit klaren Tests und Gates Software entwickeln – und wo der Mensch die Verantwortung behält.',
    path: 'themen/softwareentwicklung',
  },
] as const;

const UI = {
  de: {
    answers: { ja: 'Ja', nein: 'Nein', skip: 'Überspringen' },
    count: (n: number) => `Frage ${n} von 8`,
    result: (n: number) => `${n} von 8 Leitfragen mit Ja.`,
    start: 'Selbsteinschätzung starten',
    check: 'KI Readiness einschätzen',
  },
  en: {
    answers: { ja: 'Yes', nein: 'No', skip: 'Skip' },
    count: (n: number) => `Question ${n} of 8`,
    result: (n: number) => `${n} of 8 guiding questions answered Yes.`,
    start: 'Start self-assessment',
    check: 'Assess your AI readiness',
  },
} as const;

type Answer = 'ja' | 'nein' | 'skip';
const check = (page: Page) => page.locator('#ki-readiness');
const topicList = (page: Page) => page.locator('#themen-liste');
const question = (page: Page) => check(page).getByRole('heading', { level: 2 });
/** Zeile eines Themeneintrags; andere Tests veröffentlichen parallel weitere Themenartikel. */
const topicRow = (page: Page, lang: 'de' | 'en', path: string) =>
  topicList(page).getByRole('listitem').filter({ has: page.locator(`a[href="/${lang}/${path}"]`) });
/** Linkziele der Liste in der angezeigten Reihenfolge. */
const topicTargets = (page: Page) => topicList(page).getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href')));

/** Beantwortet die aktuelle Frage und wartet, bis die nächste Frage bzw. das Ergebnis angezeigt wird. */
async function answer(page: Page, value: Answer, step: number, lang: 'de' | 'en' = 'de') {
  await check(page).getByRole('button', { name: UI[lang].answers[value], exact: true }).click();
  if (step < 8) await expect(check(page).getByText(UI[lang].count(step + 1), { exact: true })).toBeVisible();
  else await expect(check(page).getByRole('heading', { name: /von 8 Leitfragen mit Ja|of 8 guiding questions/ })).toBeVisible();
}

test('REQ-34-AC1 REQ-131-AC4: Hero mit Leittext; die Schaltfläche öffnet die Seite „KI Readiness“', async ({ page }) => {
  await page.goto('/de');
  await expect(page.locator('#hero-title')).toHaveText('KI verstehen.Sinnvoll einsetzen.');
  await expect(page.getByText('Praxiswissen für den professionellen Einsatz von KI. Mit klarem Blick auf Nutzen, Grenzen und Verantwortung.')).toBeVisible();
  const actions = page.locator('section[aria-labelledby="hero-title"]').locator('a, button');
  await expect(actions, 'genau eine Schaltfläche im Einstieg').toHaveText([UI.de.check]);
  await actions.click();
  await expect(page).toHaveURL(/\/de\/themen\/ai-audit$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('KI Readiness');
});

test('REQ-34-AC2 REQ-132-AC1 REQ-164-AC1/AC2/AC5: Themenzeilen ohne Nummern, spätere Erstveröffentlichung zuerst; Zeile und Pfeil öffnen den Artikel', async ({ page }) => {
  await page.goto('/de');
  // REQ-164-AC2: ungeordnete Liste für assistive Technologien.
  await expect(topicList(page)).toHaveRole('list');
  await expect(topicList(page)).toHaveJSProperty('tagName', 'UL');
  for (const t of TOPICS) {
    const row = topicRow(page, 'de', t.path);
    // REQ-164-AC1: Jeder bestehende Themeneintrag erscheint genau einmal.
    await expect(row).toHaveCount(1);
    // REQ-164-AC5: Die bisherige Bezeichnung steht als Themenzeile über der Leitfrage.
    const kicker = row.getByText(t.title, { exact: true });
    const link = row.getByRole('link', { name: t.question });
    await expect(link).toHaveAttribute('href', `/de/${t.path}`);
    await expect(row.getByText(t.text, { exact: true })).toBeVisible();
    expect((await kicker.boundingBox())!.y, `Themenzeile „${t.title}“ über der Leitfrage`).toBeLessThan((await link.boundingBox())!.y);
    // REQ-164-AC2: keine laufende Nummer, also keine Zeile, die nur aus Ziffern besteht.
    expect(await row.innerText()).not.toMatch(/^\s*\d+\s*$/m);
  }
  // REQ-164-AC1: Vibe Coding (17.11.2026) steht vor Softwareentwicklung (06.11.2026).
  const targets = await topicTargets(page);
  expect(targets.indexOf(`/de/${TOPICS[0].path}`), 'Vibe Coding vor Softwareentwicklung').toBeLessThan(targets.indexOf(`/de/${TOPICS[1].path}`));
  // Abgrenzung #164: Das Themen-Menü der Kopfzeile nennt jedes Thema weiterhin genau einmal.
  await page.getByRole('button', { name: 'Themen', exact: true }).click();
  for (const t of TOPICS) await expect(page.locator(`header a[href="/de/${t.path}"]`)).toHaveCount(1);

  for (const [i, t] of TOPICS.entries()) {
    // Klick außerhalb des Linktextes: einmal auf den Pfeil am rechten Rand, einmal auf den linken Rand der Zeile.
    // Der Pfeil ist Dekoration unter der Linkfläche der Zeile; der Klick per Koordinate trifft wie beim Besucher den Link.
    await page.goto('/de');
    const row = topicRow(page, 'de', t.path);
    if (i === 0) {
      const arrow = row.locator('.home-topic-go');
      await arrow.scrollIntoViewIfNeeded();
      const box = (await arrow.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    } else await row.click({ position: { x: 12, y: 12 } });
    await expect(page).toHaveURL(new RegExp(`/de/${t.path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Seite nicht gefunden/ })).toHaveCount(0);
  }
});

test('REQ-34-AC3 REQ-34-AC4: acht Fragen in fester Reihenfolge, Ja/Nein/Überspringen gehen je einen Schritt, nur Ja zählt im Ergebnis', async ({ page }) => {
  await page.goto('/de');
  const values: Answer[] = ['ja', 'nein', 'skip', 'ja', 'nein', 'skip', 'ja', 'nein'];
  for (const [i, [dim, q]] of DIMENSIONS.entries()) {
    await expect(check(page).getByText(UI.de.count(i + 1), { exact: true })).toBeVisible();
    await expect(check(page).getByText(dim, { exact: true })).toBeVisible();
    await expect(question(page)).toHaveText(q);
    await answer(page, values[i], i + 1);
  }
  await expect(check(page).getByRole('heading', { level: 2 })).toHaveText(UI.de.result(3));
  await expect(check(page).getByRole('button', { name: UI.de.answers.ja, exact: true })).toHaveCount(0);
});

test('REQ-34-AC8: DE → EN → DE wechselt Abschnitte, Fragen und Linkziele', async ({ page }) => {
  await page.goto('/de');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/?$/);
  await expect(page.locator('#hero-title')).toHaveText('Understand AI.Use it wisely.');
  await expect(page.getByRole('link', { name: UI.en.check, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Good questions. New perspectives.' })).toBeVisible();
  // REQ-164-AC5: Die englische Startseite zeigt die bisherigen englischen Bezeichnungen als Themenzeile.
  for (const t of TOPICS) {
    await expect(topicRow(page, 'en', t.path)).toHaveCount(1);
    await expect(topicRow(page, 'en', t.path).getByText(t.titleEn, { exact: true })).toBeVisible();
  }
  await expect(check(page).getByText(UI.en.count(1), { exact: true })).toBeVisible();
  await expect(check(page).getByText('Strategy and economic viability', { exact: true })).toBeVisible();
  await expect(question(page)).toHaveText('Do we know what we use AI for and whether it pays off?');
  await expect(check(page).getByRole('link', { name: UI.en.start })).toHaveAttribute('href', '/en/themen/ai-audit');

  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page).toHaveURL(/\/de\/?$/);
  await expect(page.locator('#hero-title')).toHaveText('KI verstehen.Sinnvoll einsetzen.');
  await expect(check(page).getByText(UI.de.count(1), { exact: true })).toBeVisible();
  await expect(question(page)).toHaveText(DIMENSIONS[0][1]);
  await expect(check(page).getByRole('link', { name: UI.de.start })).toHaveAttribute('href', '/de/themen/ai-audit');
});
