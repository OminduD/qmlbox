import QtQuick

QtObject {
    id: source
    property string engine: ""
    property var connectedSources: []
    property int interval: 0
    property var data: ({ Local: { DateTime: new Date(), Time: new Date() } })
    readonly property var sources: ["Local"]
    readonly property bool valid: true

    signal newData(string sourceName, var data)

    function refreshTime() {
        const now = new Date()
        const entry = { DateTime: now, Time: now, Date: now }
        data = { Local: entry }
        newData("Local", entry)
    }

    property Timer _timer: Timer {
        interval: source.interval > 0 ? source.interval : 1000
        repeat: true
        running: source.engine === "time" || source.connectedSources.indexOf("Local") !== -1
        onTriggered: source.refreshTime()
    }

    Component.onCompleted: {
        if (engine === "time" || connectedSources.length > 0)
            refreshTime()
    }
}
