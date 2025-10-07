const TARGET_URL = 'https://toyota-rentacar.com/wp-content/themes/toyotarentacar/service_item.php';

// --- 初期設定とアラームのセットアップ ---
chrome.runtime.onInstalled.addListener((details) => {
    console.log('拡張機能がインストールされました。');
    startAlarm();

    // 初回インストール時のみ、通知せずに現在のプランを保存
    if (details.reason === 'install') {
        console.log('初回セットアップを実行します。');
        initializePlans();
    }
});

chrome.runtime.onStartup.addListener(() => {
    console.log('ブラウザが起動しました。');
    startAlarm();
});

// 5分ごとに 'checkSite' という名前のアラームを設定
function startAlarm() {
    chrome.alarms.create('checkSite', {
        delayInMinutes: 1, // 起動後1分で開始
        periodInMinutes: 5 // その後は5分ごと
    });
    console.log('5分ごとのチェックアラームを設定しました。');
}

// アラームが鳴ったらサイトをチェック
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'checkSite') {
        checkSiteForUpdates();
    }
});

// 初回起動時専用: プランを読み込んで保存するだけ
async function initializePlans() {
    try {
        const response = await fetch(TARGET_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const htmlText = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');
        const initialPlans = parsePlans(doc);

        await chrome.storage.local.set({ previousPlans: initialPlans });
        console.log(`初期プランとして ${initialPlans.length} 件を保存しました。`);
    } catch (error) {
        console.error('初期プランの取得に失敗しました:', error);
    }
}

// --- メインのチェック処理 ---
async function checkSiteForUpdates() {
    console.log('サイトの更新をチェックします...');
    try {
        const response = await fetch(TARGET_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const htmlText = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');

        const currentPlans = parsePlans(doc);
        const result = await chrome.storage.local.get(['previousPlans']);
        const previousPlans = result.previousPlans;
        
        // previousPlansが未定義の場合(初回インストール直後など)は何もしない
        if (!previousPlans) {
            console.log('比較対象のプランが見つからないため、現在のプランを保存してスキップします。');
            await chrome.storage.local.set({ previousPlans: currentPlans });
            return;
        }

        const newPlans = findNewPlans(currentPlans, previousPlans);

        if (newPlans.length > 0) {
            console.log(`${newPlans.length}件の新規プランが見つかりました！`);
            newPlans.forEach(plan => {
                notifyNewPlan(plan);
            });
        } else {
            console.log('新規プランはありませんでした。');
        }

        await chrome.storage.local.set({ previousPlans: currentPlans });
        chrome.runtime.sendMessage({ action: "updateStatus", count: currentPlans.length }).catch(e => {});

    } catch (error) {
        console.error('サイトのチェック中にエラーが発生しました:', error);
    }
}

// HTMLからプラン情報を解析してオブジェクトの配列を返す
function parsePlans(doc) {
    const plans = [];
    const items = doc.querySelectorAll('.service-item');
    items.forEach(item => {
        const getText = (selector) => {
            const element = item.querySelector(selector);
            return element ? element.textContent.replace(/\s+/g, ' ').trim() : '情報なし';
        };

        const plan = {
            departureStore: getText('.service-item__shop-start > p'),
            arrivalStore: getText('.service-item__shop-return > p'),
            period: getText('.service-item__date > p:last-child'),
            carModel: getText('.service-item__info__car-type > p:last-child'),
        };
        plans.push(plan);
    });
    return plans;
}

// 新規プランを見つける
function findNewPlans(currentPlans, previousPlans) {
    const previousPlanSet = new Set(previousPlans.map(p => JSON.stringify(p)));
    return currentPlans.filter(p => !previousPlanSet.has(JSON.stringify(p)));
}

// 新規プランを通知
function notifyNewPlan(plan) {
    const notificationMessage = `出発: ${plan.departureStore}\n` +
                                `返却: ${plan.arrivalStore}\n` +
                                `期間: ${plan.period}\n` +
                                `車種: ${plan.carModel}`;

    const notificationId = `plan-${Date.now()}-${Math.random()}`;

    chrome.notifications.create(notificationId, {
        type: 'basic',
        iconUrl: 'icon128.png',
        title: '【新規追加】片道GO! プラン情報',
        message: notificationMessage,
        priority: 2
    });
}

// --- ポップアップからの手動チェック要求に応答 ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "manualCheck") {
        checkSiteForUpdates();
        sendResponse({ status: "ok" });
        return true;
    }
});