# SmartMedAppium — Android Mobile E2E Suite (Node.js)

Runs end-to-end tests against the **Smart Medicine Reminder** Android app (`com.smartmed.app`) using **Appium 2 + UiAutomator2 + WebdriverIO** and generates `reports/appium-report.xlsx` and `reports/appium-report.html`.

## Run Against Connected Realme USB Phone
```cmd
cd SmartMedAppium
npm install
npx appium driver install uiautomator2
npx appium --allow-insecure chromedriver_autodownload
```
In a second terminal:
```cmd
cd SmartMedAppium
set ANDROID_UDID=FU89TWPBPJDAXGUG
npm test
```
