import QtQuick

Item {
    id: particleSystem
    property bool running: true
    property bool paused: false
    property bool empty: true
    function start() { running = true; paused = false }
    function stop() { running = false }
    function pause() { paused = true }
    function resume() { paused = false }
    function restart() { running = false; running = true }
    function reset() {}
}
