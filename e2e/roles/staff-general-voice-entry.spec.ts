import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { createClient } from '../../apps/web/node_modules/@supabase/supabase-js';
import { test, expect } from '../fixtures/base-test';
import type { LoginPage } from '../page-objects/LoginPage';
import { StaffMfaPage } from '../page-objects/StaffMfaPage';

/**
 * @REQ: VOICE-RESIDENT-ASSIGN
 * @REQ: UI-ACCESSIBILITY
 *
 * Przycisk nagrania ogólnego (ikona mikrofonu z tooltipem) dostępny bezpośrednio
 * nad listą podopiecznych w tablicy dyżuru (/staff — Tabela, Szybki obchód oraz Karty)
 * oraz spójnie wyeksponowany na ekranie /voice.
 */
async function withAuthenticatedNurse(
  page: Page,
  loginPage: LoginPage,
  fn: (residentId: string) => Promise<void>
) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!;
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error('Tests require local Supabase');
  }
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const org = await admin.from('organizations').insert({ name: 'Test Voice UI' }).select('id').single();
  if (org.error || !org.data) throw new Error('Cannot create test organization');
  const organizationId = org.data.id;

  const email = `nurse-voice-ui-${randomUUID()}@example.test`;
  const password = `Test-${randomUUID()}!`;
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'nurse', organization_id: organizationId },
  });
  if (error || !created.user) {
    await admin.from('organizations').delete().eq('id', organizationId);
    throw new Error('Cannot create test nurse');
  }

  try {
    const resident = await admin.from('residents').insert({
      organization_id: organizationId,
      first_name: 'Helena',
      last_name: 'Testowa',
    }).select('id').single();
    if (resident.error || !resident.data) throw new Error('Cannot create test resident');

    const mfa = new StaffMfaPage(page);
    await loginPage.goto();
    await loginPage.revealForm();
    await loginPage.emailInput.pressSequentially(email);
    await loginPage.fillPassword(password);
    await expect(loginPage.emailInput).toHaveValue(email);
    await loginPage.submit();
    await page.waitForURL(/\/(?:staff|login\/mfa)(?:[/?]|$)/, { timeout: 20000 });
    if (page.url().includes('/login/mfa')) {
      await mfa.enrollTotp();
      await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 });
    }
    await fn(resident.data.id);
  } finally {
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from('organizations').delete().eq('id', organizationId);
  }
}

async function installMicrophone(page: Page, rejectFirstRequest = false) {
  await page.addInitScript((rejectFirst) => {
    let audioContext: AudioContext | undefined;
    let requests = 0;
    Object.defineProperty(Object.getPrototypeOf(navigator.mediaDevices), 'getUserMedia', {
      configurable: true,
      value: async () => {
        requests++;
        if (rejectFirst) {
          document.documentElement.dataset.micRequests = String(requests);
          if (requests === 1) throw new DOMException('Gesture required', 'NotAllowedError');
        }
        audioContext ??= new AudioContext();
        const destination = audioContext.createMediaStreamDestination();
        const tone = audioContext.createOscillator();
        tone.connect(destination);
        tone.start();
        return destination.stream;
      },
    });
  }, rejectFirstRequest);
}

