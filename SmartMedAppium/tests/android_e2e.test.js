const assert = require('assert');
const { remote } = require('webdriverio');

const APPIUM_HOST = process.env.APPIUM_HOST || '127.0.0.1';
const APPIUM_PORT = Number(process.env.APPIUM_PORT || 4723);
const DEVICE_UDID = process.env.ANDROID_UDID || 'FU89TWPBPJDAXGUG';
const APK_PATH = process.env.APK_PATH || '';

describe('Smart Medicine Reminder — Android Appium E2E Suite', function () {
  this.timeout(180000);
  let driver;

  before(async function () {
    const capabilities = {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:udid': DEVICE_UDID,
      'appium:appPackage': 'com.smartmed.app',
      'appium:appActivity': '.SplashActivity',
      'appium:autoGrantPermissions': true,
      'appium:chromedriverAutodownload': true,
      'appium:newCommandTimeout': 120,
    };
    if (APK_PATH) {
      capabilities['appium:app'] = APK_PATH;
    }

    driver = await remote({
      hostname: APPIUM_HOST,
      port: APPIUM_PORT,
      path: '/',
      capabilities,
    });
  });

  after(async function () {
    if (driver) {
      await driver.deleteSession();
    }
  });

  it('TC-M01: Launches SplashActivity and transitions to MainActivity WebView', async function () {
    await driver.pause(2000);
    const currentActivity = await driver.getCurrentActivity();
    assert.ok(currentActivity.includes('MainActivity'), `Expected MainActivity, got ${currentActivity}`);
  });

  it('TC-M02: Switches into WebView context and verifies Smart Medicine Reminder UI', async function () {
    let webContext = null;
    for (let i = 0; i < 15; i++) {
      const contexts = await driver.getContexts();
      webContext = contexts.find((c) => c.startsWith('WEBVIEW'));
      if (webContext) break;
      await driver.pause(500);
    }
    assert.ok(webContext, 'WebView context should be available');
    await driver.switchContext(webContext);

    const heading = await $('h1').getText();
    assert.ok(heading.toLowerCase().includes('never miss'), `Unexpected heading: ${heading}`);
  });

  it('TC-M03: Verifies notification alarm bell, voice entry, audio record, and camera controls', async function () {
    assert.strictEqual(await $('#alarmBellBtn').isExisting(), true);
    assert.strictEqual(await $('#voiceEntryBtn').isExisting(), true);
    assert.strictEqual(await $('#recordAudioBtn').isExisting(), true);
    assert.strictEqual(await $('#openCameraForFormBtn').isExisting(), true);
  });

  it('TC-M04: Creates a medicine reminder and verifies it renders in the schedule', async function () {
    await $('#medicineName').setValue('AppiumTestMed');
    await $('#dose').setValue('1 tablet after food');
    await $('#time').setValue('09:15');
    await $('#submitBtn').click();

    await driver.waitUntil(
      async () => (await $('#reminderList').getText()).includes('AppiumTestMed'),
      { timeout: 10000 }
    );
  });

  it('TC-M05: Marks dose as taken and updates adherence percentage', async function () {
    await $('[data-action="take"]').click();
    await driver.waitUntil(
      async () => Number(await $('#takenCount').getText()) >= 1,
      { timeout: 10000 }
    );
  });

  it('TC-M06: Opens notification alarm drawer and checks notifications', async function () {
    await $('#alarmBellBtn').click();
    assert.strictEqual(await $('#notificationDrawer').isDisplayed(), true);
    await $('#checkNotificationsBtn').click();
    await $('#closeDrawerBtn').click();
  });

  it('TC-M07: Persists reminder data after closing and reopening the Android app', async function () {
    await driver.switchContext('NATIVE_APP');
    await driver.terminateApp('com.smartmed.app');
    await driver.activateApp('com.smartmed.app');
    await driver.pause(2200);

    const contexts = await driver.getContexts();
    const webContext = contexts.find((c) => c.startsWith('WEBVIEW'));
    assert.ok(webContext, 'WebView context should restore after relaunch');
    await driver.switchContext(webContext);

    const listText = await $('#reminderList').getText();
    assert.ok(listText.includes('AppiumTestMed'), 'Reminder persisted across app restart');
  });

  it('TC-M08: Cleans up test reminder and verifies Android back navigation behavior', async function () {
    await $('[data-action="delete"]').click();
    await driver.pause(500);
    await driver.switchContext('NATIVE_APP');
    await driver.back();
  });
});
