import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob';
import { Purchases } from '@revenuecat/purchases-capacitor';

// Официальные тестовые ID Google (для прода заменим на боевые из AdMob)
const BANNER_AD_ID = 'ca-app-pub-3940256099942544/6300978111';
const REWARDED_AD_ID = 'ca-app-pub-3940256099942544/5224354917';

// Ключ RevenueCat (пока пустой — включится после настройки продукта в Google Play)
const REVENUECAT_ANDROID_KEY = '';
const ENTITLEMENT_ID = 'pro';

const GATED_BUTTON_IDS = new Set([
  'download-pdf',
  'download-xlsx',
  'download-html',
]);

let isPro = false;
let adsReady = false;
let bypassNextClick = false;

async function initBilling() {
  if (!REVENUECAT_ANDROID_KEY) return false;
  try {
    await Purchases.configure({ apiKey: REVENUECAT_ANDROID_KEY });
    const { customerInfo } = await Purchases.getCustomerInfo();
    return Boolean(customerInfo?.entitlements?.active?.[ENTITLEMENT_ID]);
  } catch (err) {
    console.warn('[CTTMobile] Billing init failed:', err);
    return false;
  }
}

async function initAds() {
  if (isPro || adsReady) return;
  try {
    await AdMob.initialize({ initializeForTesting: true });
    adsReady = true;
    await AdMob.showBanner({
      adId: BANNER_AD_ID,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
    });
    document.body.style.paddingBottom = '64px';
  } catch (err) {
    console.warn('[CTTMobile] AdMob init failed:', err);
  }
}

async function showRewardedAd() {
  if (isPro) return true;
  try {
    await AdMob.prepareRewardVideoAd({ adId: REWARDED_AD_ID });
    const reward = await AdMob.showRewardVideoAd();
    return Boolean(reward);
  } catch (err) {
    console.warn('[CTTMobile] Rewarded ad fallback:', err);
    return true;
  }
}

async function upgradeToPro() {
  if (!REVENUECAT_ANDROID_KEY) {
    alert('Pro subscription will be available after Google Play setup.');
    return false;
  }
  try {
    const offerings = await Purchases.getOfferings();
    const pkg = offerings?.current?.availablePackages?.[0];
    if (!pkg) return false;

    const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
    if (customerInfo?.entitlements?.active?.[ENTITLEMENT_ID]) {
      isPro = true;
      await AdMob.hideBanner().catch(() => {});
      document.body.style.paddingBottom = '';
      document.getElementById('ctt-mobile-pro-btn')?.remove();
      return true;
    }
  } catch (err) {
    console.warn('[CTTMobile] Purchase cancelled or failed:', err);
  }
  return false;
}

function mountProButton() {
  if (isPro || document.getElementById('ctt-mobile-pro-btn')) return;
  const nav = document.querySelector('.site-footer nav') || document.body;
  const btn = document.createElement('button');
  btn.id = 'ctt-mobile-pro-btn';
  btn.type = 'button';
  btn.className = 'button secondary';
  btn.textContent = 'Remove Ads (Pro)';
  btn.style.marginLeft = '8px';
  btn.addEventListener('click', () => {
    void upgradeToPro();
  });
  nav.appendChild(btn);
}

function attachExportGate() {
  document.addEventListener(
    'click',
    async (event) => {
      if (isPro || bypassNextClick) return;
      const target = event.target?.closest?.('button');
      if (!target || !GATED_BUTTON_IDS.has(target.id)) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      const allowed = await showRewardedAd();
      if (allowed) {
        bypassNextClick = true;
        target.click();
        bypassNextClick = false;
      }
    },
    true
  );
}

async function bootstrap() {
  if (!Capacitor.isNativePlatform()) return;

  isPro = await initBilling();
  await initAds();
  mountProButton();
  attachExportGate();

  window.CTTMobile = {
    get isPro() {
      return isPro;
    },
    upgradeToPro,
    showRewardedAd,
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void bootstrap(), { once: true });
} else {
  void bootstrap();
}