test.describe('Nagranie ogólne — szybki dostęp z tablicy dyżuru i /voice (@REQ: VOICE-RESIDENT-ASSIGN)', () => {
  test('@REQ: VOICE-RESIDENT-ASSIGN @REQ: UI-ACCESSIBILITY - mikrofon uruchamia nagrywanie jednym kliknięciem w każdym widoku tablicy', async ({
    loginPage,
    staffBoardPage,
    voiceNotePage,
    page,
  }) => {
    await installMicrophone(page);

    await withAuthenticatedNurse(page, loginPage, async () => {
      await staffBoardPage.goto();
      await staffBoardPage.expectStaffBoardLoaded();

      const microphone = staffBoardPage.generalVoiceButton;
      await expect(microphone.locator('svg.lucide-mic')).toBeVisible();

      const box = await microphone.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(38);
      expect(box!.height).toBeGreaterThanOrEqual(38);

      await microphone.hover();
      await expect(page.getByRole('tooltip')).toContainText(/Nagranie ogólne/i);

      const selectViews = [
        () => expect(staffBoardPage.tableRows.first()).toBeVisible(),
        () => staffBoardPage.switchToRounds(),
        () => staffBoardPage.switchToCards(),
      ];

      for (const selectView of selectViews) {
        await selectView();
        await staffBoardPage.openGeneralRecording();
        await expect(voiceNotePage.stopButton).toBeVisible();
        await page.getByRole('button', { name: 'Anuluj', exact: true }).click();
        await expect(voiceNotePage.recordButton).toBeEnabled();
        await staffBoardPage.goto();
        await staffBoardPage.expectStaffBoardLoaded();
      }

      const directLink = await microphone.getAttribute('href');
      expect(directLink).toBeTruthy();
      await page.goto(directLink!);
      await expect(voiceNotePage.recordButton).toBeEnabled();
    });
  });

  test('@REQ: VOICE-RESIDENT-ASSIGN - przycisk nagrania ogólnego na /voice ma ikonę mikrofonu i tooltip', async ({
    loginPage,
    voiceNotePage,
    page,
  }) => {
    await withAuthenticatedNurse(page, loginPage, async () => {
      await voiceNotePage.goto();
      await expect(page.getByRole('heading', { name: 'Notatka głosowa', exact: true })).toBeVisible();
      await expect(voiceNotePage.residentButtons.first()).toBeVisible();

      const generalLink = page.getByRole('link', { name: 'Nagranie ogólne' });
      await expect(generalLink).toBeVisible();
      await expect(generalLink.locator('svg.lucide-mic')).toBeVisible();

      await voiceNotePage.searchInput.hover();
      await generalLink.hover();
      await expect(page.getByRole('tooltip')).toContainText('dyktuj bez wyboru podopiecznego');

      await voiceNotePage.openGeneralRecording();
    });
  });

  test('@REQ: UI-ACCESSIBILITY - odrzucony automatyczny start pozwala uruchomić mikrofon ręcznie', async ({
    loginPage, staffBoardPage, voiceNotePage, page,
  }) => {
    await installMicrophone(page, true);
    await withAuthenticatedNurse(page, loginPage, async () => {
      await staffBoardPage.goto();
      await staffBoardPage.expectStaffBoardLoaded();
      await staffBoardPage.openGeneralRecording();
      await expect(page.locator('html')).toHaveAttribute('data-mic-requests', '1');
      await expect(page.getByText(/Brak dostępu do mikrofonu/)).toHaveCount(0);
      await voiceNotePage.startRecording();
      await page.getByRole('button', { name: 'Anuluj', exact: true }).click();
    });
  });

  test('@REQ: VOICE-MEDICAL-STRIP @REQ: REPORT-APPROVAL - pokazuje zapis notatki i alert lekowy przy zablokowanym raporcie', async ({
    loginPage, voiceNotePage, page,
  }) => {
    await installMicrophone(page);
    const reportNotice = 'Zapisano notatkę dla personelu. Raport dobowy był już edytowany lub opublikowany.';
    await page.route('**/api/voice/transcribe', (route) => route.fulfill({
      json: { success: true, draftId: randomUUID(), text: 'Odnotowano odmowę przyjęcia leków.' },
    }));
    await page.route('**/api/voice/process', (route) => route.fulfill({
      json: {
        success: true, report: null, reportNotice,
        medication_event: 'refused', medication_alert_requires_confirmation: true,
      },
    }));
    await withAuthenticatedNurse(page, loginPage, async (residentId) => {
      await page.goto('/voice?resident=' + residentId);
      await voiceNotePage.startRecording();
      await expect(page.getByText(/Nagrywanie \(1s\)/)).toBeVisible();
      await voiceNotePage.stopButton.click();
      await voiceNotePage.buildReportButton.click();
      await expect(page.getByRole('status').filter({ hasText: reportNotice })).toBeVisible();
      await expect(page.getByTestId('medication-alert-banner')).toContainText('odmowę');
      await expect(page.getByRole('button', { name: 'Nagraj nową notatkę' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Szkic raportu gotowy' })).toHaveCount(0);
    });
  });
});
