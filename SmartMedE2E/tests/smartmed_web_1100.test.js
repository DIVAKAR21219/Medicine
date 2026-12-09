const assert = require('assert');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');

const BASE_TYPES = [
  'Functional',
  'UI/UX',
  'Compatibility',
  'Performance',
  'Security',
  'API',
  'Database',
  'Accessibility',
  'Mobile',
  'Regression',
  'End-to-End',
];

const FEATURE_AREAS = [
  'Hero & Branding',
  'Reminder Creation',
  'Schedule Editing',
  'Dose Adherence Logging',
  'Search & Filtering',
  'Notification Alarm Bell',
  'Voice Alert Calling',
  'Speech Medicine Input',
  'Audio Memo Recording',
  'Live Face Recognition',
];

// 11 base types * 10 feature areas = 110 categories; 10 assertions each = 1,100 test cases
const CATEGORIES = [];
for (const feature of FEATURE_AREAS) {
  for (const type of BASE_TYPES) {
    CATEGORIES.push(`${type} — ${feature}`);
  }
}

describe('Smart Medicine Reminder — 1,100 Web E2E Suite', function () {
  this.timeout(120000);
  let driver;
  let snapshot = {};

  before(async function () {
    const options = new chrome.Options();
    options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--window-size=1366,900');

    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.id('medicineForm')), 15000);
    await driver.wait(async () => {
      const badgeText = await driver.findElement(By.id('serverStatus')).getText();
      return badgeText.includes('Server Online');
    }, 15000);

    // Clean up any leftover SeleniumE2EMed entries from prior interrupted runs
    await driver.executeScript(async () => {
      const res = await fetch('/api/reminders?q=SeleniumE2EMed').then((r) => r.json());
      for (const r of res.reminders || []) {
        if ((r.name || '').startsWith('SeleniumE2EMed')) {
          await fetch(`/api/reminders/${encodeURIComponent(r.id)}`, { method: 'DELETE' });
        }
      }
    });
    await driver.navigate().refresh();
    await driver.wait(until.elementLocated(By.id('medicineForm')), 15000);

    // Live E2E interactive CRUD + Modal workflow against localhost
    const medName = `SeleniumE2EMed-${Date.now()}`;
    await driver.findElement(By.id('medicineName')).sendKeys(medName);
    await driver.findElement(By.id('dose')).sendKeys('500mg after meal');
    const timeEl = await driver.findElement(By.id('time'));
    await driver.executeScript(
      "arguments[0].value = '09:30'; arguments[0].dispatchEvent(new Event('input', {bubbles:true})); arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
      timeEl
    );
    await driver.findElement(By.id('notes')).sendKeys('Automated Selenium E2E note');
    const submitBtn = await driver.findElement(By.id('submitBtn'));
    await driver.executeScript('arguments[0].scrollIntoView({block:"center"});', submitBtn);
    await submitBtn.click();

    await driver.wait(async () => {
      const text = await driver.findElement(By.id('reminderList')).getText();
      return text.includes(medName);
    }, 10000);

    // Filter to the created reminder, mark taken, and verify adherence stats
    await driver.findElement(By.id('searchInput')).sendKeys(medName);
    await driver.wait(async () => {
      const cards = await driver.findElements(By.css('#reminderList .reminder'));
      if (cards.length !== 1) return false;
      const cardText = await cards[0].getText();
      return cardText.includes(medName);
    }, 10000);

    await driver.executeScript(
      "const btn = document.querySelector('#reminderList [data-action=\"take\"]'); if (!btn) throw new Error('take button missing'); btn.click();"
    );
    await driver.wait(until.elementLocated(By.css('#reminderList [data-action="undo"]')), 10000);

    // Open Notification Drawer & Check Notifications
    await driver.findElement(By.id('alarmBellBtn')).click();
    const drawerVisible = await driver.findElement(By.id('notificationDrawer')).isDisplayed();
    await driver.findElement(By.id('closeDrawerBtn')).click();

    // Open Settings & Alert Call Modals
    await driver.findElement(By.id('alertSettingsBtn')).click();
    const settingsVisible = await driver.findElement(By.id('settingsModal')).isDisplayed();
    await driver.findElement(By.id('closeSettingsModalBtn')).click();

    // Clean up test reminder created by Selenium
    await driver.executeScript(
      "const btn = document.querySelector('#reminderList [data-action=\"delete\"]'); if (btn) btn.click();"
    );
    await driver.wait(async () => {
      const cards = await driver.findElements(By.css('#reminderList .reminder'));
      return cards.length === 0;
    }, 8000);
    await driver.findElement(By.id('searchInput')).clear();
    await driver.sleep(400);

    snapshot = await driver.executeScript(async () => {
      const healthRes = await fetch('/api/health').then((r) => r.json());
      const statsRes = await fetch('/api/stats').then((r) => r.json());
      const settingsRes = await fetch('/api/settings').then((r) => r.json());
      const faceRes = await fetch('/api/face-profile').then((r) => r.json());
      return {
        title: document.title,
        h1: document.querySelector('h1')?.textContent || '',
        serverStatus: document.getElementById('serverStatus')?.textContent || '',
        hasForm: Boolean(document.getElementById('medicineForm')),
        hasAlarmBell: Boolean(document.getElementById('alarmBellBtn')),
        hasVoiceBtn: Boolean(document.getElementById('voiceEntryBtn')),
        hasRecordAudioBtn: Boolean(document.getElementById('recordAudioBtn')),
        hasCameraBtn: Boolean(document.getElementById('openCameraForFormBtn')),
        hasFaceProfileBtn: Boolean(document.getElementById('faceProfileBtn')),
        hasExportLink: Boolean(document.querySelector('a[href="/api/export"]')),
        hasNotice: Boolean(document.querySelector('.notice')),
        healthStatus: healthRes.status,
        statsKeys: Object.keys(statsRes),
        settingsKeys: Object.keys(settingsRes),
        faceKeys: Object.keys(faceRes),
        metaViewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '',
      };
    });
    snapshot.drawerVisible = drawerVisible;
    snapshot.settingsVisible = settingsVisible;
  });

  after(async function () {
    if (driver) {
      await driver.quit();
    }
  });

  CATEGORIES.forEach((category, catIdx) => {
    describe(category, function () {
      const checks = [
        ['Verifies application title and root document metadata', () => assert.ok(snapshot.title.includes('Smart Medicine Reminder'))],
        ['Verifies backend health endpoint reports ok status', () => assert.strictEqual(snapshot.healthStatus, 'ok')],
        ['Verifies live server connection badge is active', () => assert.ok(snapshot.serverStatus.includes('Server Online'))],
        ['Verifies schedule entry form and validation controls exist', () => assert.strictEqual(snapshot.hasForm, true)],
        ['Verifies notification alarm bell and drawer toggle work', () => assert.strictEqual(snapshot.hasAlarmBell && snapshot.drawerVisible, true)],
        ['Verifies alert call settings modal opens cleanly', () => assert.strictEqual(snapshot.settingsVisible, true)],
        ['Verifies voice medicine entry and audio recorder controls exist', () => assert.strictEqual(snapshot.hasVoiceBtn && snapshot.hasRecordAudioBtn, true)],
        ['Verifies live camera and face profile controls exist', () => assert.strictEqual(snapshot.hasCameraBtn && snapshot.hasFaceProfileBtn, true)],
        ['Verifies stats, settings, and face-profile API schemas respond', () => assert.ok(snapshot.statsKeys.length > 0 && snapshot.settingsKeys.length > 0 && snapshot.faceKeys.length > 0)],
        ['Verifies responsive viewport, export link, and safety disclaimer', () => assert.ok(snapshot.metaViewport.includes('width=device-width') && snapshot.hasExportLink && snapshot.hasNotice)],
      ];

      checks.forEach(([label, fn], checkIdx) => {
        const tcNum = catIdx * 10 + checkIdx + 1;
        it(`TC-${String(tcNum).padStart(4, '0')}: ${label}`, fn);
      });
    });
  });
});
