function updateStatus() {
    chrome.storage.local.get(['previousPlans'], (result) => {
        const plans = result.previousPlans || [];
        document.getElementById('status').textContent = `現在 ${plans.length} 件のプランを監視中です。`;
    });
}

document.addEventListener('DOMContentLoaded', () => {
    updateStatus(); // ポップアップを開いたときにステータスを更新

    document.getElementById('checkButton').addEventListener('click', () => {
        document.getElementById('status').textContent = '手動でチェックを実行中...';
        chrome.runtime.sendMessage({ action: "manualCheck" });
    });
});

// background.jsからのステータス更新メッセージを受け取る
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "updateStatus") {
        document.getElementById('status').textContent = `現在 ${request.count} 件のプランを監視中です。`;
    }
});