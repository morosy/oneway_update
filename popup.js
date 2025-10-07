document.addEventListener('DOMContentLoaded', () => {
    const startButton = document.getElementById('startButton');
    const stopButton = document.getElementById('stopButton');

    // 現在の監視状態をストレージから取得してボタンの表示を切り替える
    chrome.storage.local.get(['isMonitoring'], (result) => {
        if (result.isMonitoring) {
            startButton.style.display = 'none';
            stopButton.style.display = 'block';
        } else {
            startButton.style.display = 'block';
            stopButton.style.display = 'none';
        }
    });

    // 「監視を開始」ボタンがクリックされたときの処理
    startButton.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'startMonitoring' });
        startButton.style.display = 'none';
        stopButton.style.display = 'block';
        window.close(); // ポップアップを閉じる
    });

    // 「監視を停止」ボタンがクリックされたときの処理
    stopButton.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'stopMonitoring' });
        stopButton.style.display = 'none';
        startButton.style.display = 'block';
        window.close(); // ポップアップを閉じる
    });
});