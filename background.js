const TARGET_DATA_URL = 'https://toyota-rentacar.com/wp-content/themes/toyotarentacar/service_item.php';
const TARGET_PAGE_URL = 'https://cp.toyota.jp/rentacar/?padid=ag270_fr_top_onewayma';

// --- ポップアップからのメッセージを待つリスナー ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'startMonitoring') {
        startMonitoring();
    } else if (request.action === 'stopMonitoring') {
        stopMonitoring();
    }
});

// --- 監視を開始する処理 ---
function startMonitoring() {
    console.log('監視を開始します。');
    
    // 監視中であることを示すバッジをアイコンに表示
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });

    // 監視状態を保存
    chrome.storage.local.set({ isMonitoring: true });

    // 「片道GO!」のページを新しいタブで開く
    chrome.tabs.create({ url: TARGET_PAGE_URL });
    
    // 5分ごとにチェックするアラームを設定
    chrome.alarms.create('checkSite', {
        delayInMinutes: 1,
        periodInMinutes: 5
    });

    // 初回のデータ取得と保存（通知はしない）
    initializePlans();
}

// --- 監視を停止する処理 ---
function stopMonitoring() {
    console.log('監視を停止します。');
    
    // バッジを消去
    chrome.action.setBadgeText({ text: '' });

    // 監視状態を保存
    chrome.storage.local.set({ isMonitoring: false });
    
    // アラームをクリア
    chrome.alarms.clear('checkSite');
}

// ブラウザ起動時に、もし前回が監視中だったら自動で再開する
chrome.runtime.onStartup.addListener(() => {
    chrome.storage.local.get(['isMonitoring'], (result) => {
        if (result.isMonitoring) {
            console.log('ブラウザ起動時に監視を再開します。');
            chrome.action.setBadgeText({ text: 'ON' });
            chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
            chrome.alarms.create('checkSite', {
                delayInMinutes: 1,
                periodInMinutes: 1
            });
        }
    });
});


// アラームが鳴ったらサイトをチェック
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'checkSite') {
        checkSiteForUpdates();
    }
});

async function initializePlans() {
    try {
        const response = await fetch(TARGET_DATA_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const htmlText = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');
        const initialPlans = parsePlans(doc);

        await chrome.storage.local.set({ previousPlans: initialPlans });
        console.log(`基準となるプランとして ${initialPlans.length} 件を保存しました。`);
    } catch (error) {
        console.error('基準プランの取得に失敗しました:', error);
    }
}

async function checkSiteForUpdates() {
    console.log('サイトの更新をチェックします...');
    try {
        const response = await fetch(TARGET_DATA_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const htmlText = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');

        const currentPlans = parsePlans(doc);
        const result = await chrome.storage.local.get(['previousPlans']);
        const previousPlans = result.previousPlans;
        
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

    } catch (error) {
        console.error('サイトのチェック中にエラーが発生しました:', error);
    }
}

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

function findNewPlans(currentPlans, previousPlans) {
    const previousPlanSet = new Set(previousPlans.map(p => JSON.stringify(p)));
    return currentPlans.filter(p => !previousPlanSet.has(JSON.stringify(p)));
}

function notifyNewPlan(plan) {
    const notificationMessage = `出発: ${plan.departureStore}\n` +
                                `返却: ${plan.arrivalStore}\n` +
                                `期間: ${plan.period}\n` +
                                `車種: ${plan.carModel}`;

    const notificationId = `plan-${Date.now()}-${Math.random()}`;

    chrome.notifications.create(notificationId, {
        type: 'basic',
        title: '【新規追加】片道GO! プラン情報',
        message: notificationMessage,
        priority: 2
    });
}